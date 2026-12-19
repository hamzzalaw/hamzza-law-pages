# دليل التعديل — Edit Guide

الدليل ده لكل واحد عايز يغيّر حاجة في النظام من غير ما يعرف Next.js كويس.
كل قسم فيه: الملف اللي تفتحه، اللي تغيّره، وإزاي تتأكد إنه ظبط.

> القاعدة الأساسية: **مفيش لون ولا نص مثبت جوّه الشاشة**. لو لقيت قيمة ثابتة في شاشة،
> نقلها لملف إعدادات في `lib/` أفضل من تعديلها في مكانين.

---

## ١) أين يعيش كل شيء

| اللي عايز تغيّره                             | الملف                                 | اسم الحقل                                                 |
| ------------------------------------------- | ------------------------------------- | --------------------------------------------------------- |
| اسم المنتج في الشريط وعنوان التاب           | `lib/site.ts`                         | `name`, `title`                                           |
| الجملة اللي تحت اللوجو                      | `lib/site.ts`                         | `tagline`                                                 |
| الاسم الاحتياطي للمكتب                      | `lib/site.ts`                         | `firmFallback`                                            |
| إيميل الدعم                                 | `lib/site.ts`                         | `supportEmail`                                            |
| ألوان الهوية                                | `lib/theme.ts` + `app/globals.css`    | `COLORS`, `--navy`, `--gold` …                            |
| تدرّج الأزرار الذهبية                        | `lib/theme.ts`                        | `GOLD_GRADIENT`                                           |
| قائمة الشاشات                               | `lib/nav.ts`                          | `NAV_ITEMS`                                               |
| مسمّيات الأدوار                              | `lib/roles.ts`                        | `ROLE_LABEL`, `CASE_ROLE_LABEL`                           |
| حالات القضية والمهمة بالعربي                | `lib/format.ts`                       | `STATUS_LABEL`, `TASK_STATUS` …                           |
| اللوجو والأيقونات                           | `public/`                             | `mark.png`, `icon-192.png`, `icon-512.png`, `favicon.ico` |
| شاشة في `src/` (المالية، الإدارة، القنوات…) | `src/features/<المجال>/<XScreen>.tsx` | الشاشة نفسها: الحالة والواجهة                             |
| العدّة المشتركة لشاشات `src/`                | `src/features/ui/`                    | `kit.tsx`, `format.ts`, `use-resource.ts`                 |
| أي نص عربي في شاشات `src/`                  | `src/i18n/ar.ts`                      | `ar.screens.<الشاشة>.<النص>`                              |
| عنوان الـAPI                                | `public/config.json`                  | `apiUrl`                                                  |
| أنماط الأزرار والجداول والكروت              | `app/globals.css`                     | `.btn-*`, `table.data`, `.card`                           |

---

## ٢) تغيير الألوان

### اللون الدهبي (أهم تعديل بيطلبه الناس)

الدهبي = `#C8A24A`. عايز دهبي أفتح؟ `#D4B05F`. أغمق؟ `#B08A34`.

1. `lib/theme.ts` → غيّر `gold` (وكذلك `gold2` لو مستخدم في الخلفيات الداكنة).
2. `app/globals.css` → غيّر `--gold` في `:root`، وغيّر `--gold-ink` (ده اللون اللي النص بيتكتب بيه،
   لازم يكون أغمق شوية عشان يبان على الورق الفاتح).
3. `lib/theme.ts` → `GOLD_GRADIENT.from` و`.to` لو عايز التدرّج يتغيّر معاه.

### لون الشريط الجانبي (الكحلي)

1. `lib/theme.ts` → `navy` (و`navy2`).
2. `app/globals.css` → `--navy` في `:root`، وكذلك في `html[data-theme='dark']` لو عايز الوضع الداكن يتغيّر.

### الثيم الداكن

كل ألوان الوضع الداكن تحت `html[data-theme='dark']` في `app/globals.css`.
غيّر `--bg`, `--paper`, `--ink` هناك، والباقي بيتبعهم.

**بعد أي تعديل ألوان:** احفظ، افتح المتصفح، وبدّل بين الفاتح والداكن (زرار الثيم تحت في الشريط الجانبي)
عشان تتأكد إن النص لسه مقروء في الحالتين.

---

## ٣) تغيير النصوص

### نصوص بتظهر في أكتر من مكان

غيّرها في `lib/site.ts` — بتتغيّر في كل الشاشات مرة واحدة.

### نص في شاشة واحدة

افتح ملف الشاشة (`app/(app)/…/page.tsx`)، دوّر على النص (`Ctrl+F`)، واكتب الجديد.
لو النص طويل ومتكرّر في نفس الشاشة، حطّه في ثابت فوق المكوّن:

