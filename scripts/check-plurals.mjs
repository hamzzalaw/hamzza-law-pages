#!/usr/bin/env node
// فحص «العدد لازم يتّفق مع الاسم المعدود».
//
// ليه: «١ قضية» و«٢ قضية» و«١١ قضية» مش عربي سليم — القاعدة في lib/ar.ts:
// 1 مفرد · 2 مثنى · 3–10 جمع · 11+ مفرد. اللي بيكتب `${n} قضية` بيطلع نص غلط
// لأغلب القيم، والفحص ده بيمسكها قبل المستخدم.
//
// المبدأ: **النص الظاهر بس**. الكومنتات والـclassName والـimport مش نص بيقراه
// حد، فبنمشي على الـAST مش على السطور — المسح بالسطور طلّع ١٩٤ نتيجة معظمها
// كومنتات، وفحص معظمه ضوضاء بيتقفل.
//
// الاستخدام:
//   node scripts/check-plurals.mjs            # يفشل لو العدد زاد عن الأساس
//   node scripts/check-plurals.mjs --list     # يطبع كل المواضع
//   node scripts/check-plurals.mjs --self-test # يتأكد إنه بيمسك الحالة المعروفة
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const BASELINE = join(HERE, 'plurals-debt.json');
const ALLOW = join(HERE, 'plurals-allow.json');
const ROOTS = ['app', 'components', 'src', 'lib'];

// وحدات واختصارات مابتتغيّرش مع العدد — «125,000 ج.م» و«٢٠ ميجابايت» مش عدّ.
const UNITS = new Set([
  'ج',
  'م',
  'ك',
  'ص',
  'ر',
  'د',
  'إ',
  'بايت',
  'كيلوبايت',
  'ميجابايت',
  'جيجابايت',
  'بكسل',
  'كم',
  'كج',
  'كجم',
  'سم',
  'مم',
  'ث',
  'ثانية',
  'ثواني',
  'ج.م',
  'ر.س',
  'د.إ',
  'ك.ب',
  'م.ب',
  'ج.ب',
]);

// أسماء معدودة مش موجودة في lib/ar.ts (لسه مالهاش CountForms) — من غيرها الفحص
// بيسيب «${granted} منحة» تعدي. بتتزاد هنا مع الاسم اللي بيتعد.
const EXTRA_NOUNS = new Set([
  'منحة',
  'منح',
  'نسخة',
  'نسخ',
  'طعن',
  'طعون',
  'ملاحظة',
  'ملاحظات',
  'صف',
  'صفوف',
  'نتيجة',
  'نتائج',
  'مستخدم',
  'مستخدمين',
  'موكل',
  'موكلين',
  'ملف',
  'ملفات',
  'مستند',
  'مستندات',
  'حرف',
  'حروف',
  'رقم',
  'أرقام',
  'صفحة',
  'صفحات',
  'إشعار',
  'إشعارات',
  'توكيل',
  'توكيلات',
  'حكم',
  'أحكام',
  'دور',
  'أدوار',
  'فرع',
  'فروع',
  'صلاحية',
  'صلاحيات',
  'إصدار',
  'إصدارات',
  'شهر',
  'شهور',
  'سنة',
  'سنين',
  'أسبوع',
  'أسابيع',
  'مرفق',
  'مرفقات',
  'طلب',
  'طلبات',
]);

