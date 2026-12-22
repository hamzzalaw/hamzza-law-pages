# سجل التغييرات — Changelog

كل التغييرات المهمة في هذا المشروع تُسجَّل هنا. التنسيق مبني على [Keep a Changelog](https://keepachangelog.com/ar/1.1.0/)،
والترقيم يتبع [Semantic Versioning](https://semver.org/lang/ar/).

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versioning
follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.1.0] - 2026-12-22

### أُصلح — Fixed

- **`xlsx` اتشال واستُبدل بـ`exceljs`** — المكتبة القديمة فيها ثغرات معروفة (prototype pollution + ReDoS) والريبو بيستورد ملفات من المستخدم. `npm run check:xlsx` بيكتب ملف ويقراه بالدالة اللي الشاشة بتستخدمها ويقارن الأعمدة، وبيعيد قراءته بـ`openpyxl`، وبيختبر ملف تالف.
- **ESLint كان بيمسح بروفايل كروم جوه الريبو** (`scripts/visual/.profile` — ١٨٧ ميجا) فطلع ١٤٩ خطأ مش موجودة في الكود. البروفايل بقى في `/tmp`، والمجلد اتمسح ودخل `.gitignore`.
- `publish.sh` بيشغّل **نفس** `npm run lint` اللي الـCI بيشغّله — البوابة والـCI مابقوش مختلفين.
- **رسالة الخادم بتغلب رسالة الحالة العامة:** ٤٠٠ كانت بتحوّل «الميعاد مالوش تاريخ انتهاء معتمد…» إلى «بيانات الطلب غير مكتملة». بقى الترتيب: كود معروف → صلاحية → رسالة الخادم → رسالة الحالة → عامة، مع فلتر يمنع JSON الخام والإنجليزي التقني.
- **حقل التاريخ بيمنع الحفظ** وهو فيه تاريخ غلط (`setCustomValidity`)، والترتيب مكتوب جوه الحقل.
- **`textStatus`** معروض في الأرشيف وصفحة القضية: «مش قابل للبحث» على `unreadable` · «بيتقرأ» على `pending` · «مش معروف» لأي قيمة تانية. و`scanStatus`/`ocrStatus` الميّتين اتشالوا.
- **الترقيم المخفي:** `hasMore`/`truncated` بقوا معروضين في القضايا والموكلين والتوكيلات.
- **الأجندة:** حقول لكل نوع بند، والإيداع بيوم مش بساعة، و`REVIEW_STATUS` بالقيم الحقيقية.
- **الملخص المالي بيتحدّث فور نجاح الدفعة**، مش بعد ما المستخدم يقفل الشيت.
- **`/documents/sign` من غير جلسة** بيعرض «سجّل الدخول الأول» وزرار، مش صفحة بيضا.
- **سجل النشاط دخل منيو الإدارة.**

### أُضيف — Added

- `npm run report:fields` — تقرير حقول الـAPI اللي مفيش كود بيقراها، مرتّب بالخطر (`docs/field-coverage.md`).
- `npm run check:permissions` — يمنع أي مقارنة صلاحية على المصفوفة مباشرة بدل `can()`.
- أوضاع قياس في الهارنس: `--file-input` · `--date-probe` · `--path-probe` · `--dark-audit`.
- فيكستشرز للـ٩ مسارات اللي كانت بتمنع القياس، وصفحة القضية بقت متصوّرة ومتقاسة.

## [1.0.0] - 2026-12-19

### أُضيف — Added

- توثيق كامل: README عربي/إنجليزي، ودليل التعديل، والنشر، ونظام التصميم، والمعمارية، ودليل Git، وقائمة تحقق أمنية في `docs/`.
- إعدادات مركزية: `lib/site.ts` لاسم المنتج والوصف، و`lib/theme.ts` لألوان الهوية، و`lib/nav.ts` لقائمة الشاشات، و`lib/roles.ts` لمسمّيات الأدوار بالعربية.
- سكربتات: `setup.sh` و`setup.bat` للتثبيت والتشغيل، و`backup` لنسخة zip بتاريخ، و`release` لرفع الإصدار والتاج، و`check:secrets` لفحص الأسرار، و`clean`، و`typecheck`، و`format`، و`test`.
- اختبارات وحدة لصياغة التواريخ والمبالغ، ولـ`asset()` مع مسار GitHub Pages، ولاتساق قائمة الشاشات والألوان.
- GitHub Actions: فحص عند كل push وPR، ونشر تلقائي على Pages، ونسخة احتياطية يدوية كـartifact، وتحديثات Dependabot الأسبوعية.
- قوالب PR وIssue في `.github/`.
- `sample-data/` ببيانات وهمية واضحة للعرض والتجربة.

### تغيّر — Changed

- ESLint وPrettier مضافان للمشروع، ومربوطان بأوامر `npm run lint` و`npm run format`.
- `package.json` أصبح فيه كل الأوامر المطلوبة، والنسخة بدأت من `1.0.0`.
- `.gitignore` اتوسّع ليغطي ملفات الأسرار والنسخ الاحتياطية والمخرجات.

### أُصلح — Fixed

- ثلاثة أخطاء ESLint: متغيّرات ومكتبات غير مستخدمة في شاشة الأدوار والرئيسية ونموذج القرار.
- تحذير اعتماديات React في `components/auth.tsx` (الـrouter كان ناقص من قائمة الاعتماديات).
- إعادة حساب غير ضرورية في شاشة القضية (`sessions` كانت تُنشأ من جديد في كل رسم).
- `README` كان بيذكر `public/config.js` والملف الفعلي `public/config.json`.

### تغيّر — Changed

- **`xlsx` بقى 0.20.3 من موقع SheetJS بدل npm.** نسخة npm (0.18.5) فيها ثغرتان (Prototype Pollution
  وReDoS) ومفيش إصلاح عليها؛ `npm audit` مبقاش بيشكي منها.
- `tests/xlsx.test.ts` جديد: بيتأكد إن ملف Excel بيتكتب ويتقرأ بنفس مسار الاستيراد، وإن العربي بيعيش،
  وإن CSV مش بيتوجّه للقارئ الثنائي.

### أُضيف — Added

- `docs/security-hardening-spec.md`: مواصفة تنفيذية للـWorker وللواجهة (CSP، كوكي HttpOnly،
  عمر الجلسة، مؤقت خمول) بمعايير قبول قابلة للاختبار.

### الأمان — Security

- فحص أسرار على كل الملفات المتتبعة وتاريخ الكوميتات: لا مفاتيح ولا توكنات ولا كلمات مرور ولا أرقام موبايل حقيقية.
- `docs/security-checklist.md` فيه كل خطر لازم يتقفل قبل التشغيل الحقيقي، بدرجة خطورة وخطوات إصلاح.

[Unreleased]: https://github.com/hamzzalaw/hamzza-law-pages/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/hamzzalaw/hamzza-law-pages/releases/tag/v1.0.0
