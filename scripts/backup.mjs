// Make a dated zip of the project for a safe copy, on disk or before a risky
// change. Secrets and generated folders never go in.
//
//   npm run backup                 -> backups/hamzza-law-YYYY-MM-DD-HHmm.zip
//   npm run backup -- --out DIR    -> write the zip somewhere else
//
// A backup is a copy, not a version history: git already keeps the history.
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outDir = outIndex >= 0 && args[outIndex + 1] ? resolve(args[outIndex + 1]) : resolve('backups');

const projectDir = resolve('.');
const projectName = basename(projectDir);

const stamp = new Date()
  .toLocaleString('sv-SE', { timeZone: 'Africa/Cairo' }) // YYYY-MM-DD HH:mm:ss
  .replace(' ', '-')
  .replace(/:/g, '')
  .slice(0, 15); // YYYY-MM-DD-HHmm

mkdirSync(outDir, { recursive: true });
const zipPath = join(outDir, `${projectName}-${stamp}.zip`);

// Everything that is either generated, a secret, or a dependency. Keep in sync
// with .gitignore; the point of the backup is a copy you can restore, not a dump.
const excludes = [
  'node_modules/*',
  '.next/*',
  'out/*',
  'backups/*',
  '.git/*',
  '*.log',
  'tsconfig.tsbuildinfo',
  '.env',
  '.env.*',
  '!.env.example',
];

if (!existsSync(join(projectDir, 'package.json'))) {
  console.error('backup: run this from the project root (package.json not found)');
  process.exit(1);
}

const zipArgs = ['-r', '-q', zipPath, '.', '-x', ...excludes];
execFileSync('zip', zipArgs, { stdio: 'inherit' });

console.log(`backup: wrote ${zipPath}`);
console.log('backup: restore with `unzip ' + zipPath + ' -d <folder>` then `npm install`');