// المفرد والجمع بيتقروا من lib/ar.ts نفسه — قايمة تانية في الفحص كانت هتفرّق عنه.
const arSource = readFileSync(join(HERE, '..', 'lib', 'ar.ts'), 'utf8');
const SINGULAR = new Set([...arSource.matchAll(/one:\s*'([^']+)'/g)].map((m) => m[1]));
const PLURAL = new Set([...arSource.matchAll(/few:\s*'([^']+)'/g)].map((m) => m[1]));

const NOUNS = new Set([...SINGULAR, ...PLURAL, ...EXTRA_NOUNS]);

const toLatin = (s) => s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[,.،]/g, '');

const AR = '\\u0600-\\u06FF';
const DIGIT = '0-9\\u0660-\\u0669';
const LITERAL = new RegExp(`(?:^|[^\\p{L}\\p{N}])[${DIGIT}][${DIGIT},.]*\\s+([${AR}][${AR}.]*)`, 'gu');
const DYNAMIC = new RegExp(`\\$\\{([^}]{0,80})\\}\\s*([${AR}][${AR}.]*)`, 'gu');

const isCounted = (expr) => /counted\(|daysLeftText\(|arNum\([^)]*\)\s*\+/.test(expr);

/** بيدوّر على عدد متبوع باسم في نص ظاهر، ويرجّع المواضع. */
export function findCounts(text) {
  const hits = [];
  for (const m of text.matchAll(LITERAL)) {
    const word = m[1].replace(/[.]+$/, '');
    if (UNITS.has(word)) continue;
    const n = Number(toLatin(m[0].trim().split(/\s+/)[0]));
    // الرقم الثابت بيتحكم بالعربي السليم: ٣–١٠ جمع، ١١+ مفرد. «٣ أيام» سليمة،
    // «٣ يوم» غلط، و«١١ أيام» غلط. الرقم المتغيّر هو اللي مبيتحكمش أبدًا.
    const wrong = n >= 3 && n <= 10 ? SINGULAR.has(word) : n >= 11 ? PLURAL.has(word) : false;
    if (!wrong) continue;
    hits.push({ kind: 'literal', match: m[0].trim(), word });
  }
  for (const m of text.matchAll(DYNAMIC)) {
    const word = m[2].replace(/[.]+$/, '');
    if (UNITS.has(word)) continue;
    // «${x} مش» و«${x} رغم» مش عدّ — الاسم المعدود بس هو اللي بيتبع الرقم.
    if (!NOUNS.has(word)) continue;
    if (isCounted(m[1])) continue;
    hits.push({ kind: 'dynamic', match: m[0].trim(), word, expr: m[1].trim() });
  }
  return hits;
}

/* ── self-test: الفحص اللي ماجرّبناه على حالة معروفة مش فحص ─────────── */
const SELF_BAD = ['فاضل ٣ يوم', 'باقي ${n} يوم', '${items.length} قضية', 'عندك ١١ أيام'];
const SELF_GOOD = ['باقي ${counted(n, DAY_FORMS)}', '١٢/١٢/٢٠٢٦', '125,000 ج.م', '٢٠ ميجابايت', '٣ أيام'];

if (process.argv.includes('--self-test')) {
  let bad = 0;
  for (const s of SELF_BAD) {
    if (!findCounts(s).length) {
      console.error(`✗ مااتمسكتش: ${s}`);
      bad++;
    }
  }
  for (const s of SELF_GOOD) {
    const h = findCounts(s);
    if (h.length) {
      console.error(`✗ اتمسكت وهي سليمة: ${s} → ${h.map((x) => x.match).join(' · ')}`);
      bad++;
    }
  }
  if (bad) {
    console.error(`\n${bad} حالة غلط في الفحص نفسه — الفحص مش شغال`);
    process.exit(1);
  }
  console.log(`✓ الفحص بيمسك ${SELF_BAD.length} حالة وحشة وبيسيب ${SELF_GOOD.length} سليمة`);
  process.exit(0);
}

/* ── جمع النص الظاهر من الـAST ───────────────────────────────────────── */
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts)$/.test(name)) out.push(p);
  }
  return out;
}

const files = ROOTS.flatMap((r) => (existsSync(join(REPO, r)) ? walk(join(REPO, r)) : []));
const hits = [];

