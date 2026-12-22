#!/usr/bin/env node
// تقرير: حقول الـAPI اللي مفيش كود بيقراها.
//
// **تقرير مش بوابة.** حقل بيرجع من الخادم والواجهة مش بتقراه مش عيب دايمًا:
// ممكن (أ) حقل بيستخدمه مسار تاني، (ب) حقل مش مهم للمحامي، (ج) حقل مهم ومتسيّب.
// الأداة بتقول **إيه المتسيّب**؛ التصنيف شغل بني آدم.
//
// حدود الأداة (مكتوبة في التقرير نفسه كمان):
//  · مبنية على الفيكستشرز — حقل مش موجود في فيكستشر مش هيظهر هنا.
//    يعني بتقيس الحقول اللي إحنا عارفينها، مش كل حقل بيرجّعه الخادم فعليًا.
//  · «مفيش قراءة» = الاسم مش موجود في أي ملف مصدر. ده أقوى دليل تقدر تديه
//    أداة نصية؛ حقل بيتقرا باسم متغيّر مختلف مش هيتلقط.
//
// الاستخدام: node scripts/report-field-coverage.mjs [--out docs/field-coverage.md]
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const FIX = join(ROOT, 'scripts/error-states/fixtures');
const OUT = (() => {
  const i = process.argv.indexOf('--out');
  return i === -1 ? join(ROOT, 'docs/field-coverage.md') : process.argv[i + 1];
})();

const SRC_DIRS = ['app', 'src', 'components', 'lib'];
const SKIP = new Set(['node_modules', 'out', '.next', '.git']);
const files = [];
(function walk(dir) {
  for (const n of readdirSync(dir)) {
    if (SKIP.has(n) || n.startsWith('.')) continue;
    const p = join(dir, n);
    let st;
    try {
      st = statSync(p);
    } catch {
      continue; // ملفات بروفايل المتصفح بتختفي أثناء القراءة
    }
    if (st.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(n)) files.push(p);
  }
})(ROOT);
const fileText = new Map(files.map((f) => [f, readFileSync(f, 'utf8')]));
const srcText = [...fileText.values()].join('\n');

