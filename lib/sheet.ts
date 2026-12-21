'use client';

// قارئ ملف الجدول في المتصفح: `read-excel-file` (npm) بدل `xlsx` (SheetJS).
// الجزء النقي (الحدود + تحويل الصفوف لـCSV) في `lib/sheet-csv.ts` عشان يتفحص
// في node من غير ما نحمّل مكتبة جدول.
//
// **اللي بيتقرا هنا هو xlsx بس** (الملفات القديمة .xls مرفوضة برسالة)، والـCSV
// بيفضل على مسار النص (`file.text()`) زي ما هو: القارئ الثنائي بيفسّر البايتات
// Latin-1 فيبوّظ العربي.

import { readSheet } from 'read-excel-file/browser';
import { SheetError, assertSheetFile, assertSheetShape, rowsToCsv } from './sheet-csv';

export { MAX_SHEET_BYTES, MAX_SHEET_COLS, MAX_SHEET_ROWS, SheetError, cellText, rowsToCsv } from './sheet-csv';

/** بيقرا أول ورقة في ملف xlsx ويرجّعها CSV. بيرمي `SheetError` برسالة عربية. */
export async function sheetToCsv(file: File): Promise<string> {
  assertSheetFile(file.name, file.size);

  let rows: unknown[][];
  try {
    rows = (await readSheet(file)) as unknown[][];
  } catch {
    // الملف مش xlsx سليم: ترويسة تالفة، أو امتداده غلط، أو مش ملف Excel أصلًا.
    throw new SheetError('مش قادر أقرا الملف ده كـExcel. اتأكد إنه ملف .xlsx سليم — أو حوّله CSV وجرّب تاني.');
  }

  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  assertSheetShape(rows.length, width);

  const csv = rowsToCsv(rows);
  if (!csv.trim()) throw new SheetError('الورقة فاضية — مفيش صفوف فيها بيانات.');
  return csv;
}
