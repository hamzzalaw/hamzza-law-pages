// اسم الحقل الإلزامي — عشان رسالة «مطلوب» تسمّي الحقل بدل فقاعة المتصفح.
//
// المتصفح بيقول «يرجى تعبئة هذا الحقل» من غير اسم، والحقل ممكن يكون تحت الشاشة،
// فالمستخدم بيدوس حفظ ويشوف مفيش حاجة (جولة قبول ٢٢ ديسمبر). الفانكشن دي بتقرا
// اسم الحقل من أقرب <label> أو من placeholder، والرسالة اللي بتتعرض بتسمّيه.
export function invalidFieldName(el: HTMLElement | null): string {
  if (!el) return 'حقل مطلوب';
  const label = el.closest('label');
  // أول span جوه الـlabel هو عنوان الحقل في كل الفورمات عندنا.
  const fromLabel = label?.querySelector('span')?.textContent ?? label?.textContent ?? '';
  const cleaned = fromLabel.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  if (cleaned) return cleaned;
  const placeholder = el.getAttribute('placeholder')?.trim();
  if (placeholder) return placeholder;
  return el.getAttribute('aria-label')?.trim() || 'حقل مطلوب';
}

// معالج جاهز: بنمنع فقاعة المتصفح (مش بتسمّي الحقل ومش بتفضل في الـDOM)
// وبنسجّل رسالة بتسمّي الحقل، واللي بيعرضها بيبقى role="alert".
export function onInvalidName(setError: (message: string) => void) {
  return (event: React.FormEvent) => {
    const el = event.target as HTMLElement | null;
    if (el && 'setCustomValidity' in el) {
      // إعادة الضبط أولاً عشان الحقل مايفضلش محبوس بعد ما المستخدم يصلّحه.
      (el as HTMLInputElement).setCustomValidity?.('');
    }
    event.preventDefault();
    setError(`مطلوب: ${invalidFieldName(el)}`);
  };
}
