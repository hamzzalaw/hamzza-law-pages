// Arabic counting, written once.
//
// The office writes in Egyptian colloquial, and colloquial Arabic agrees the
// counted noun with the number:
//   1        → singular        بعد دقيقة — فاضل يوم
//   2        → dual            بعد دقيقتين — فاضل يومين
//   3–10     → plural          بعد ٥ دقايق — فاضل ٣ أيام
//   11–99    → singular        بعد ١٥ دقيقة — فاضل ٢٠ يوم
//   100+     → singular        بعد ١٠٠ دقيقة — فاضل ١٠٠ يوم
//
// Numbers are Latin with a thousands separator; dates stay Arabic-Indic.
// The office decided this after «٥٬٠٠٠» was read as «٠,٠٠٠»: the Arabic-Indic zero
// is a dot, so a figure made of zeros reads as punctuation. Anything a person
// counts, adds or decides on is Latin; anything a person reads as a date
// (١٨‏/١٢‏/٢٠٢٦) keeps Arabic-Indic digits. The counted noun still agrees —
// «محاولتين» not «2 محاولات».

const GROUPED = new Intl.NumberFormat('en-US');

/** A number written the way the office reads figures: 1200 → «1,200». */
export function arNum(value: number | string): string {
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
  if (!Number.isFinite(n)) return String(value);
  return GROUPED.format(n);
}

export type CountForms = {
  /** 1: «يوم» */
  one: string;
  /** 2: «يومين» — written without a numeral, because «٢ يومين» is wrong */
  two: string;
  /** 3–10: «أيام» */
  few: string;
  /** 11 and above: «يوم» */
  many: string;
};

/** «٣ أيام» — «يومين» — «١١ يوم» — «يوم» */
export function counted(n: number, forms: CountForms): string {
  const abs = Math.abs(n);
  if (abs === 1) return forms.one;
  if (abs === 2) return forms.two;
  if (abs >= 3 && abs <= 10) return `${arNum(abs)} ${forms.few}`;
  return `${arNum(abs)} ${forms.many}`;
}

export const DAY_FORMS: CountForms = { one: 'يوم', two: 'يومين', few: 'أيام', many: 'يوم' };
export const MINUTE_FORMS: CountForms = { one: 'دقيقة', two: 'دقيقتين', few: 'دقايق', many: 'دقيقة' };
export const HOUR_FORMS: CountForms = { one: 'ساعة', two: 'ساعتين', few: 'ساعات', many: 'ساعة' };
export const POA_FORMS: CountForms = { one: 'توكيل', two: 'توكيلين', few: 'توكيلات', many: 'توكيل' };
export const CLIENT_FORMS: CountForms = { one: 'موكل', two: 'موكلين', few: 'موكلين', many: 'موكل' };
export const CASE_FORMS: CountForms = { one: 'قضية', two: 'قضيتين', few: 'قضايا', many: 'قضية' };
export const SESSION_FORMS: CountForms = { one: 'جلسة', two: 'جلستين', few: 'جلسات', many: 'جلسة' };
export const EVENT_FORMS: CountForms = { one: 'موعد', two: 'موعدين', few: 'مواعيد', many: 'موعد' };
export const TASK_FORMS: CountForms = { one: 'مهمة', two: 'مهمتين', few: 'مهام', many: 'مهمة' };
export const NOTIFICATION_FORMS: CountForms = { one: 'تنبيه', two: 'تنبيهين', few: 'تنبيهات', many: 'تنبيه' };
export const COPY_FORMS: CountForms = { one: 'نسخة', two: 'نسختين', few: 'نسخ', many: 'نسخة' };
export const ROW_FORMS: CountForms = { one: 'صف', two: 'صفين', few: 'صفوف', many: 'صف' };
export const GRANT_FORMS: CountForms = { one: 'منحة', two: 'منحتين', few: 'منح', many: 'منحة' };
export const APPEAL_FORMS: CountForms = { one: 'طعن', two: 'طعنين', few: 'طعون', many: 'طعن' };
export const NOTE_FORMS: CountForms = { one: 'ملاحظة', two: 'ملاحظتين', few: 'ملاحظات', many: 'ملاحظة' };
export const PAGE_FORMS: CountForms = { one: 'صفحة', two: 'صفحتين', few: 'صفحات', many: 'صفحة' };
export const LETTER_FORMS: CountForms = { one: 'حرف', two: 'حرفين', few: 'حروف', many: 'حرف' };
export const USER_FORMS: CountForms = { one: 'مستخدم', two: 'مستخدمين', few: 'مستخدمين', many: 'مستخدم' };
export const INVITE_FORMS: CountForms = { one: 'دعوة', two: 'دعوتين', few: 'دعوات', many: 'دعوة' };
export const DOC_FORMS: CountForms = { one: 'مستند', two: 'مستندين', few: 'مستندات', many: 'مستند' };
export const JUDGMENT_FORMS: CountForms = { one: 'حكم', two: 'حكمين', few: 'أحكام', many: 'حكم' };
export const REQUEST_FORMS: CountForms = { one: 'طلب', two: 'طلبين', few: 'طلبات', many: 'طلب' };
export const BRANCH_FORMS: CountForms = { one: 'فرع', two: 'فرعين', few: 'فروع', many: 'فرع' };
export const PERMISSION_FORMS: CountForms = { one: 'صلاحية', two: 'صلاحيتين', few: 'صلاحيات', many: 'صلاحية' };
export const POWER_FORMS: CountForms = { one: 'توكيل', two: 'توكيلين', few: 'توكيلات', many: 'توكيل' };
export const NUMBER_FORMS: CountForms = { one: 'رقم', two: 'رقمين', few: 'أرقام', many: 'رقم' };

/** «باقي ٣ أيام» — «متأخر يومين» — «النهاردة» — the deadline countdown. */
export function daysLeftText(days: number): string {
  if (days === 0) return 'النهاردة';
  return days < 0 ? `متأخر ${counted(days, DAY_FORMS)}` : `باقي ${counted(days, DAY_FORMS)}`;
}
