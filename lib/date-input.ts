// منطق حقل التاريخ: تحويل اللي المستخدم بيكتبه لـ`yyyy-mm-dd` من غير أي زحزحة
// يوم. منفصل عن الكومبوننت عشان الاختبارات تشغّله من غير JSX.
export const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/** ٢١/١٢/٢٠٢٦ → 21/12/2026 (أرقام عربية أو فارسية → لاتينية). */
export function latinDigits(raw: string): string {
  return raw.replace(/[٠-٩]/g, (c) => String(AR_DIGITS.indexOf(c))).replace(/[۰-۹]/g, (c) => String(FA_DIGITS.indexOf(c)));
}

/** تاريخ صالح ولا لأ — بالحساب مش بالتخمين (٣١ فبراير مرفوض). */
export function validDate(y: number, m: number, day: number): boolean {
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(y, m - 1, day));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === day;
}

const iso = (y: number, m: number, day: number) => `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/**
 * بيفهم: `21/12/2026` · `21-12-2026` · `21.12.2026` · `2026-12-21` ·
 * `21122026` · `٢١/١٢/٢٠٢٦`. بيرجّع `''` للفراغ و`null` للي مش مفهوم.
 */
export function parseDate(input: string): string | null {
  const s = latinDigits(input).trim().replace(/\s+/g, '');
  if (!s) return '';
  const ymd = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymd) {
    const [y, m, day] = [Number(ymd[1]), Number(ymd[2]), Number(ymd[3])];
    return validDate(y, m, day) ? iso(y, m, day) : null;
  }
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const m = Number(dmy[2]);
    let y = Number(dmy[3]);
    if (y < 100) y += 2000;
    return validDate(y, m, day) ? iso(y, m, day) : null;
  }
  const packed = s.match(/^(\d{8})$/);
  if (packed) {
    const day = Number(s.slice(0, 2));
    const m = Number(s.slice(2, 4));
    const y = Number(s.slice(4, 8));
    return validDate(y, m, day) ? iso(y, m, day) : null;
  }
  return null;
}

/** yyyy-mm-dd → 21/12/2026 للعرض في الحقل. */
export function displayDate(value: string): string {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}
