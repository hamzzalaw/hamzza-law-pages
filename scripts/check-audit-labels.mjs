#!/usr/bin/env node
// سجل النشاط بيعرض كل حركة باسمها. الكومبوننت عنده fallback («حركة غير مسجّلة»)،
// والـfallback ده هو اللي كان بيخلي السجل كله يبان مكسور على النظام الحي.
// الفحص ده بيقارن مفاتيح الحركات اللي الخادم بعتها فعلًا (scripts/audit-keys.txt،
// متجمّعة من /api/admin/audit على النظام الحي) بالمفاتيح المترجمة في actions.ts.
import { readFileSync } from 'node:fs';

const keys = readFileSync('scripts/audit-keys.txt', 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter(Boolean);
const src = readFileSync('src/features/audit/actions.ts', 'utf8');
const mapped = new Set([...src.matchAll(/^\s*'?([A-Za-z0-9_.]+)'?\s*:/gm)].map((m) => m[1]));
const missing = keys.filter((k) => !mapped.has(k));

if (missing.length) {
  console.error(`✗ ${missing.length} حركة في السجل الحي من غير اسم عربي:`);
  for (const k of missing) console.error(`  · ${k}`);
  console.error('ضيف الترجمة في src/features/audit/actions.ts');
  process.exit(1);
}
console.log(`✓ كل حركات السجل الحي ليها اسم (${keys.length} حركة)`);
