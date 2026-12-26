#!/usr/bin/env node
// أحجام الباندل: فحص حتمي من ./out — مفيش شبكة، مفيش وقت.
//
// الجولة الكاملة (audit-network) بتاخد ~٩٠ ثانية على شبكة مبطّئة، فمكانها فحص دوري
// مش بوابة نشر بتحصل كذا مرة في اليوم. اللي بيتحرس هنا هو اللي بيسافر للمستخدم:
// كم بايت في كل فئة. أي تجاوز على الـbaseline = وقف، والرسالة بتقول الفئة وكام.
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, extname, relative } from 'node:path';

const OUT = process.argv[2] ?? 'out';
const BASELINE = process.argv[3] ?? 'scripts/visual/baseline-sizes.txt';
const CATS = {
  js: ['.js', '.mjs'],
  css: ['.css'],
  fonts: ['.woff2', '.woff', '.ttf', '.otf'],
  images: ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.svg', '.ico'],
};
// خطوط PDF.js الافتراضية (pdfjs/standard_fonts) مابيتحمّلش على الشاشة — بتتنزّل
// لما مستند PDF يتفتح. فصلها عن «fonts» بيخلّي سقف الخطوط يقيس اللي المستخدم
// بيستناه فعلًا، ومانع إن ٤٢٨ KB مش بتتحمّل على الشاشة تغطّي على خط موقع بيدخل.
const catOf = (ext, rel) => {
  const base = Object.keys(CATS).find((k) => CATS[k].includes(ext)) ?? null;
  // الفصل بيخص ملفات الخطوط بس — باقي حاجات pdfjs (js/css/صور) بتفضل في فئتها.
  if (base === 'fonts' && /\bpdfjs\b/.test(rel)) return 'pdf-fonts';
  return base;
};

const totals = { js: 0, css: 0, fonts: 0, 'pdf-fonts': 0, images: 0 };
const counts = { js: 0, css: 0, fonts: 0, 'pdf-fonts': 0, images: 0 };
const biggest = { js: [], css: [], fonts: [], 'pdf-fonts': [], images: [] };
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else {
      const rel = relative(OUT, p);
      const cat = catOf(extname(entry.name).toLowerCase(), rel);
      if (!cat) continue;
      const size = statSync(p).size;
      totals[cat] += size;
      counts[cat] += 1;
      biggest[cat].push({ file: rel, size });
    }
  }
};
walk(OUT);

const base = {};
for (const line of readFileSync(BASELINE, 'utf8').split('\n')) {
  const m = line.match(/^\s*([a-z-]+)\s*=\s*(\d+)\s*$/);
  if (m) base[m[1]] = Number(m[2]);
}

let failed = false;
const kb = (n) => `${(n / 1024).toFixed(1)}KB`;
for (const cat of Object.keys(totals)) {
  if (base[cat] === undefined) {
    console.error(`✗ ${cat}: مفيش baseline في ${BASELINE} — الفحص مش قادر يحكم`);
    failed = true;
    continue;
  }
  const delta = totals[cat] - base[cat];
  const sign = delta > 0 ? `+${kb(delta)}` : delta < 0 ? `−${kb(-delta)}` : '±0';
  console.log(
    `${cat.padEnd(10)} ${String(counts[cat]).padStart(3)} ملف · ${kb(totals[cat]).padStart(9)} · baseline ${kb(base[cat]).padStart(9)} · ${sign}`,
  );
  if (delta > 0) {
    failed = true;
    biggest[cat]
      .sort((a, b) => b.size - a.size)
      .slice(0, 3)
      .forEach((b) => console.error(`   ${kb(b.size).padStart(9)} · ${b.file}`));
  }
}
if (failed) {
  console.error(
    '\n✗ الباندل زاد عن الـbaseline — النشر واقف. لو الزيادة مقصودة، حدّث scripts/visual/baseline-sizes.txt في نفس الكوميت واكتب السبب.',
  );
  process.exit(1);
}
console.log('\n✓ أحجام الباندل في الحدود');
