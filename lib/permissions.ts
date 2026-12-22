// صلاحية واحدة، تعريف واحد.
//
// الخادم بيرجّع `permissions: ["*"]` للمدير الكامل، وبيرجّع قايمة صريحة
// (`user:manage` · `financial:approve` …) لغيره. خمس شاشات كانت بتسأل
// `permissions.includes('user:manage')` على طول، فالنجمة مابتتطابقش مع أي
// مفتاح — يعني المدير الكامل بيتقفل عليه هو نفسه الشاشة اللي هو مسؤول عنها.
// `can()` بتتعامل مع `*` كـ«كل حاجة»، وأي استعلام مستقبلي يعدّي من هنا.
export function can(permissions: readonly string[] | null | undefined, key: string): boolean {
  const list = permissions ?? [];
  return list.includes('*') || list.includes(key);
}
