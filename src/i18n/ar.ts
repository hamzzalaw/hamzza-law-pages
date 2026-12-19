// حزمة النصوص العربية لواجهة HAMZZA LAW.
// ملف واحد لكل نص يراه المستخدم: الليبلز، رسائل الخطأ والنجاح، أسماء الحالات،
// حالات الفراغ، التحقق، والتلميحات. لا تُكتب أي جملة عربية داخل الشاشات.
// القواعد والمفردات المعتمدة في docs/copy-guide.md.
//
// الاستخدام:
//   import { ar } from '@/i18n/ar';
//   ar.screens.cases.title
//   fill(ar.screens.cases.subtitle, { count: 12 })
//
// الأرقام غربية 0-9، والتواريخ بصيغة YYYY/MM/DD، والاتجاه من اليمين إلى اليسار.

import data from './ar.json' with { type: 'json' };

export type Copy = typeof data;
export type Params = Record<string, string | number>;

export const ar: Copy = data;

/** يستبدل {name} بقيمته. أي مفتاح غير موجود يُترك كما هو ليكشف النقص في المراجعة. */
export function fill(template: string, params: Params = {}): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : whole,
  );
}

/** المسار المنقّط لنص، مع رفض المفاتيح غير الموجودة وقت البناء. */
export type CopyPath = string;

export default ar;