// مسار الـAPI زي ما بيتكتب في الكود → ملف الـfixture اللي بيخدمه.
const keyFor = (path) =>
  path
    .replace(/^\/api/, '')
    .replace(/^\//, '')
    .replace(/\/$/, '')
    .replace(/[/]/g, '__')
    .replace(/[^A-Za-z0-9_.-]/g, '_') || 'root';

// الخطر: فلوس · مواعيد · بيانات موكل · حالة قضية — الأول، والباقي بعده.
const RISK = [
  { re: /amount|fee|price|total|paid|payment|balance|dueAmount|financial/i, label: 'فلوس', rank: 0 },
  { re: /date|deadline|due|at$|At$|starts|ends|reminder|hearing/i, label: 'مواعيد', rank: 1 },
  { re: /client|fullName|phone|email|national|address|passport/i, label: 'بيانات موكل', rank: 2 },
  { re: /status|state|judgment|verdict|archived|reviewStatus|finality/i, label: 'حالة قضية', rank: 3 },
];
const riskOf = (k) => RISK.find((r) => r.re.test(k)) ?? { label: 'عام', rank: 4 };

// مفاتيح المظروف: الشاشات بتقراها بأدوات عامة (`listOf` · `listOf` + ترقيم)،
// فغياب الاسم مش دليل. بنفصلها في قسم لوحدها بدل ما تلوّث النتائج.
const ENVELOPE = new Set([
  'items',
  'total',
  'page',
  'perPage',
  'returned',
  'capped',
  'requestedLimit',
  'hasMore',
  'nextCursor',
  'nextPage',
  'count',
  'truncated',
  'limit',
]);

// كل الحقول في قيمة JSON، بمسارات: items[].field · obj.field · field
function leaves(v, prefix = '') {
  const out = new Set();
  if (Array.isArray(v)) {
    for (const it of v.slice(0, 3)) for (const k of leaves(it, prefix + '[]')) out.add(k);
    return out;
  }
  if (v && typeof v === 'object') {
    for (const [k, val] of Object.entries(v)) {
      if (k.startsWith('_')) continue; // تعليقات الفيكستشر
      const path = prefix ? `${prefix}.${k}` : k;
      out.add(path);
      if (val && typeof val === 'object') for (const s of leaves(val, path)) out.add(s);
    }
  }
  return out;
}

// النطاق = الملفات اللي بتنادي المسار ده + أي ملف في نفس مجلدها (المكوّن الفرعي
// اللي الشاشة بتستورده). المطابقة على الـ198 ملف كلهم كانت بتعدّي أي اسم شائع.
const pathsInCode = new Set();
for (const text of fileText.values()) {
  for (const m of text.matchAll(/['"`](\/[A-Za-z][\w/:?=&-]*)['"`]/g)) pathsInCode.add(m[1].split('?')[0]);
}
const filesFor = (fixtureName) => {
  const matching = [...pathsInCode].filter((p) => keyFor(p) === fixtureName);
  const scope = new Set();
  for (const [file, text] of fileText) {
    if (!matching.some((p) => text.includes(p))) continue;
    scope.add(file);
    const dir = dirname(file);
    for (const [other] of fileText) if (dirname(other) === dir) scope.add(other);
  }
  return { scope, matching };
};

const rows = [];
const unscoped = [];
for (const name of readdirSync(FIX)) {
  if (!name.endsWith('.json') || name.startsWith('_me')) continue;
  const fixture = name.replace(/\.json$/, '');
  const raw = JSON.parse(readFileSync(join(FIX, name), 'utf8'));
  const { scope, matching } = filesFor(fixture);
  if (scope.size === 0) {
    unscoped.push(fixture);
    continue;
  }
  const scopeText = [...scope].map((f) => fileText.get(f)).join('\n');
  for (const path of leaves(raw)) {
    const leaf = path.split('.').pop().replace(/\[\]/g, '');
    if (!leaf) continue;
    const re = new RegExp(`\\b${leaf.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
    if (!re.test(scopeText)) {
      const envelope = ENVELOPE.has(leaf);
      rows.push({
        endpoint: fixture,
        field: path,
        risk: envelope ? { label: 'مظروف عام', rank: 5 } : riskOf(leaf),
        callers: matching.join(' · '),
      });
    }
  }
}
rows.sort((a, b) => a.risk.rank - b.risk.rank || a.endpoint.localeCompare(b.endpoint));

const byRisk = new Map();
for (const r of rows) {
  const k = r.risk.label;
  byRisk.set(k, [...(byRisk.get(k) ?? []), r]);
}

const lines = [];
lines.push('# تغطية حقول الـAPI — حقول بيرجّعها الخادم ومفيش كود بيقراها');
lines.push('');
lines.push(`اتولدت: ${new Date().toISOString().slice(0, 10)} · \`node scripts/report-field-coverage.mjs\``);
lines.push('');
lines.push(
  '**تقرير مش بوابة.** الحقل اللي الواجهة مش بتقراه مش عيب دايمًا: ممكن (أ) حقل بيستخدمه مسار تاني، (ب) حقل مش مهم للمحامي، (ج) **حقل مهم ومتسيّب** — والتالت هو العيب. الترتيب بالخطر: فلوس ← مواعيد ← بيانات موكل ← حالة قضية ← عام.',
);
lines.push('');
lines.push(
  '**حدود الأداة:** مبنية على الفيكستشرز في `scripts/error-states/fixtures`، فحقل مش موجود في فيكستشر مش هيظهر. يعني بتقيس الحقول اللي إحنا عارفينها، مش كل حقل بيرجّعه الخادم فعليًا. و«مفيش قراءة» = الاسم مش موجود في أي ملف مصدر — حقل بيتقرا باسم متغيّر مختلف مش هيتلقط.',
);
lines.push('');
lines.push(`**الإجمالي: ${rows.length} حقل من ${new Set(rows.map((r) => r.endpoint)).size} مسار.**`);
lines.push('');
lines.push(
  `**تغطية الأداة نفسها: ${unscoped.length} فيكستشر مفيش ليهم نداء حرفي في الكود** (مسارات بتبني عنوانها بمتغيّر، زي \`/cases/\${id}\`). دول مش داخلين التحليل خالص — يعني التقرير ده بيغطي جزء من الـAPI مش كله، والقايمة تحت عشان تتعرف الفجوة.`,
);
lines.push('');
if (unscoped.length) {
  lines.push('<details><summary>الفيكستشرز اللي الأداة مش شايفاها</summary>');
  lines.push('');
  for (const u of unscoped.sort()) lines.push(`- \`${u}\``);
  lines.push('');
  lines.push('</details>');
  lines.push('');
}
lines.push('');
for (const [label, list] of [...byRisk.entries()]) {
  lines.push(`## ${label} — ${list.length}`);
  lines.push('');
  lines.push('| المسار (فيكستشر) | الحقل |');
  lines.push('| --- | --- |');
  for (const r of list) lines.push(`| \`${r.endpoint}\` | \`${r.field}\` |`);
  lines.push('');
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, lines.join('\n'));
console.log(`✓ ${rows.length} حقل من غير قراءة · التقرير: ${OUT.slice(ROOT.length)}`);
if (unscoped.length) console.log(`  (فيكستشرز مفيهاش نداء في الكود: ${unscoped.length})`);
for (const [label, list] of byRisk) console.log(`  ${label}: ${list.length}`);
