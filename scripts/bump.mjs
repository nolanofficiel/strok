// Change le numéro de version, commit, crée le tag et pousse sur GitHub.
// GitHub Actions construit alors l'installateur et publie la version.
//
// Usage : npm run bump -- 1.0.1
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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

const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });
const tag = 'v' + next;

run('git add -A');
run('git commit -m "Version ' + next + '"');
run('git tag ' + tag);
run('git push origin HEAD');
run('git push origin ' + tag);

console.log('\nVersion ' + next + ' envoyée. GitHub construit l\'installateur :');
console.log('https://github.com/nolanofficiel/dessin/actions');
console.log('Puis la version : https://github.com/nolanofficiel/dessin/releases');
