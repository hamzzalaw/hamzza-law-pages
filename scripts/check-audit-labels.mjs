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
// أكواد تانية بتيجي من fixtures الشاشة (مش من آخر ٢٠٠ صف على الحي) — لو الكود
// مش في القايمة، السجل بيطبع «حركة غير مسجّلة» على صفوف أقدم.
const fromFixtures = (() => {
  try {
    const raw = readFileSync('scripts/error-states/fixtures/admin__audit.json', 'utf8');
    const items = JSON.parse(raw).items ?? [];
    return items.map((r) => r.action).filter(Boolean);
  } catch {
    return [];
  }
})();
const allKeys = [...new Set([...keys, ...fromFixtures])];
const src = readFileSync('src/features/audit/actions.ts', 'utf8');
const mapped = new Set([...src.matchAll(/^\s*'?([A-Za-z0-9_.]+)'?\s*:/gm)].map((m) => m[1]));
const missing = allKeys.filter((k) => !mapped.has(k));

if (missing.length) {
  console.error(`✗ ${missing.length} حركة في السجل الحي من غير اسم عربي:`);
  for (const k of missing) console.error(`  · ${k}`);
  console.error('ضيف الترجمة في src/features/audit/actions.ts');
  process.exit(1);
}
console.log(`✓ كل حركات السجل ليها اسم (${allKeys.length} حركة)`);
