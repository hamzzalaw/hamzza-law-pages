// طرق الإعلان اللي الخادم بيقبلها في `POST /deadlines/:id/renewal`.
// التسجيل بيرجّع `methodLabelAr` للتسجيل الجديد، لكن قايمة `renewals` في
// `GET /deadlines/:id` بترجّع `method` (المفتاح) بس — فالسجل بيستخدم الخريطة دي.
export const RENEWAL_METHODS = [
  { value: 'BAILIFF', label: 'إعلان على يد محضر' },
  { value: 'PUBLICATION', label: 'إعلان بالنشر' },
  { value: 'ELECTRONIC', label: 'إعلان إلكتروني' },
  { value: 'OTHER', label: 'طريقة تانية' },
] as const;

export function renewalMethodLabel(method: string | null | undefined): string {
  if (!method) return '—';
  return RENEWAL_METHODS.find((m) => m.value === method)?.label ?? '—';
}
