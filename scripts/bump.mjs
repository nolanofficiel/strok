// Change le numéro de version, commit, pousse sur main et lance la publication
// d'une Release GitHub. GitHub Actions construit alors l'installateur et
// rattache l'exécutable à la release.
//
// Usage : npm run bump -- 1.0.1
import fs from 'node:fs';
import path from 'node:path';
import { execSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const OWNER = 'nolanofficiel';
const REPO = 'dessin';
const WORKFLOW = 'release.yml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const next = process.argv[2];

if (!next || !/^\d+\.\d+\.\d+$/.test(next)) {
  console.error('Usage : npm run bump -- 1.0.1');
  process.exit(1);
}

const current = JSON.parse(fs.readFileSync(path.join(root, 'src-tauri', 'tauri.conf.json'), 'utf8')).version;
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

replaceIn('src-tauri/tauri.conf.json', /"version":\s*"[^"]+"/, '"version": "' + next + '"');
replaceIn('src-tauri/Cargo.toml', /(\[package\][\s\S]*?version\s*=\s*")[^"]+(")/, '$1' + next + '$2');
replaceIn('package.json', /"version":\s*"[^"]+"/, '"version": "' + next + '"');

const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: 'inherit' });

// Jeton GitHub : variable d'environnement, sinon le gestionnaire d'identifiants git.
function getToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  for (const username of ['x-access-token', '']) {
    try {
      const out = execFileSync('git', ['credential', 'fill'], {
        cwd: root,
        input: 'protocol=https\nhost=github.com\n' + (username ? 'username=' + username : '') + '\n\n',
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
  const out = execFileSync('git', ['push', pushUrl, 'HEAD:main'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  process.stdout.write(out);
} catch (err) {
  const msg = String((err.stderr || '') + (err.stdout || '') + (err.message || ''));
  console.error(msg.split(token || '\u0000').join('<jeton>').trim());
  console.error('\nLe push a échoué. Connecte-toi à GitHub puis relance, ou lance :');
  console.error('  git push origin main');
  console.error('  node scripts/publish-release.mjs ' + next);
  process.exit(1);
}

// 2) Lance le workflow qui crée la Release (et son tag) et y ajoute l'installateur
const tag = 'v' + next;
console.log('\nLancement de la publication de la Release ' + tag + '…');

async function dispatch() {
  if (!token) throw new Error('aucun jeton GitHub trouvé');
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
  if (!res.ok) {
    const body = await res.text();
    throw new Error('GitHub ' + res.status + ' : ' + body.slice(0, 200));
  }
}

let launched = false;
try {
  await dispatch();
  launched = true;
} catch (err) {
  console.error('Lancement automatique impossible : ' + err.message);
}

if (launched) {
  console.log('Publication lancée. La Release arrivera dans environ 5 minutes :');
  console.log('  https://github.com/' + OWNER + '/' + REPO + '/releases');
  console.log('Suivi de la construction :');
  console.log('  https://github.com/' + OWNER + '/' + REPO + '/actions');
} else {
  console.log('Déclenche la Release à la main avec :');
  console.log('  git tag ' + tag + ' && git push origin ' + tag);
}
