// كل الليبلز من مصدر واحد: src/i18n/ar.ts (status.* / enum.*).
// مفيش قاموس تاني هنا؛ الشاشات بتستورد نفس الأسماء زي ما هي.
import { ar } from '../src/i18n/ar.ts';

export const STATUS_LABEL: Record<string, string> = ar.status.case as Record<string, string>;

export const STATUS_STYLE: Record<string, string> = {
  NEW: 'bg-sky-50 text-sky-700',
  IN_PROGRESS: 'bg-emerald-50 text-emerald-700',
  ADJOURNED: 'bg-amber-50 text-amber-700',
  AT_EXPERTS: 'bg-indigo-50 text-indigo-700',
  RESERVED_FOR_JUDGMENT: 'bg-purple-50 text-purple-700',
  SUSPENDED: 'bg-slate-100 text-slate-600',
  STRUCK_OFF: 'bg-rose-50 text-rose-700',
  JUDGMENT_ISSUED: 'bg-teal-50 text-teal-700',
  APPEAL: 'bg-orange-50 text-orange-700',
  CASSATION: 'bg-fuchsia-50 text-fuchsia-700',
  EXECUTION: 'bg-cyan-50 text-cyan-700',
  COMPLETED: 'bg-slate-100 text-slate-700',
  ARCHIVED: 'bg-slate-200 text-slate-700',
};

export const DECISION_LABEL: Record<string, string> = ar.enum.decision as Record<string, string>;

export const ACTION_LABEL: Record<string, string> = ar.enum.auditAction as Record<string, string>;

// أرقام غربية في كل حاجة، والتاريخ YYYY/MM/DD، والوقت HH:mm بنظام ٢٤ ساعة.
// (docs/copy-guide.md §2.3) — الأرقام العربية-الهندية ممنوعة في الواجهة.
const LATIN = 'ar-EG-u-nu-latn';
const parts = (fmt: Intl.DateTimeFormat, value: Date): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(value)) out[p.type] = p.value;
  return out;
};
const dateParts = new Intl.DateTimeFormat(LATIN, { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
const timeParts = new Intl.DateTimeFormat(LATIN, { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false });
const fullFmt = new Intl.DateTimeFormat(LATIN, {
  timeZone: 'Africa/Cairo',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function d(value?: string | Date | null): string {
  if (!value) return '—';
  const p = parts(dateParts, new Date(value));
  return `${p.year}/${p.month}/${p.day}`;
}

const LONG_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
/** التاريخ مكتوب بالشهور: 2026-12-01 → «١ ديسمبر ٢٠٢٦».
 *  حقل التاريخ الأصلي بيرسم بصيغة المتصفح (mm/dd/yyyy)، والسطر ده بيشيل الغموض. */
export function dLong(value?: string | Date | null): string {
  if (!value) return '—';
  const when = new Date(value);
  if (Number.isNaN(when.getTime())) return '—';
  const arDigits = (s: string) => s.replace(/[0-9]/g, (c) => LONG_DIGITS[Number(c)]);
  const month = (ar.months as string[])[when.getMonth()] ?? '';
  return `${arDigits(String(when.getDate()))} ${month} ${arDigits(String(when.getFullYear()))}`;
}

export function t(value?: string | Date | null): string {
  if (!value) return '';
  const p = parts(timeParts, new Date(value));
  return `${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
}

export function dt(value?: string | Date | null): string {
  if (!value) return '—';
  return `${d(value)} — ${t(value)}`;
}

export function fullDate(value?: string | Date | null): string {
  if (!value) return '—';
  return fullFmt.format(new Date(value));
}

export function todayKey(): string {
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())) {
    p[part.type] = part.value;
  }
  return `${p.year}-${p.month}-${p.day}`;
}

export function monthKey(date = new Date()): string {
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit' }).formatToParts(
    date,
  )) {
    p[part.type] = part.value;
  }
  return `${p.year}-${p.month}`;
}

export const PROCEDURE_LABEL: Record<string, string> = ar.enum.procedure as Record<string, string>;

// المبالغ أرقام لاتينية بفاصل آلاف — نفس قاعدة العدّادات. التواريخ لوحدها عربية.
const moneyFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

export function money(value?: string | number | null): string {
  const n = typeof value === 'string' ? Number(value) : (value ?? 0);
  return moneyFmt.format(Number.isFinite(n as number) ? (n as number) : 0);
}

/** الحقل المالي اللي الخادم مش بيرجّعه أصلًا (السكرتير): مش صفر — الحقل غايب. */
export const NO_ACCESS = 'مش من حقك تشوف';
export function moneyOr(value?: string | number | null): string {
  return value == null || value === '' ? NO_ACCESS : money(value);
}

export const TASK_STATUS: Record<string, string> = ar.status.task as Record<string, string>;
export const TASK_PRIORITY: Record<string, string> = ar.enum.priority as Record<string, string>;
export const PAY_METHOD: Record<string, string> = ar.enum.paymentMethod as Record<string, string>;
export const KIND_LABEL: Record<string, string> = ar.enum.feeKind as Record<string, string>;
// صفة الخصم في القضية: الخادم بيرجّع CLIENT/OPPONENT، والشاشة بتكتبها عربي.
export const PARTY_ROLE: Record<string, string> = ar.enum.partyRole as Record<string, string>;
