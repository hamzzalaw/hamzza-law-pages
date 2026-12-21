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
const DIRS = ['src', 'app'];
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
  /set[A-Za-z0-9_]*(Error|Failed|Issue|Blocked|Notice)\s*\(|toast\s*\(|console\.(error|warn)\s*\(|throw\s|onError|ok:\s*false/;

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
    const key = `${rel}::${text.slice(0, 80)}`;
    const hit = allow.find((a) => a.file === rel && text.includes(a.match));
    if (hit) {
      used.add(hit);
      continue;
    }
    bad.push({ file: rel, line, text: text.slice(0, 110) });
  }
}

const stale = allow.filter((a) => !used.has(a));
for (const b of bad) console.log(`❌ ${b.file}:${b.line}  ${b.text}`);
for (const a of stale) console.log(`❌ مدخل قديم في القايمة مش لاقي اللي بيوصفه: ${a.file} — «${a.match}»`);

if (bad.length || stale.length) {
  console.error(`\n${bad.length} catch بيحوّل فشل لفراغ من غير ما يسجّله${stale.length ? ` · ${stale.length} مدخل قديم` : ''}`);
  console.error('سجّل الفشل في ستيت (set*Error / set*Failed) أو اعرض لافتة. لو مش بيضر، ضيفه في scripts/silent-catch-allow.json بسبب.');
  process.exit(1);
}
console.log(`✓ مفيش فشل بيتحوّل لفراغ بصمت (${files.length} ملف، ${allow.length} استثناء مسجّل)`);
