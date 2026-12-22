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
  if (msg.length < 8) return null;
  // الرسالة العربية الطويلة الصح أنفع من رسالة عامة قصيرة: بنقتطع بدل ما نرفض.
  const MAX = 400;
  const trimmed = msg.length > MAX ? `${msg.slice(0, MAX).trimEnd()}…` : msg;
  if (/^[[{]/.test(msg)) return null; // جسم خام مش رسالة
  if (!/[\u0600-\u06FF]/.test(msg)) return null; // لازم عربي
  return trimmed;
}
