// Formatting for the finance and admin screens.
//
// Western digits (0-9) everywhere, dates as YYYY/MM/DD, times in Cairo. The
// shared lib/format.ts formats with ar-EG digits, which is wrong for numbers a
// lawyer reads out loud on the phone, so these screens format their own.

const TZ = 'Africa/Cairo';

const numberFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

// **الصفر ادعاء، مش فراغ.** الرقم المجهول بيتعرض «—»، والصفر الحقيقي بيفضل ٠.
// قبل كده كانت الدالة بترجّع '0' لأي null/undefined/NaN — يعني أي شاشة بتقرا
// مفتاح ناقص من الخادم كانت بتقول صفر بثقة، وده ادعاء عن الفلوس والعدد.
export function num(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(n)) return '—';
  return numberFmt.format(n);
}

// A non-breaking space keeps the number and its unit on one line: at 360px a
// break between them left «م.ج» stranded on its own line.
export function egp(value: string | number | null | undefined): string {
  return `${num(value)}\u00A0جنيه`;
}

function parts(value: string | Date, options: Intl.DateTimeFormatOptions): Record<string, string> {
  const out: Record<string, string> = {};
  const fmt = new Intl.DateTimeFormat('en-US', { ...options, timeZone: TZ });
  for (const part of fmt.formatToParts(typeof value === 'string' ? new Date(value) : value)) out[part.type] = part.value;
  return out;
}

export function dateYMD(value?: string | Date | null): string {
  if (!value) return '—';
  const p = parts(value, { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${p.year}/${p.month}/${p.day}`;
}

// **حقول التاريخ-فقط** (`dueDate`) بتيجي من الخادم منتصف ليل UTC. عرضها بتوقيت
// القاهرة بينجح هنا (+٢) ويفشل في أي توقيت سالب — فيوم قبل. فبتتعرض كتاريخ UTC.
export function dateOnlyUTC(value?: string | Date | null): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (!Number.isFinite(d.getTime())) return '—';
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}/${m}/${day}`;
}

// الاستحقاق بيتأخر لما **اليوم** يعدّي، مش لما الساعة ٠٠:٠٠ UTC تعدّي — وإلا
// البند يبان «متأخر» طول يوم استحقاقه.
export function isOverdueDate(value?: string | null): boolean {
  if (!value) return false;
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return false;
  const due = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const today = parts(new Date(), { year: 'numeric', month: '2-digit', day: '2-digit' });
  const todayUtc = Date.UTC(Number(today.year), Number(today.month) - 1, Number(today.day));
  return due < todayUtc;
}

export function timeHM(value?: string | Date | null): string {
  if (!value) return '—';
  const fmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: true });
  return fmt.format(typeof value === 'string' ? new Date(value) : value);
}

export function dateTime(value?: string | Date | null): string {
  if (!value) return '—';
  return `${dateYMD(value)} — ${timeHM(value)}`;
}

export function longDate(value?: string | Date | null): string {
  if (!value) return '—';
  const fmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return fmt.format(typeof value === 'string' ? new Date(value) : value);
}

export function monthLabel(year: number, month: number): string {
  const fmt = new Intl.DateTimeFormat('ar-EG', { month: 'long' });
  return fmt.format(new Date(Date.UTC(year, month - 1, 1, 12)));
}

export function todayYMD(): string {
  const p = parts(new Date(), { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${p.year}/${p.month}/${p.day}`;
}

// Arabic counts: 1 → دقيقة, 2 → دقيقتين, 3-10 → 3 دقائق, 11+ → 15 دقيقة.
function arCount(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}

export function relative(value?: string | Date | null, now: number = Date.now()): string {
  if (!value) return '—';
  const then = (typeof value === 'string' ? new Date(value) : value).getTime();
  if (!Number.isFinite(then)) return '—';
  const diff = Math.max(0, now - then);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'الآن';
  if (mins < 60) return `قبل ${arCount(mins, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `قبل ${arCount(hours, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `قبل ${arCount(days, 'يوم', 'يومين', 'أيام', 'يوم')}`;
  const months = Math.floor(days / 30);
  if (months < 12) return `قبل ${arCount(months, 'شهر', 'شهرين', 'شهور', 'شهر')}`;
  return `قبل ${arCount(Math.floor(months / 12), 'سنة', 'سنتين', 'سنين', 'سنة')}`;
}

export function minutesLeft(from: string | Date | null | undefined, minutes: number): number {
  if (!from) return minutes;
  const start = (typeof from === 'string' ? new Date(from) : from).getTime();
  if (!Number.isFinite(start)) return minutes;
  const used = Math.floor((Date.now() - start) / 60000);
  return Math.max(0, minutes - used);
}

export function isOverdue(iso?: string | null): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && t < Date.now();
}
