#!/usr/bin/env node
// فحص مراجع الأصول بعد البناء: كل ملف HTML في out/ بيشاور على .js/.css —
// لازم كل واحد منهم يكون موجود فعلًا. الفحص ده هو اللي بيمنع نشر HTML من
// بناء وملفات JS من بناء تاني.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const OUT = process.argv[2] ?? 'out';
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

if (!existsSync(OUT)) {
  console.error(`check-assets: مش لاقي مجلد ${OUT} — ابنِ الأول.`);
  process.exit(1);
}

const files = walk(OUT);
const html = files.filter((f) => extname(f) === '.html');
const missing = [];
let refs = 0;

for (const file of html) {
  const text = readFileSync(file, 'utf8');
  const matches = text.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g);
  for (const m of matches) {
    let url = m[1];
    if (/^https?:\/\//i.test(url)) continue;
    if (BASE && url.startsWith(BASE + '/')) url = url.slice(BASE.length);
    if (!url.startsWith('/')) continue;
    refs += 1;
    const target = join(OUT, url);
    if (!existsSync(target)) missing.push({ file, url });
  }
}

console.log(`check-assets: ${html.length} ملف HTML · ${refs} مرجع · ${missing.length} ناقص`);
if (missing.length) {
  for (const m of missing.slice(0, 20)) console.error(`  ✗ ${m.file} → ${m.url}`);
  process.exit(1);
}
console.log('✓ كل مراجع .js/.css موجودة في المخرجات');
