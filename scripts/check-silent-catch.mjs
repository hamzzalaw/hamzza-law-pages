#!/usr/bin/env node
// فشل بيتحوّل لفراغ: `.catch(() => [])` و`.catch(() => null)` و`setX([])`.
//
// الفراغ بيدّعي حقيقة («مفيش بيانات») والفشل حاجة تانية خالص. في `documents`
// الحكاية كانت ملف بيترفع من غير ربط وهو ساكت. الفحص ده بيمسك أي catch بيرجّع
// قيمة فاضية من غير ما يسجّل الفشل في ستيت أو يعرض لافتة.
//
// مسموح لو الـhandler فيه set*Error/set*Failed أو toast أو console.error/warn
// أو throw. والباقي اللي مش بيضر (قراءة عرض بس) بيتسجل في
// scripts/silent-catch-allow.json بسبب مكتوب — والقايمة بتتقادم: أي مدخل مش
// لاقي اللي بيوصفه = فشل.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const DIRS = ['src', 'app', 'components', 'lib'];
const ALLOW = join(ROOT, 'scripts', 'silent-catch-allow.json');

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(name)) files.push(p);
  }
};
for (const d of DIRS) walk(join(ROOT, d));

// الـcatch ممكن يكون متعدد السطور، فبنوازن الأقواس من أول `(` بعد `.catch`.
function handlerAt(src, i) {
  const open = src.indexOf('(', i);
  if (open === -1) return null;
  let depth = 0;
  for (let j = open; j < src.length; j++) {
    if (src[j] === '(') depth++;
    else if (src[j] === ')') {
      depth--;
      if (depth === 0) return { text: src.slice(open, j + 1), start: open, end: j + 1 };
    }
  }
  return null;
}

const EMPTY = new Set(['[]', '{}', 'null', 'undefined', '0', "''", '""', 'false']);
// كائن كل قيمه فاضية = نفس الفراغ بس متلفّف: { items: [] }.
const EMPTY_OBJECT =
  /^\{\s*(([A-Za-z0-9_$]+)\s*:\s*(\[\]|\{\}|null|undefined|0|false|''|"")\s*,\s*)*([A-Za-z0-9_$]+)\s*:\s*(\[\]|\{\}|null|undefined|0|false|''|"")\s*,?\s*\}$/;
