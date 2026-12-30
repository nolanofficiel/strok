// Change le numéro de version, commit, pousse sur GitHub et lance la publication.
// GitHub Actions construit alors l'installateur et publie la version.
//
// Usage : npm run bump -- 1.0.5
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const next = process.argv[2];

if (!next || !/^\d+\.\d+\.\d+$/.test(next)) {
  console.error('Usage : npm run bump -- 1.0.5');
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

// package-lock.json : version en tête et version du paquet racine
try {
  const lockPath = path.join(root, 'package-lock.json');
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  lock.version = next;
  if (lock.packages && lock.packages['']) lock.packages[''].version = next;
  fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
} catch (_) { /* ignore */ }

const token = execSync(
  "printf 'protocol=https\\nhost=github.com\\nusername=x-access-token\\n\\n' | GCM_INTERACTIVE=never git credential fill",
  { encoding: 'utf8', shell: 'bash' }
)
  .split('\n')
  .find((l) => l.startsWith('password='))
  ?.slice('password='.length)
  .trim();
if (!token) {
  console.error('Jeton GitHub introuvable (git credential fill).');
  process.exit(1);
}

const run = (cmd, opts = {}) => execSync(cmd, { cwd: root, stdio: opts.quiet ? 'ignore' : 'inherit', ...opts });

run('git add -A');
run('git commit -m "Version ' + next + '"');
run('git push "https://x-access-token:' + token + '@github.com/nolanofficiel/dessin.git" HEAD:main', { quiet: true });

console.log('\nVersion ' + next + ' envoyée. Lancement de la publication de la Release v' + next + '…');

// Attend que GitHub ait reçu le nouveau commit avant de lancer le workflow.
await new Promise((r) => setTimeout(r, 3000));

const res = await fetch('https://api.github.com/repos/nolanofficiel/dessin/actions/workflows/release.yml/dispatches', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + token,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'xpen-bump',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ ref: 'main' }),
});
if (res.status !== 204) {
  console.error('Échec du lancement de la publication : HTTP ' + res.status);
  process.exit(1);
}

console.log('Publication lancée. La Release arrive dans environ 5 minutes :');
console.log('  https://github.com/nolanofficiel/dessin/releases');
console.log('Suivi : https://github.com/nolanofficiel/dessin/actions');
