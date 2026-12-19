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

// The CSS filename is a Next content hash of the ORIGINAL file, but this script
// rewrites the file in place — so the name no longer matches the content, and
// GitHub Pages' CDN keeps serving the old bytes for the same URL. Rename each
// patched file to a hash of its new content and point every HTML/JS at it.
import { createHash } from 'node:crypto';
import { readdir as rd, rename } from 'node:fs/promises';

const cssNames = (await rd(cssDir).catch(() => [])).filter((n) => n.endsWith('.css'));
const renames = new Map();
for (const name of cssNames) {
  const path = join(cssDir, name);
  const body = await readFile(path);
  const h = createHash('sha256').update(body).digest('hex').slice(0, 12);
  const stem = name.replace(/-[0-9a-f]{12,16}\.css$/, '').replace(/\.css$/, '');
  const next = `${stem}-${h}.css`;
  if (next !== name) {
    await rename(path, join(cssDir, next));
    renames.set(name, next);
  }
}

async function walk(dir) {
  const out = [];
  for (const entry of await rd(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(p)));
    // .txt is the RSC payload Next ships beside each exported route: the client
    // router reads its CSS list from there, so a rename that skips it 404s the
    // stylesheet on every client-side navigation to that route (unstyled screen).
    else if (/\.(html|js|txt|json|rsc)$/.test(entry.name)) out.push(p);
  }
  return out;
}

if (renames.size) {
  let touched = 0;
  for (const file of await walk('out')) {
    if (file.startsWith(cssDir)) continue;
    let text = await readFile(file, 'utf8');
    let changed = false;
    for (const [from, to] of renames) {
      if (text.includes(from)) {
        text = text.replaceAll(from, to);
        changed = true;
      }
    }
    if (changed) {
      await writeFile(file, text);
      touched += 1;
    }
  }
  console.log(`postbuild: renamed ${renames.size} css file(s) to content hashes, updated ${touched} file(s)`);
}