const EMPTY_SETTER = /set[A-Za-z0-9_]*\s*\(\s*(\[\s*\]|null|undefined|0|''|""|false|\{\s*\})\s*\)/;
const RECORDED =
  /set[A-Za-z0-9_]*(Error|Err|Failed|Issue|Blocked|Notice)\s*\(|toast\s*\(|console\.(error|warn)\s*\(|throw\s|onError|ok:\s*false/;

// القيمة اللي الـhandler بيرجّعها، بعد ما نشيل الأقواس اللي حوالينها.
function returned(text) {
  // handlerAt بيرجّع الـhandler بأقواسه المتوازنة، فبنشيلها الأول.
  let t = text.trim();
  if (t.startsWith('(') && t.endsWith(')')) t = t.slice(1, -1).trim();
  const i = t.indexOf('=>');
  if (i === -1) return '';
  let body = t.slice(i + 2).trim();
  while (/^\(.*\)$/.test(body) && body.startsWith('(')) body = body.slice(1, -1).trim();
  return body.replace(/;$/, '').trim();
}

let allow = [];
try {
  allow = JSON.parse(readFileSync(ALLOW, 'utf8'));
} catch {
  allow = [];
}
const used = new Set();

const bad = [];
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const rel = relative(ROOT, file);
  let i = -1;
  while ((i = src.indexOf('.catch(', i + 1)) !== -1) {
    const h = handlerAt(src, i);
    if (!h) continue;
    const text = h.text.replace(/\s+/g, ' ').trim();
    const line = src.slice(0, i).split('\n').length;
    // فاضي؟ (بيرجّع فراغ، أو بيحط فراغ في ستيت)
    const body = returned(text);
    const emptyish = EMPTY.has(body) || EMPTY_OBJECT.test(body) || EMPTY_SETTER.test(text);
    if (!emptyish) continue;
    if (RECORDED.test(text)) continue;
    // المطابقة على اللي قبل `.catch` كمان، عشان الاستثناء يوصف السطر مش
    // الـhandler المجرّد (اتنين `() => {}` مش حاجة واحدة).
    const before = src
      .slice(Math.max(0, i - 140), i)
      .replace(/\s+/g, ' ')
      .trim();
    const hay = `${before} ${text}`;
    const hit = allow.find((a) => a.file === rel && hay.includes(a.match));
    if (hit) {
      used.add(hit);
      continue;
    }
    // اسم الستيت اللي بيتملى بفراغ: هو اللي المستخدم بيشوف نتيجته على الشاشة.
    const target = (text.match(/set[A-Za-z0-9_]+/) || [''])[0];
    bad.push({ file: rel, line, text: text.slice(0, 110), target });
  }
}

// ── نص الكود من غير تعليقات ─────────────────────────────────────────────────
// عدّ `apiSafe` على الملف الخام كان بيحسب الكلمة في التعليقات كمان: سطر واحد
// بيقول «apiSafe ممنوع» كان بيرفع العدّاد ويكسّر البوابة. إنذار كداب بيخلّي
// الإنذار الحقيقي يعدّي. بنشيل التعليقات ونسيب السلاسل النصية زي ما هي،
// وبنحافظ على عدد الأسطر عشان أرقام السطور تفضل صح.
function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const next = src[i + 1];
    if (c === '/' && next === '/') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && next === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') out += '\n';
        i++;
      }
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const quote = c;
      out += c;
      i++;
      while (i < n) {
        const ch = src[i];
        out += ch;
        if (ch === '\\') {
          if (i + 1 < n) {
            out += src[i + 1];
            i += 2;
            continue;
          }
        }
        i++;
        if (ch === quote) break;
      }
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

// ── apiSafe: نفس الكدبة متلفّفة في اسم بيقول «آمن» ─────────────────────────
// `apiSafe` بترجّع null على أي فشل، فالشاشة تقول «مفيش». مش بنصلحها هنا —
// بنعدّها: العدد بيبان في كل دفعة، وأي زيادة = فشل. النقص مسموح.
// كل موضع محتاج قرار مسجّل في scripts/api-safe-debt.json: optional (بسبب) أو
// must-show. اللي من غير قرار = دَين معلوم، بيتطبع، ومش بيتحوّل لصمت.
const DEBT = join(ROOT, 'scripts', 'api-safe-debt.json');
let debt = { baseline: 0, sites: [] };
try {
  debt = JSON.parse(readFileSync(DEBT, 'utf8'));
} catch {
  debt = { baseline: 0, sites: [] };
}
const safeSites = [];
for (const file of files) {
  const rel = relative(ROOT, file);
  if (rel === join('lib', 'api.ts')) continue; // التعريف نفسه مش موضع استخدام
  // من غير التعليقات: الكلمة في تعليق مش استخدام.
  const src = stripComments(readFileSync(file, 'utf8'));
  const n = (src.match(/\bapiSafe\b/g) || []).length;
  for (let k = 0; k < n; k++) safeSites.push(rel);
}
const safeFiles = [...new Set(safeSites)];
const decided = safeSites.filter((rel) => debt.sites.some((x) => x.file === rel)).length;
const undecided = safeSites.length - decided;
console.log(
  `apiSafe: ${safeSites.length} موضع · ${safeFiles.length} ملف (${decided} قرار · ${undecided} دَين معلوم) — الأساس ${debt.baseline}`,
);
if (undecided > 0)
  console.log(`  دَين من غير قرار: ${[...new Set(safeSites.filter((rel) => !debt.sites.some((x) => x.file === rel)))].join(' · ')}`);
let debtFailed = false;
if (safeSites.length > debt.baseline) {
  console.log(`❌ apiSafe زادت: ${safeSites.length} > الأساس ${debt.baseline}`);
  debtFailed = true;
} else if (safeSites.length < debt.baseline) {
  console.log(`(تنبيه) apiSafe نقصت: ${safeSites.length} < الأساس ${debt.baseline} — نزّل الأساس في scripts/api-safe-debt.json`);
}

const stale = allow.filter((a) => !used.has(a));
for (const b of bad) {
  // السطر لوحده («سطر ٤٧») مش بيقول ليه. اللي بيصلحه لازم يعرف المستخدم
  // هيشوف إيه: شاشة بتقول «مفيش بيانات» وهو مش عارف إن الطلب فشل.
  const what = b.target ? `«${b.target}» هتفضل فاضية` : 'القيمة هتفضل فاضية';
  console.log(`❌ ${b.file}:${b.line}`);
  console.log(`   ${what}، والمستخدم هيفتكر «مفيش بيانات» — مش إن الطلب فشل.`);
  console.log(`   الكود: ${b.text}`);
  console.log(
    '   الإصلاح: سجّل الفشل (set*Error / set*Failed) أو اعرض لافتة. لو الفراغ مش بيضر، ضيفه في scripts/silent-catch-allow.json بسبب مكتوب.',
  );
}
for (const a of stale) console.log(`❌ مدخل قديم في القايمة مش لاقي اللي بيوصفه: ${a.file} — «${a.match}»`);

if (bad.length || stale.length || debtFailed) {
  console.error(
    `\n${bad.length} مكان بيقول للمستخدم «مفيش حاجة» وهو مش عارف إن الطلب فشل${stale.length ? ` · ${stale.length} مدخل قديم` : ''}`,
  );
  console.error('كل سطر فوق = شاشة هتكدب على اللي بيستخدمها. سجّل الفشل في ستيت أو اعرض لافتة.');
  process.exit(1);
}
console.log(
  `✓ مفيش catch بيحوّل فشل لفراغ بصمت (${files.length} ملف، ${allow.length} استثناء مسجّل) · apiSafe ${safeSites.length}/${debt.baseline} بلا زيادة`,
);
