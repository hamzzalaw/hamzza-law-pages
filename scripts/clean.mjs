// Remove every build artefact. Safe to run at any time: nothing here is source.
//
// `backups/` is deliberately left alone — a clean that deletes the safety copies
// is the last thing you want the moment something breaks.
import { rm } from 'node:fs/promises';

const targets = ['.next', 'out', 'tsconfig.tsbuildinfo'];

for (const target of targets) {
  await rm(target, { recursive: true, force: true });
  console.log(`clean: removed ${target}`);
}