for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const add = (node, text) => {
    if (!text || !text.trim()) return;
    for (const h of findCounts(text)) {
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      hits.push({ file: relative(REPO, file), line: line + 1, text: text.trim().replace(/\s+/g, ' ').slice(0, 90), ...h });
    }
  };
  const visit = (node) => {
    if (ts.isJsxText(node)) {
      // `{n} يوم` — الرقم في JsxExpression والنص بعده في JsxText، فبنلزق
      // ${} في الأول عشان نفس القاعدة تمسكه.
      const parent = node.parent;
      const idx = parent?.children ? parent.children.indexOf(node) : -1;
      const prev = idx > 0 ? parent.children[idx - 1] : null;
      const prefix = prev && ts.isJsxExpression(prev) ? '${x} ' : '';
      add(node, prefix + node.getText(sf));
    } else if (ts.isTemplateExpression(node)) {
      add(node, node.getText(sf));
    } else if (ts.isNoSubstitutionTemplateLiteral(node)) {
      add(node, node.text);
    } else if (ts.isStringLiteral(node)) {
      const p = node.parent;
      const skip =
        ts.isImportDeclaration(p) ||
        ts.isExportDeclaration(p) ||
        ts.isJsxAttribute(p) ||
        (ts.isPropertyAssignment(p) === false && ts.isPropertyDeclaration(p));
      const looksLikeText = new RegExp(`[${AR}]`).test(node.text);
      if (!skip && looksLikeText) add(node, node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

// نصوص الترجمة كمان: ar.json بيتقرا ويتعرض زي أي نص.
const i18n = join(REPO, 'src/i18n/ar.json');
if (existsSync(i18n)) {
  const walkJson = (obj, path) => {
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string') {
        for (const h of findCounts(v)) hits.push({ file: 'src/i18n/ar.json', line: 0, text: `${path}${k}: ${v.slice(0, 70)}`, ...h });
      } else if (v && typeof v === 'object') walkJson(v, `${path}${k}.`);
    }
  };
  walkJson(JSON.parse(readFileSync(i18n, 'utf8')), '');
}

/* ── الحكم ──────────────────────────────────────────────────────────── */
// استثناءات مكتوبة بسببها — زي silent-catch-allow. الحالة اللي بقت مش موجودة
// بتفشل كمان: استثناء قديم بيداري حاجة مش موجودة وبيوهم إن الفحص سايبها بقصد.
const allow = existsSync(ALLOW) ? JSON.parse(readFileSync(ALLOW, 'utf8')) : [];
const usedAllow = new Set();
const kept = hits.filter((h) => {
  const i = allow.findIndex((a) => a.file === h.file && a.match === h.match);
  if (i === -1) return true;
  usedAllow.add(`${h.file}|${h.match}`);
  return false;
});
const stale = allow.filter((a) => !usedAllow.has(`${a.file}|${a.match}`));
hits.length = 0;
hits.push(...kept);

hits.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : { count: hits.length };
const list = process.argv.includes('--list');
if (list) {
  for (const h of hits.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)) {
    console.log(`${h.file}:${h.line}  [${h.kind}] ${h.match}  «${h.text}»`);
  }
  console.log('');
}

if (stale.length) {
  console.error(`✗ ${stale.length} استثناء في plurals-allow.json مش لاقي حالته — شيله:`);
  for (const a of stale) console.error(`  · ${a.file} ${a.match}`);
  process.exit(1);
}
if (hits.length > baseline.count) {
  console.error(`✗ عدد+اسم: ${hits.length} موضع، والأساس ${baseline.count} — زاد ${hits.length - baseline.count}.`);
  console.error('  استخدم counted() من lib/ar.ts بدل ما تكتب الاسم بنفسك.');
  // مش بنحاول نخمّن «الجديد» — الترتيب بيتغيّر مع أي سطر بيتزح. `--list` بيطبع
  // كل المواضع مرتبة، واللي بيصلّح بيفتحه.
  console.error('  شوف: node scripts/check-plurals.mjs --list');
  process.exit(1);
}
const less = baseline.count - hits.length;
console.log(
  `✓ عدد+اسم: ${hits.length} موضع — الأساس ${baseline.count}${less > 0 ? ` (نزل ${less} — نزّل الأساس في scripts/plurals-debt.json)` : ''}`,
);
