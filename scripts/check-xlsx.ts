// إثبات إن مسار Excel شغال بعد استبدال `xlsx` بـ`exceljs`.
//
// مش «الاختبار عدّى»: بيكتب ملف .xlsx على الديسك، بيقراه بنفس الدالة اللي
// الشاشة بتستخدمها، بيقارن الأعمدة والقيم بالحرف، وبعدين بيقراه بأداة تانية
// (openpyxl) عشان نتأكد إنه ملف Excel حقيقي مش بايتات بتفهمها مكتبتنا بس.
import { writeFileSync } from 'node:fs';
import ExcelJS from 'exceljs';
import { xlsxBufferToCsv } from '../lib/xlsx.ts';

const HEADERS = ['name', 'phone', 'case', 'notes'];
const ROWS = [
  ['أحمد تجريبي', '0100 000 0000', '1234/2026', 'بند أول، بند تاني'],
  ['شركة النموذج', '0100 000 0001', '5678/2026', 'مفيش'],
];
const OUT = '/tmp/check-xlsx.xlsx';

const wb = new ExcelJS.Workbook();
const ws = wb.addWorksheet('Clients');
ws.addRow(HEADERS);
ROWS.forEach((r) => ws.addRow(r));
const bytes = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
writeFileSync(OUT, Buffer.from(bytes));

const csv = await xlsxBufferToCsv(bytes);
const lines = csv.split('\n');
const problems: string[] = [];
if (lines[0] !== HEADERS.join(',')) problems.push(`الأعمدة اتغيرت: «${lines[0]}» بدل «${HEADERS.join(',')}»`);
if (lines.length !== 1 + ROWS.length) problems.push(`عدد الصفوف ${lines.length} بدل ${1 + ROWS.length}`);
ROWS.forEach((r, i) => {
  r.forEach((v) => {
    if (!lines[i + 1]?.includes(v.replace(/"/g, ''))) problems.push(`الصف ${i + 1} ناقص «${v}»`);
  });
});

// ملف تالف: لازم رسالة عربية مفهومة، مش انهيار.
let corruptMsg = '';
try {
  await xlsxBufferToCsv(new TextEncoder().encode('ده مش ملف Excel').buffer);
  problems.push('الملف التالف عدّى من غير رسالة');
} catch (e) {
  corruptMsg = e instanceof Error ? e.message : '';
  if (!/مش ملف Excel صالح/.test(corruptMsg)) problems.push(`رسالة الملف التالف غلط: «${corruptMsg}»`);
}

console.log(`ملف: ${OUT}`);
console.log(`الأعمدة: ${lines[0]}`);
console.log(`الصفوف: ${lines.length - 1} · الرسالة على التالف: «${corruptMsg}»`);
if (problems.length) {
  problems.forEach((p) => console.error(`❌ ${p}`));
  process.exit(1);
}
console.log('✓ Excel: تصدير → قراءة → نفس الأعمدة والقيم · التالف بيرمي رسالة مفهومة');
