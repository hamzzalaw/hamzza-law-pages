#!/usr/bin/env node
// صلاحية واحدة، تعريف واحد: أي فحص صلاحية لازم يعدّي من `can()` في lib/permissions.ts.
//
// السبب: الخادم بيبعت `permissions: ["*"]` للمدير الكامل، و`permissions.includes('x')`
// مابتتطابقش مع النجمة — فالمدير بيتقفل عليه هو نفسه الشاشة اللي هو مسؤول عنها.
// العيب ده اتكرر في ٧ مواضع (شاشات + منيو + بالِت)، فبقى فحص مش مراجعة بالعين.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP = new Set(['node_modules', 'out', '.next', '.git', 'scripts']);
const ALLOW = new Set(['lib/permissions.ts']);
const FILES = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(name)) FILES.push(p);
  }
})(ROOT);

// الأنماط اللي بتقارن الصلاحية على المصفوفة مباشرة.
// النمط لازم يمسك الشكل الحقيقي: `(me?.permissions ?? []).includes('x')` —
// نسخة أولى من الفحص كانت بتدور على `.permissions.includes` بس، فعدّت على
// الحالة المعروفة الوحشة. الفحص اللي مابيفشلش على حالة معروفة = فحص مش شغال.
const PATTERNS = [/\.permissions\b[^;]*\.includes\(/, /\bperms\b[^;]*\.includes\(/, /\.permissions\b[^;]*\.indexOf\(/];
const hits = [];
for (const f of FILES) {
  const rel = f.slice(ROOT.length);
  if (ALLOW.has(rel)) continue;
  const src = readFileSync(f, 'utf8');
  const lines = src.split('\n');
  lines.forEach((line, i) => {
    // استثناء صريح ومكتوب: مقارنة **قايمة صلاحيات الدور نفسها** مش صلاحيات المستخدم.
    if (/permission-check-ok/.test(line) || /permission-check-ok/.test(lines[i - 1] ?? '')) return;
    if (PATTERNS.some((re) => re.test(line))) hits.push(`${rel}:${i + 1}  ${line.trim()}`);
  });
}
if (hits.length) {
  console.error('✗ فحص صلاحية على المصفوفة مباشرة — استخدم can(permissions, key) من lib/permissions.ts:');
  for (const h of hits) console.error('  · ' + h);
  process.exit(1);
}
console.log(`✓ كل فحوص الصلاحيات بتعدّي من can() (${FILES.length} ملف)`);
