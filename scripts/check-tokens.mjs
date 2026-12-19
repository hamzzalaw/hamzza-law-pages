#!/usr/bin/env node
// يفشل لو فيه var(--x) مستخدم ومش معرّف في أي ملف CSS/TSX.
// السبب: var() غير معرّف بيسقط التصريح كله بصمت (مشكلة وصول مش شكل).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOTS = ['app', 'components', 'src'];
const EXTS = new Set(['.css', '.tsx', '.ts', '.scss']);
const SKIP = new Set(['node_modules', '.next', 'out', '.git']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (EXTS.has(extname(p))) out.push(p);
  }
  return out;
}

const files = ROOTS.flatMap((r) => {
  try {
    return walk(r);
  } catch {
    return [];
  }
});
const used = new Map(); // token -> [file:line]
const defined = new Map(); // token -> [file:line]

for (const f of files) {
  const text = readFileSync(f, 'utf8');
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)/g)) {
      if (!used.has(m[1])) used.set(m[1], []);
      used.get(m[1]).push(`${f}:${i + 1}`);
    }
    // تعريف: --name: ...  (في CSS أو داخل style/كائن TSX)
    for (const m of line.matchAll(/(^|[\s{;,'"])(--[A-Za-z0-9_-]+)\s*:/g)) {
      if (!defined.has(m[2])) defined.set(m[2], []);
      defined.get(m[2]).push(`${f}:${i + 1}`);
    }
  });
}

// توكن ديناميكي مثل var(--chart-${i}) يُختبر كبادئة
const isDefined = (t) => defined.has(t) || (t.endsWith('-') && [...defined.keys()].some((d) => d.startsWith(t)));
const missing = [...used.keys()].filter((t) => !isDefined(t)).sort();
const unused = [...defined.keys()].filter((t) => !used.has(t)).sort();

console.log(`tokens: ${defined.size} معرّف · ${used.size} مستخدم · ${files.length} ملف`);
if (missing.length) {
  console.error(`\n✗ ${missing.length} توكن مستخدم ومش معرّف:`);
  for (const t of missing) console.error(`  ${t}  ← ${used.get(t).slice(0, 3).join(', ')}`);
} else {
  console.log('✓ كل التوكنات المستخدمة معرّفة');
}
if (unused.length) {
  console.log(`\n(تنبيه) ${unused.length} توكن معرّف ومش مستخدم: ${unused.join(', ')}`);
}
process.exit(missing.length ? 1 : 0);
