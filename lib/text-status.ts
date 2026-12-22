// حالة استخراج النص من المستند — تعريف واحد للشاشتين (الأرشيف وصفحة القضية).
//
// `textStatus` من الـAPI: done · unreadable · pending. والقاعدة اللي بنعرض بيها:
//   done        → بلا شارة (الحالة الطبيعية)
//   unreadable  → «مش قابل للبحث» (warning): الملف صورة ممسوحة، البحث جوّاه مش هيلاقيه
//   pending     → «بيتقرأ» (info): قيد المعالجة، مش فشل
//   قيمة تانية → «مش معروف» (neutral): «مش عارف» معلومة، «مش هينفع» ادعاء
//   فاضي/مش موجود → بلا شارة (مفيش ادعاء)
export type TextStatusBadge = { label: string; tone: 'warning' | 'info' | 'neutral'; hint: string };

export function textStatusBadge(value: string | null | undefined): TextStatusBadge | null {
  if (value == null || value === '') return null;
  switch (value) {
    case 'done':
      return null;
    case 'unreadable':
      return {
        label: 'مش قابل للبحث',
        tone: 'warning',
        hint: 'الملف صورة ممسوحة ومفيش نص مستخرج — البحث جوّاه مش هيلاقيه',
      };
    case 'pending':
      return { label: 'بيتقرأ', tone: 'info', hint: 'استخراج النص لسه ما خلصش' };
    default:
      return { label: 'مش معروف', tone: 'neutral', hint: `حالة استخراج النص غير معروفة (${value})` };
  }
}