```tsx
const EMPTY_HINT = 'لسه مفيش قضايا مسجّلة. اضغط «قضية جديدة» للبداية.';
```

### نصوص الحالات (جديدة، مؤجلة، محجوزة للحكم…)

`lib/format.ts` → `STATUS_LABEL`. لو الحالة ليها لون، عدّل `STATUS_STYLE` كمان.

---

## ٤) اللوجو والأيقونات

1. حضّر اللوجو بمقاس **512×512 بكسل** على خلفية شفافة (PNG).
2. استبدل `public/mark.png` (بيظهر في الشريط الجانبي وشاشة الدخول).
3. استبدل `public/icon-192.png` و`public/icon-512.png` (أيقونة التطبيق على الموبايل).
4. استبدل `public/apple-touch-icon.png` (180×180) لأجهزة آيفون.
5. لو عندك لوجو SVG، حطّه مكان `public/icon.svg`.

> نفس أسماء الملفات بالظبط: الكود بيشاور عليها بالاسم، وتغيير الاسم بيكسّرها.

---

## ٥) إضافة شاشة جديدة

فيه نمطين، واختار على حسب حجم الشاشة:

**أ) شاشة كبيرة — الشاشة في `src/` والمسار في `app/` (نمط المالية والإدارة):**

1. اعمل `src/features/expenses/ExpensesScreen.tsx` وحط فيه الشاشة.
2. اعمل `app/(app)/expenses/page.tsx` كغلاف رقيق:

   ```tsx
   'use client';

   import { ExpensesScreen } from '@/features/expenses/ExpensesScreen';

   export default function ExpensesPage() {
     return <ExpensesScreen />;
   }
   ```

**ب) شاشة صغيرة — صفحة واحدة في `app/` على طول:**

```tsx
'use client';

import { apiSafe } from '@/lib/api';

export default function ExpensesPage() {
  return <h1 className="h-title">المصروفات</h1>;
}
```

2. ضيف سطر في `lib/nav.ts`:

   ```ts
   { href: '/expenses', label: 'المصروفات', icon: '₪' },
   ```

3. لو الشاشة بتقرأ بيانات، اقراها بـ`apiSafe` (بيرجّع `null` بدل ما يرمي استثناء) واعرض
   `Spinner` وانت بتحمّل، و`Empty` لو مفيش بيانات.
4. `npm run lint && npm run build` — لازم يعدّوا.

---

## ٦) تعديل نموذج (فورم)

كل النماذج مبنية بنفس الشكل: `useState` للقيم، `api()` للإرسال، `errorText()` لعرض الخطأ،
وزرار بيتقفل وانت بتبعت (`disabled={busy}`).

لو بتضيف حقل جديد:

1. ضيفه في `useState`.
2. ضيف `<label className="label">` و`<input className="input" />` بنفس ترتيب باقي الحقول.
3. ضيفه في جسم الطلب اللي بيتبعت للـAPI.
4. لو الحقل إجباري، ضيف `required` واتأكد إن الـAPI بترفض القيمة الفاضية.

---

## ٧) تعديل عمود في جدول

الجداول كلها بنفس الشكل:

```tsx
<div className="table-wrap">
  <table className="data">
    <thead>
      <tr>
        <th>القضية</th>
        <th>الموكل</th>
      </tr>
    </thead>
    <tbody>
      {rows.map((row) => (
        <tr key={row.id}>
          <td>{row.number}</td>
          <td>{row.client}</td>
        </tr>
      ))}
    </tbody>
  </table>
</div>
```

ضيف `<th>` و`<td>` في نفس المكان في الاتنين. الشاشة عربية (RTL)، فالأعمدة بتبدأ من اليمين.

---

## ٨) تشغيل التنسيق والفحص

```bash
npm run format       # ينسّق كل الملفات (Prettier)
npm run lint         # يفحص الأخطاء (ESLint)
npm run typecheck    # يتأكد من أنواع TypeScript
npm run test         # يشغّل اختبارات الوحدة
npm run build        # يبني — أضمن فحص إن كل حاجة سليمة
```

> **ملاحظة مؤقتة:** مجلدات `app/**/*.tsx` و`components/**/*.tsx` مستثناة من التنسيق التلقائي
> (شوف `.prettierignore`) لأن فرع إعادة التصميم بيعيد كتابتها. بعد دمج التصميم، امسح السطرين
> من `.prettierignore` وشغّل `npm run format` مرة واحدة.

---

## ٩) قبل ما تعمل commit

- [ ] `npm run lint` نضيف
- [ ] `npm run test` أخضر
- [ ] `npm run build` بينجح
- [ ] جرّبت الشاشة في المتصفح، في الوضعين الفاتح والداكن
- [ ] مفيش بيانات حقيقية ولا أسرار في التعديل (`npm run check:secrets`)
