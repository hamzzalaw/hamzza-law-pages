# حالة المشروع — PROJECT_STATUS

> **الغرض:** لو الوقت خلص أو حد تاني كمّل الشغل، يقرا الملف ده ويعرف فين إحنا بالظبط من غير ما يسأل.
> **يتحدّث بعد كل جولة.**
>
> آخر تحديث: **٢٠٢٦-١٢-٢١** · الفرع: `main` = `da17657`

## قاعدة إلزامية: النشر من `scripts/publish.sh` بس

**ممنوع** النشر بإيد (بناء بـ`npm run build` + دفع `gh-pages` يدوي). حصلت حادثة ٢١ ديسمبر:
بناء من غير `NEXT_PUBLIC_BASE_PATH` + نسخة `gh-pages` من غير `.nojekyll` ⇒ الموقع فضل شغال
HTML وكل الـJS/CSS بيرجع **404** لعدة دقايق. `publish.sh` بيعمل الاتنين صح، وبيشغّل البوابة
كلها قبل الدفع (silent-catch · classes · tokens · plurals · xlsx · orphans · tsc · prettier ·
البناء · postbuild · error-states · check-assets · test).
**الدليل المطلوب بعد أي نشر**: من الباندل المنشور نفسه — شانك صفحة بيرجع 200 وفيه النص الجديد،
والـHTML بيشاور على `/hamzza-law-pages/_next/...`.

## الحالة في سطر

الواجهة **منشورة وشغالة** على `https://hamzzalaw.github.io/hamzza-law-pages/`، والبناء والفحص شغالين.
**فيه خطر مفتوح على الإنتاج:** الوصول المفتوح مفعّل بدور `ADMIN` ومهلة خمول ٣٠ يوم — إعداد على
الـWorker، مش كود واجهة.

> ### ⏰ تاريخان لازم يفضلوا في الدماغ
>
> **توكنات الدفع بتنتهي ١٩ يناير ٢٠٢٧.** الاتنين: `instinct-push-hamzza-law` (ريبو `hamzza-law`)
> و`instinct-push-hamzza-law-pages` (ريبو `hamzza-law-pages`)، الاتنين بـContents + Workflows.
> يومها **كل دفع هيقف في نفس اليوم من غير سبب واضح**، وهيدوّر على مشكلة في الكود وهي مش موجودة.
> **الإجراء:** جدول تذكير قبل التاريخ بشهر (١٩ ديسمبر ٢٠٢٦)، وإصدار توكنين جديدين قبل ١٩ يناير.

## الحالة بالمنطقة

| المنطقة                | الحالة | الملاحظات                                                                                                                                                                                          |
| ---------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| التوثيق (README)       | ✅     | عربي أولاً ثم إنجليزي: تثبيت، تشغيل، بناء، تعديل، نسخ، نشر، تحديث/رجوع، مشاكل، متغيرات                                                                                                              |
| المعمارية              | ✅     | `docs/architecture.md` — static export + Worker، وتقسيم `app/` (مسارات) و`src/features/` (شاشات)                                                                                                   |
| مرجع الـAPI            | ✅     | `docs/api.md` + عقدين متحقَّقين في `docs/api-contracts/`. الباقي متحقَّق من الكود بس                                                                                                                   |
| الترحيلات              | ⚠️     | `docs/migrations.md` بيوصّف العقد. **ملفات الـSQL في ريبو الـWorker ومش هنا** — محتاجة صاحبها                                                                                                       |
| المكتبات               | ✅     | `docs/dependencies.md` — كل مكتبة وسببها ومخاطرها وسياسة التحديث                                                                                                                                   |
| `.env.example`         | ✅     | ٣ متغيرات عامة، صفر أسرار، وتحذير إن `NEXT_PUBLIC_*` بيظهر لكل زائر                                                                                                                                |
| `.gitignore`           | ✅     | `node_modules`, `.next`, `out`, `.env*`, `backups/`, ملفات المحررين                                                                                                                                |
| سكربتات `package.json` | ✅     | `dev build preview lint format format:check typecheck test clean backup release check:secrets check:tokens`                                                                                        |
| GitHub Actions         | ✅     | `ci.yml` (تثبيت + أسرار + توكنز + lint + format + types + test + build + فحص الـexport + **audit**)، و`backup.yml` يدوي. **مفيش نشر إنتاج تلقائي** — `deploy-pages.yml` على `workflow_dispatch` بس |
| ملفات ميتة             | ✅     | مراجعة بلا حذف؛ القايمة في التقرير. اللي اتحذف كان مُثبت إنه مش مستخدم                                                                                                                              |
| الأمان                 | ⚠️     | `docs/security-checklist.md` + `docs/security-hardening-spec.md`. **البند الحرّج لسه مفتوح على البرودكشن**                                                                                          |
| QA على الحي            | ✅     | `docs/qa-checklist.md` — مقاس على `/design` وعلى شاشات حقيقية (داشبورد، مالية، مستخدمين)                                                                                                           |

