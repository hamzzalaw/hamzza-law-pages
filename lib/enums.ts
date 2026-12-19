// قاموس واحد لكل قيمة بيطلعها الخادم، وقاعدة واحدة للعرض.
//
// القاعدة: الكود الإنجليزي مش بيتعرض لمحامي. لو القيمة مش في القاموس، الشاشة
// بتقول «غير معروف» — بتقولها بصراحة بدل ما تسرّب `MISSED` وسط شاشة عربية.
// وكل قاموس هنا لازم يغطي القيم اللي الخادم بيرجّعها فعلًا؛ اللي ناقص بيتحط
// في التقرير للمنفّذ مش بيتساب للصدفة.

import { ar } from '../src/i18n/ar.ts';

export const UNKNOWN = 'غير معروف';

/** يقرأ القاموس ويرجّع كلمة عربية، أو «غير معروف» لو القيمة مش معروفة. */
export function label(map: Record<string, string>, value: string | null | undefined): string {
  if (!value) return '—';
  return map[value] ?? UNKNOWN;
}

export const CASE_STATUS: Record<string, string> = {
  ...(ar.status.case as Record<string, string>),
  // قيم بيرجّعها الخادم ولسه مش في حزمة النصوص (متسجلة في التقرير كنقص).
  JUDGED: 'محكومة',
  APPEALED: 'مستأنفة',
  CLOSED: 'مقفولة',
};

export const SESSION_STATUS: Record<string, string> = {
  ...(ar.status.session as Record<string, string>),
  // الخادم بيستخدم ADJOURNED لنفس معنى POSTPONED في الحزمة.
  ADJOURNED: ar.status.session.POSTPONED,
};

export const EVENT_STATUS: Record<string, string> = {
  SCHEDULED: 'مجدول',
  COMPLETED: 'تم',
  CANCELLED: 'ملغى',
  MISSED: 'لم يُعقد',
  ADJOURNED: 'مؤجل',
};

/** نوع القرار اللي بيتسجل على الجلسة، ومعاه «لم تُعقد» لأن الخادم بيستخدمه كقرار تصحيح. */
export const DECISION_TYPE: Record<string, string> = {
  ...(ar.enum.decision as Record<string, string>),
  MISSED: 'لم تُعقد',
};

export const REVIEW_STATUS: Record<string, string> = {
  DRAFT: 'مسودة',
  PENDING: 'محتاج مراجعة',
  CALCULATED: 'محسوب — محتاج مراجعة',
  UNDER_REVIEW: 'تحت المراجعة',
  REVIEWED: 'اتراجع',
  APPROVED: 'معتمد',
  RULE_APPROVED: 'القاعدة معتمدة',
  REJECTED: 'مرفوض',
  ACTION_TAKEN: 'اتنفذ',
  EXPIRED: 'فات',
  ESTIMATED: 'تقديري',
};

export const PRIORITY: Record<string, string> = ar.enum.priority as Record<string, string>;

export const TASK_STATUS: Record<string, string> = ar.status.task as Record<string, string>;

/** قناة الإرسال: اللي بتتبعت بيها الرسالة من المكتب. */
export const CHANNEL: Record<string, string> = {
  EMAIL: 'بريد إلكتروني',
  WHATSAPP: 'واتساب',
  SMS: 'رسالة قصيرة',
  IN_APP: 'داخل النظام',
  PUSH: 'تنبيه موبايل',
  PHONE: 'تليفون',
};

/** حالة الإرسال للخارج. */
export const OUTBOUND_STATUS: Record<string, string> = {
  PENDING: 'بانتظار الإرسال',
  QUEUED: 'في الطابور',
  SENDING: 'جارٍ الإرسال',
  SENT: 'اتبعتت',
  DELIVERED: 'اتسلّمت',
  FAILED: 'فشلت',
  RETRYING: 'إعادة محاولة',
  CANCELLED: 'ملغاة',
};

export const RELATION_KIND: Record<string, string> = {
  APPEAL: 'استئناف',
  CASSATION: 'نقض',
  RETRIAL: 'التماس إعادة نظر',
  EXECUTION: 'تنفيذ',
};
