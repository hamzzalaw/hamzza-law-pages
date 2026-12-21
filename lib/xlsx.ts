// قراءة ملف Excel اللي المستخدم بيرفعه → CSV.
//
// كان `xlsx` (SheetJS) — نسخة npm القديمة فيها ثغرات prototype pollution وReDoS،
// والنسخة المصلّحة موجودة على CDN بس، والـCDN ممنوع في المشروع ده. فبقى `exceljs`
// (من npm، جوه الباندل).
//
// التنفيذ واحد هنا لأن الشاشتين (`components/ImportFlow.tsx` و
// `src/features/import/ImportScreen.tsx`) بيعملوا نفس الحاجة بالظبط؛ نسختين =
// نسخة هتتصلح ونسخة هتفضل غلط.
import ExcelJS from 'exceljs';

const BAD_FILE = 'الملف ده مش ملف Excel صالح — جرّب تفتحه في Excel وتصدّره تاني، أو ارفعه CSV.';

function cellText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    // خلية فيها معادلة: القيمة المحسوبة، ولو مفيش، نص المعادلة نفسه.
    if ('result' in o) return cellText(o.result);
    if ('richText' in o && Array.isArray(o.richText)) {
      return (o.richText as Array<{ text?: string }>).map((r) => r.text ?? '').join('');
    }
    if ('text' in o) return cellText(o.text);
    if ('hyperlink' in o) return cellText(o.text ?? o.hyperlink);
  }
  return String(v);
}

function csvCell(text: string): string {
  if (!/[",\n\r]/.test(text)) return text;
  return `"${text.replace(/"/g, '""')}"`;
}

/** CSV من بايتات ملف Excel. بيرمي رسالة عربية مفهومة لو الملف تالف. */
export async function xlsxBufferToCsv(buf: ArrayBuffer): Promise<string> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf);
  } catch {
    throw new Error(BAD_FILE);
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('الملف مفيهوش أي ورقة بيانات — ارفع ملف فيه شيت واحد على الأقل.');

  const lines: string[] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const values = Array.isArray(row.values) ? row.values.slice(1) : [];
    const cells = values.map((v) => csvCell(cellText(v)));
    // صف كله فراغ = مش صف بيانات؛ نفس سلوك `blankrows: false` القديم.
    if (cells.some((c) => c !== '')) lines.push(cells.join(','));
  });
  return lines.join('\n');
}

export async function xlsxToCsv(file: File): Promise<string> {
  // .xls القديم (BIFF) مش بيقراه exceljs — رسالة واضحة أحسن من انهيار.
  if (/\.xls$/i.test(file.name)) {
    throw new Error('صيغة .xls القديمة مش مدعومة — افتح الملف في Excel واعمله Save As بصيغة .xlsx، أو صدّره CSV.');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('الملف أكبر من ٢٠ ميجا — قسّمه أو صدّره CSV.');
  }
  return xlsxBufferToCsv(await file.arrayBuffer());
}