## اللي جاي بالترتيب

1. **🔴 إغلاق الوصول المفتوح على الـWorker** (`openAccess.enabled = false`) — دقيقة، مش كود.
2. **🟠 مؤقت خمول في الواجهة + `idleMinutes` = ٣٠** — المواصفة في `docs/security-hardening-spec.md`.
3. **🟠 كوكي `HttpOnly` بدل `localStorage`** + CORS صريح — تنسيق واجهة/Worker.
4. **🟡 ترقية Next 16** (بتحل تحذير `postcss`) — جلسة لوحدها.
5. **🟡 `migrations/` في ريبو الـWorker** — محتاجة صاحبها.
6. **🟡 توسيع `docs/api-contracts/`** لمسارات تانية غير التوكيلات ومكاتب الخبراء.

## إزاي تستكمل الشغل

```bash
git clone https://github.com/hamzzalaw/hamzza-law-pages.git && cd hamzza-law-pages
npm ci
npm run lint && npm run format:check && npm run typecheck && npm run test && npm run check:secrets
npm run build
npm run preview      # http://127.0.0.1:8099/
```

**قبل أي تعديل:** `CONTRIBUTING.md` + `docs/git-guide.md`.
**قبل أي نشر:** `docs/deploy-guide.md` + القائمة الأمنية.

### قرار مقصود: خطوة `audit` في الـCI بتفشل على `critical` بس

`ci.yml` بيشغّل `npm audit --omit=dev`، و**بيفشل على `critical` فقط**. السبب: `postcss` جوه `next`
عليه تحذيران (`moderate` + `high`) ومفيش إصلاح غير ترقية Next 16، والـCI الأحمر على حاجة متفق عليها
بيمنع كل الشغل.

**الحالة النهاردة:** `moderate: 1, high: 1, critical: 0` → الـCI بيعدّي.

**متى تتمرق:** **قبل أول بيانات موكلين حقيقية** — مش «بعدين». ترقية Next 16 جلسة لوحدها
(`npm i next@latest` + build + test)، وبعدها الخطوة تترجع تفشل على `high` كمان.
**لو التاريخ ده فات والتحذير لسه موجود، ده انحراف لازم يتسجّل هنا.**

## قرارات متّخذة

| القرار                         | السبب                                                          |
| ------------------------------ | -------------------------------------------------------------- |
| static export على GitHub Pages | استضافة مجانية، مفيش سيرفر يتأمّن، سطح هجوم أصغر                |
| الريبو **Public**              | قرار صلاح — وبناءً عليه: صفر أسرار وصفر بيانات موكلين في الريبو |
| الترخيص **MIT**                | قرار صلاح، © ٢٠٢٦ محمد حمزة مهدي — HAMZZA LAW                  |
| `xlsx` من `cdn.sheetjs.com`    | نسخة npm فيها ثغرتان بلا إصلاح                                 |
| النشر من `gh-pages` يدوياً      | النشر التلقائي على الإنتاج ممنوع في البرنامج الحالي            |
| تنسيقين للأرقام                | قرار واجهة: المحامي بيقرا الأرقام في التليفون باللاتيني        |
