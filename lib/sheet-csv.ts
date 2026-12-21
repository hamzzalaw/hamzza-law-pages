// قراءة ملف جدول اختاره المستخدم → CSV — الجزء النقي (من غير أي مكتبة جدول).
//
// قبل كده كان `xlsx` (SheetJS): نسخة 0.18.5 من npm كانت فيها ثغرات prototype
// pollution و ReDoS، والنسخة اللي بعدها مكانتش بتتنشر على npm خالص، فالريبو كان
// بيسحبها من CDN خارجي (tarball) — يعني حزمة من مصدر مش npm في نظام مكتب محاماة
// بيستقبل ملفات من بره. بدلها `read-excel-file` من npm، والقارئ نفسه في
// `lib/sheet.ts`؛ اللي هنا بيتفحص في node من غير ما نحمّل أي مكتبة.
//
// **أي ملف جاي من بره لازم يكون له سقف**، ورسالة الخطأ بتقول السبب والحل.

/** ٥ ميجا: أكبر من أي قالب استيراد حقيقي، وأصغر بكتير من إنه يعلّق التاب. */
export const MAX_SHEET_BYTES = 5 * 1024 * 1024;
/** سقف صفوف: الاستيراد على الخادم بيتقفل عند ٥٠٠ صف، فده هامش واسع. */
export const MAX_SHEET_ROWS = 5000;
/** سقف أعمدة: قوالب الاستيراد ٥–٨ أعمدة؛ ٦٠ بيمنع ورقة عريضة بشكل مرضي. */
export const MAX_SHEET_COLS = 60;

export class SheetError extends Error {}

const SHEET_EXT = /\.xlsx$/i;
const LEGACY_EXT = /\.xls$/i;

function mb(bytes: number): string {
  return String(Math.round((bytes / (1024 * 1024)) * 10) / 10);
}

/** الحراس: بتتنفذ قبل أي قراءة، ورسالتها بتقول السبب والحل. */
export function assertSheetFile(name: string, size: number): void {
  if (LEGACY_EXT.test(name)) {
    throw new SheetError('ملفات Excel القديمة (.xls) مش مدعومة. افتح الملف في Excel واحفظه بصيغة .xlsx أو CSV وجرّب تاني.');
  }
  if (!SHEET_EXT.test(name)) {
    throw new SheetError('الملف لازم يكون .xlsx أو .csv.');
  }
  if (size > MAX_SHEET_BYTES) {
    throw new SheetError(`الملف ${mb(size)} ميجا، والحد ${mb(MAX_SHEET_BYTES)} ميجا. قسّم الملف أو ابعته على دفعات.`);
  }
  if (size === 0) {
    throw new SheetError('الملف فاضي (صفر بايت). اختار ملف فيه بيانات.');
  }
}

/** حدود الورقة نفسها، بعد القراءة. */
export function assertSheetShape(rowCount: number, width: number): void {
  if (!rowCount) throw new SheetError('الورقة فاضية — مفيش صفوف فيها.');
  if (width > MAX_SHEET_COLS) {
    throw new SheetError(`الورقة فيها ${width} عمود، والحد ${MAX_SHEET_COLS}. شيل الأعمدة الزيادة وجرّب تاني.`);
  }
  if (rowCount > MAX_SHEET_ROWS) {
    throw new SheetError(`الورقة فيها ${rowCount} صف، والحد ${MAX_SHEET_ROWS}. قسّمها على أكتر من ملف.`);
  }
}

/** خلية → نص. التواريخ بتتكتب YYYY/MM/DD زي باقي الشاشات، مش كائن Date. */
export function cellText(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return '';
    const y = cell.getFullYear();
    const m = String(cell.getMonth() + 1).padStart(2, '0');
    const d = String(cell.getDate()).padStart(2, '0');
    return `${y}/${m}/${d}`;
  }
  return String(cell);
}

/** CSV آمن: أي خانة فيها فاصلة أو علامة تنصيص أو سطر جديد بتتقفل بعلامات تنصيص. */
export function rowsToCsv(rows: readonly unknown[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const text = cellText(cell);
          return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(','),
    )
    .filter((line) => line.replace(/,/g, '').trim() !== '')
    .join('\n');
}
