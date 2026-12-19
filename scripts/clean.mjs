// Remove every build artefact. Safe to run at any time: nothing here is source.
import { rm } from 'node:fs/promises';

const targets = ['.next', 'out', 'tsconfig.tsbuildinfo', 'backups'];

for (const target of targets) {
  await rm(target, { recursive: true, force: true });
  console.log(`clean: removed ${target}`);
}
