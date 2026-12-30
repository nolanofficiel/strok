// Change le numéro de version, commit, pousse sur main et lance la publication
// d'une Release GitHub. GitHub Actions compile le Rust, crée l'installateur
// NSIS et l'attache à la Release.
//
// Usage : npm run bump -- 1.0.3
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const OWNER = 'nolanofficiel';
const REPO = 'dessin';
const WORKFLOW = 'release.yml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const next = process.argv[2];

if (!next || !/^\d+\.\d+\.\d+$/.test(next)) {
  console.error('Usage : npm run bump -- 1.0.3');
  process.exit(1);
}

const cargoPath = path.join(root, 'Cargo.toml');
const cargo = fs.readFileSync(cargoPath, 'utf8');
const current = (cargo.match(/^version\s*=\s*"([^"]+)"/m) || [])[1];
if (next === current) {
  console.error('La version est déjà ' + next + '.');
  process.exit(1);
}

function replaceIn(file, find, replace) {
  const full = path.join(root, file);
  const src = fs.readFileSync(full, 'utf8');
  const out = src.replace(find, replace);
  if (out === src) {
    throw new Error('Motif introuvable dans ' + file);
  }
  fs.writeFileSync(full, out);
}

replaceIn('Cargo.toml', /(^version\s*=\s*")[^"]+(")/m, '$1' + next + '$2');
replaceIn('package.json', /"version":\s*"[^"]+"/, '"version": "' + next + '"');

const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: 'inherit' });

// Jeton GitHub : variable d'environnement, sinon le gestionnaire d'identifiants git.
function getToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  for (const username of ['x-access-token', '']) {
    try {
      const out = execFileSync('git', ['credential', 'fill'], {
        cwd: root,
        input: 'protocol=https\nhost=github.com\n' + (username ? 'username=' + username + '\n' : '') + '\n',
        env: { ...process.env, GCM_INTERACTIVE: 'never', GIT_TERMINAL_PROMPT: '0' },
        encoding: 'utf8',
      });
      const m = out.match(/^password=(.+)$/m);
      if (m && m[1]) return m[1].trim();
    } catch (_) { /* essaie l'utilisateur suivant */ }
  }
  return '';
}

const token = getToken();

// 1) Commit + push sur main
run('git', ['add', '-A']);
run('git', ['commit', '-m', 'Version ' + next]);

let pushUrl = 'origin';
if (token) {
  pushUrl = 'https://x-access-token:' + token + '@github.com/' + OWNER + '/' + REPO + '.git';
}
try {
  const out = execFileSync('git', ['push', pushUrl, 'HEAD:main'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  process.stdout.write(out);
} catch (err) {
  const msg = String((err.stderr || '') + (err.stdout || '') + (err.message || ''));
  console.error(msg.split(token || '\u0000').join('<jeton>').trim());
  console.error('\nLe push a échoué. Connecte-toi à GitHub puis relance : npm run bump -- ' + next);
  process.exit(1);
}

// 2) Lance le workflow qui crée la Release et y ajoute l'installateur
// (petite attente : GitHub doit voir le nouveau commit avant le lancement)
await new Promise((r) => setTimeout(r, 3000));
const tag = 'v' + next;
console.log('\nLancement de la publication de la Release ' + tag + '…');

let launched = false;
if (token) {
  try {
    const res = await fetch(
      'https://api.github.com/repos/' + OWNER + '/' + REPO + '/actions/workflows/' + WORKFLOW + '/dispatches',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'XPen-Studio',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: 'main' }),
      }
    );
    if (res.ok) {
      launched = true;
    } else {
      console.error('GitHub ' + res.status + ' : ' + (await res.text()).slice(0, 200));
    }
  } catch (err) {
    console.error('Lancement automatique impossible : ' + err.message);
  }
} else {
  console.error('Aucun jeton GitHub trouvé.');
}

if (launched) {
  console.log('Publication lancée. La Release arrive dans environ 5 minutes :');
  console.log('  https://github.com/' + OWNER + '/' + REPO + '/releases');
  console.log('Suivi : https://github.com/' + OWNER + '/' + REPO + '/actions');
} else {
  console.log('Déclenche la Release à la main avec : git tag ' + tag + ' && git push origin ' + tag);
}
