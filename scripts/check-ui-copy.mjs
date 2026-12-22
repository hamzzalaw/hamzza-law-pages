#!/usr/bin/env node
// فحص «كلام المطوّر في واجهة المستخدم».
//
// العيب اللي الفحص ده بيمنعه (جولة قبول ٢٢ ديسمبر): حقل «المبنى» كان تحته
// «بيظهر في صفحة القضية — مكانش ليه أي شاشة تعديل» وحقل «آخر إجراء» كان تحته
// «بيتقبل في PATCH /api/cases/:id». ده كلام بيني وبين الكود، **بيظهر لمحامي**.
//
// القاعدة: أي نص بيشوفه المستخدم (placeholder · title · helper تحت الحقل · نص زرار)
// ممنوع فيه: مسار API · اسم ميثود HTTP · اسم ملف · «شاشة تعديل» · «العقد» · «مكانش».
//
// الفحص بيقرا الـJSX سطر سطر وبياخد النص العربي في السمات والحروف، وبيتجاهل
// التعليقات (// و /* */ و {/* */}) لأن دي مذكرات الكود مش واجهة.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const FILES = execFileSync('git', ['ls-files', '*.tsx'], { encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && !f.startsWith('out/') && !f.includes('node_modules'));

// كلمات ممنوعة في نص المستخدم. كل واحدة ليها سبب من عيب حصل فعلًا.
const BANNED = [
  { re: /\bPATCH\b|\bPOST\b|\bGET \/|\/api\//, why: 'مسار أو ميثود API' },
  { re: /\bendpoint\b|\bpayload\b|\bJSON\b/i, why: 'مصطلح تقني' },
  { re: /شاشة تعديل/, why: 'كلام عن تاريخ الشاشات' },
  { re: /مكانش/, why: 'كلام عن الماضي/الكود' },
  { re: /العقد\b/, why: 'مصطلح API' },
  { re: /\.tsx?\b/, why: 'اسم ملف' },
];

// نص عربي داخل سمة أو بين وسوم، مع تجاهل التعليقات.
const ARABIC = /[\u0600-\u06FF]/;

let bad = 0;
for (const file of FILES) {
  const src = readFileSync(file, 'utf8');
  const lines = src.split('\n');
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    // تعليقات الكود مش واجهة.
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.startsWith('{/*')) return;
    // بنقيس النص الظاهر بس: سمات النص + الحروف العربية في JSX.
    const visible = [
      ...(line.match(/(?:placeholder|title|aria-label|alt)="([^"]*)"/g) ?? []),
      ...(line.match(/>\s*([^<>{}]*[\u0600-\u06FF][^<>{}]*)\s*</g) ?? []),
      ...(line.match(/(?:hint|label)="([^"]*)"/g) ?? []),
      // نص JSX اللي على سطر لوحده (بين وسمين على سطرين) — ده اللي الفحص الأول فاته:
      // «بيتقبل في PATCH …» كانت سطر لوحده بين <span> و</span>.
      ...(/^[^<>{}]+$/.test(trimmed) && ARABIC.test(trimmed) ? [trimmed] : []),
    ].join(' ');
    if (!visible || !ARABIC.test(visible)) return;
    for (const b of BANNED) {
      if (b.re.test(visible)) {
        console.log(`✗ ${file}:${i + 1} — ${b.why} في نص المستخدم: ${visible.trim().slice(0, 120)}`);
        bad++;
      }
    }
  });
}

if (bad > 0) {
  console.error(`\n${bad} نص بيشوفه المستخدم فيه كلام كود. النص ده واجهة، مش مذكرات.`);
  process.exit(1);
}
console.log(`✓ مفيش كلام كود في نص المستخدم (${FILES.length} ملف tsx)`);
