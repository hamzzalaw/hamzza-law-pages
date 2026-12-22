// رسالة الخادم لو هي رسالة مقروءة للمستخدم.
//
// الشاشة كانت بتستبدل رسالة الخادم برسالة الحالة العامة: ٤٠٠ بقى «بيانات الطلب
// غير مكتملة…» حتى لو الخادم قال «الميعاد مالوش تاريخ انتهاء معتمد — اعتمد
// التاريخ الأول». الرسالة العامة بتوجه المحامي للحقول والمشكلة مش فيها.
//
// الفلتر هنا بيحمي الشرط التاني: مفيش JSON خام ولا إنجليزي تقني يوصل للشاشة.
export function serverMessage(body: unknown): string | null {
  const b = body as any;
  const raw = (typeof b?.message === 'string' && b.message) || (typeof b?.error?.message === 'string' && b.error.message) || '';
  const msg = String(raw).trim();
  if (msg.length < 8 || msg.length > 400) return null;
  if (/^[[{]/.test(msg)) return null; // جسم خام مش رسالة
  if (!/[\u0600-\u06FF]/.test(msg)) return null; // لازم عربي
  return msg;
}
