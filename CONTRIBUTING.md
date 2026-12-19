# المساهمة في المشروع — Contributing

شكراً إنك بتحسّن المشروع. الورقة دي قصيرة ومقصودة: اقرأها مرة قبل أول تعديل.

Thanks for improving the project. This is short on purpose — read it once before your first change.

## قبل ما تبدأ

- **متعدّلش فرع `main` مباشرة.** كل تعديل في فرع، وبعدين Pull Request.
- **متكتبش فوق شغل حد تاني** من غير ما تشوف الفرق الأول (`git diff`).
- **ممنوع force-push** على أي فرع مشترك، وممنوع حذف فروع غيرك.
- **ممنوع أي بيانات حقيقية:** أسماء موكلين، أرقام قضايا، أرقام موبايلات، إيميلات، مستندات.
  أي بيانات للتجربة تتحط في `sample-data/` وبتبان وهمية من أول نظرة.

## الخطوات

1. **حدّث `main`:**

   ```bash
   git switch main
   git pull
   ```

2. **اعمل فرع للميزة** باسم واضح:

   ```bash
   git switch -c feat/case-archive-filter
   ```

   البادئات: `feat/` ميزة، `fix/` إصلاح، `docs/` توثيق، `chore/` صيانة، `refactor/` إعادة تنظيم.

3. **اشتغل واختبر محلياً:**

   ```bash
   npm run lint
   npm run test
   npm run build
   ```

   لازم التلاتة يعدّوا قبل ما تعمل commit.

4. **اكتب كوميتات صغيرة بمعنى واضح** بصيغة Conventional Commits:

   ```
   feat(cases): add a filter for archived cases
   fix(login): keep the error message after a failed sign-in
   docs(readme): explain how to change the firm name
   ```

   كوميت واحد لكل فكرة. الكوميت الكبير اللي فيه كل حاجة مش مقبول.

5. **ارفع الفرع وافتح Pull Request:**

   ```bash
   git push -u origin feat/case-archive-filter
   ```

   في الوصف اكتب: إيه اللي اتغيّر، وليه، وإزاي تراجعه، وصورة قبل/بعد لو التغيير بصري.

6. **بعد الموافقة** يتم الدمج (Squash أو Merge عادي حسب حجم الشغل)، والفرع يتحذف.

## قواعد الكود

- **مفيش ألوان أو نصوص مثبتة في الشاشة.** الألوان في `lib/theme.ts`، اسم المنتج ووصفه في `lib/site.ts`،
  مسمّيات الأدوار في `lib/roles.ts`، وقائمة الشاشات في `lib/nav.ts`.
- **ملفات قصيرة ومركّزة.** الملف اللي بيعدّي ٣٠٠ سطر محتاج يتقسّم أو يتشال منه اللي مالوش لازمة.
- **التعليقات بتشرح «ليه» مش «إيه».** الكود بيقول إيه اللي بيحصل؛ التعليق يقول السبب.
- **الشغل مع الـAPI:** كل النداءات من `lib/api.ts`. متكتبش `fetch` في شاشة.
- **ممنوع `any` جديد** إلا في حدود الـAPI غير المكتوبة (وهي مسموحة صراحةً في إعدادات ESLint).

## الالتزامات

- بترفع PR معناها إنك موافق إن شغلك يخرج تحت ترخيص المشروع (MIT — شوف `LICENSE`).
- لو لقيت مشكلة أمنية، **متبلّغهاش في Issue عام**. ابعت على `support@example.com` (يتغيّر لإيميل المكتب) وشوف `docs/security-checklist.md`.
