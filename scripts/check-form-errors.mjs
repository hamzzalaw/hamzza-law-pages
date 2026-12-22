#!/usr/bin/env node
// فحص «رسالة الخطأ لازم تتعلن».
//
// العيب اللي الفحص ده بيمنعه (جولة قبول ٢٢ ديسمبر): «سجّل الإيداع» بيرفض والرسالة
// موجودة في الصفحة بس **مش متعلنة** (`role="alert"` مش موجود)، فالمراجع بيدوّر على
// [role=alert] ومالقاش حاجة — ومن ناحية قارئ الشاشة الرسالة مش موجودة خالص.
//
// القاعدة: أي عنصر بيعرض نص خطأ ({error} / {err} …) ولونه خطر لازم يكون role="alert"،
// وإلا مش رسالة، ده زينة.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const FILES = execFileSync('git', ['ls-files', '*.tsx'], { encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && !f.startsWith('out/') && !f.includes('node_modules'));

const DANGER = /text-danger|--danger/;
const ERR_VAR = /\{[a-zA-Z]*[Ee]rror[a-zA-Z]*\}/;

let bad = 0;
for (const file of FILES) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (!DANGER.test(line) || !ERR_VAR.test(line)) return;
    if (/role="alert"/.test(line)) return;
    console.log(`✗ ${file}:${i + 1} — نص خطأ من غير role="alert": ${line.trim().slice(0, 110)}`);
    bad++;
  });
}

if (bad > 0) {
  console.error(`\n${bad} رسالة خطأ مش متعلنة. الرسالة اللي مش متعلنة = رسالة مش موجودة.`);
  process.exit(1);
}
console.log(`✓ كل رسائل الخطأ متعلنة (${FILES.length} ملف tsx)`);
