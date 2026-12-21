// بناء رابط دعوة البوابة: التوكن في الـfragment مش في الـquery.
//
// الـfragment مش بيتبعت للسيرفر ولا في `Referer`، فالتوكن ما بيتسرّبش لأي مورد
// بيتحمّل من الصفحة. الدالة نقيّة (بتاخد الأصل والـbase كوسائط اختيارية) عشان
// تتفحص من غير متصفح.
export function inviteLink(token: string, origin?: string, base?: string): string {
  const o = origin ?? (typeof window === 'undefined' ? '' : window.location.origin);
  const b = base ?? process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  return `${o}${b}/portal/#t=${encodeURIComponent(token)}`;
}
