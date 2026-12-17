// GitHub Pages serves the site from a project path, and Next does not rewrite
// root-absolute url() references inside the emitted CSS. Patch them to the
// base path so the self-hosted fonts resolve.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
if (!base) {
  console.log('postbuild: no base path, nothing to patch');
  process.exit(0);
}

const cssDir = 'out/_next/static/css';
let patched = 0;
for (const name of await readdir(cssDir).catch(() => [])) {
  if (!name.endsWith('.css')) continue;
  const path = join(cssDir, name);
  const before = await readFile(path, 'utf8');
  const after = before.replaceAll('url(/fonts/', `url(${base}/fonts/`).replaceAll('url(/_next/', `url(${base}/_next/`);
  if (after !== before) {
    await writeFile(path, after);
    patched += 1;
  }
}
console.log(`postbuild: patched ${patched} css file(s) for base path ${base}`);
