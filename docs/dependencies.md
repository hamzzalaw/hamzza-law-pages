# المكتبات — Dependencies

كل مكتبة هنا ليها سبب، ومخاطرها معروفة. الهدف: محدش يضيف مكتبة من غير ما يعرف إيه اللي بياخده.

## مكتبات التشغيل

| المكتبة               | النسخة | ليه موجودة                                      | المخاطر / ملاحظات                                                                                                                                                                                                                                                                                                                      |
| --------------------- | ------ | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `next`                | 15.x   | الإطار: مسارات + بناء ثابت (`output: 'export'`) | بيعتمد على `postcss` قديم جواه → تحذير `npm audit` واحد high + واحد moderate. الإصلاح = ترقية Next 16، **مؤجلة عن قصد** لأنها بتلمس `next.config` والأنماط، والتصميم لسه بيتحرك                                                                                                                                                        |
| `react` / `react-dom` | 19.x   | الواجهة                                         | —                                                                                                                                                                                                                                                                                                                                      |
| `exceljs`             | 4.4.x  | قراءة وكتابة ملفات Excel في شاشة الاستيراد      | **بديل `xlsx`** اللي اتشال: آخر نسخة منه على npm (0.18.5) فيها Prototype Pollution وReDoS، والنسخة السليمة كانت من CDN خارجي (`cdn.sheetjs.com`) وده كان بيخلّي التثبيت والـCI محتاجين وصول لموقع تالت. `exceljs` من npm عادي، و`npm run check:xlsx` بيكتب ملف ويقراه بالدالة الحقيقية ويتأكد إنه Excel صالح (اسم السكربت فضل زي ما هو) |
| `pdfjs-dist`          | 4.6.x  | عرض ملفات PDF في المتصفح (كانفس)                | **ممنوع يقفز لـv6** قبل migration: `isEvalSupported` اتشال من `DocumentInitParameters` (شوف قسم ترقيات الـmajor)                                                                                                                                                                                                                       |
| `pdf-lib`             | 1.17.x | توقيع المستندات وختم الملحق داخل المتصفح        | مفيش تحذيرات حالياً                                                                                                                                                                                                                                                                                                                     |

## مكتبات التطوير

| المكتبة                                                                         | ليه              | ملاحظة                                                   |
| ------------------------------------------------------------------------------- | ---------------- | -------------------------------------------------------- |
| `typescript`                                                                    | الأنواع          | `strict: true`، و`allowImportingTsExtensions` للاختبارات |
| `eslint` + `eslint-config-next` + `eslint-config-prettier` + `@eslint/eslintrc` | الفحص            | flat config في `eslint.config.mjs`                       |
| `prettier`                                                                      | التنسيق          | `.prettierrc.json` + `.prettierignore`                   |
| `tailwindcss` + `postcss` + `autoprefixer`                                      | الأنماط          | التوكنز في `lib/theme.ts`                                |
| `@types/*`                                                                      | أنواع Node/React | —                                                        |

## سياسة التحديث

- **Dependabot أسبوعي** لمكتبات التطوير (مجمّعة في PR واحد للـminor/patch)، وشهري للـActions.
- **ترقيات الـmajor يدوية** ومسجّلة في `.github/dependabot.yml` كـ`ignore`: `next` 16،
  `eslint-config-next` 16، `tailwindcss` 4، `typescript` 7، `pdfjs-dist` 6. كل واحدة جلسة لوحدها
  مع بناء واختبار كاملين. **الـ`ignore` على الـmajor بس** — الـminor/patch فاضل شغال.
- **قاعدة:** مفيش مكتبة جديدة من غير سبب مكتوب هنا + اختبار بيغطي استخدامها.

## ترقيات الـmajor — القياس (٢٢ ديسمبر ٢٠٢٦)

الـ٥ PRs اللي Dependabot فتحها على نسخ الـmajor اتقاست واحدة واحدة على الشجرة المحلية
(`npm i -D <pkg>@<ver> --no-save` ثم نفس أوامر البوابة)، مش بالتخمين. النتيجة:

| المكتبة              | من → إلى          | الحكم                  | الخطأ المقيس بالحرف                                                                                                                                                  |
| -------------------- | ----------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@types/node`        | 22.20.8 → 26.6.12 | **متوافق — اتدمج**     | مفيش: `tsc --noEmit` نظيف والبناء نجح                                                                                                                                |
| `eslint-config-next` | 15.5.31 → 16.5.3  | **بيكسر الـlint**      | `TypeError: Converting circular structure to JSON` جوه `@eslint/eslintrc/lib/shared/config-validator.js` — تعارض flat-config مع eslint 9 و`eslint.config.mjs` الحالي |
| `tailwindcss`        | 3.4.19 → 4.3.5    | **بيكسر البناء**       | `next build`: «It looks like you're trying to use `tailwindcss` directly as a PostCSS plugin… install `@tailwindcss/postcss` and update your PostCSS configuration»  |
| `typescript`         | 5.9.3 → 7.1.2     | **بيكسر الـtypecheck** | `app/layout.tsx(2,8): error TS2882: Cannot find module or type declarations for side-effect import of './globals.css'`                                               |
| `pdfjs-dist`         | 4.10.38 → 6.5.438 | **بيكسر البناء**       | `components/PdfCanvasViewer.tsx:70` — `isEvalSupported` مش موجود في `DocumentInitParameters`                                                                         |

**ليه دول migrations مش bumps:** كل واحد محتاج شغل في مكان مختلف:

- **Tailwind 4**: تركيب `@tailwindcss/postcss` + تحويل `postcss.config.mjs`، ومراجعة `@apply` والتوكنز.
- **eslint-config-next 16**: إعداد flat config مباشر بدل `FlatCompat` الحالي.
- **TypeScript 7**: محتاج declaration لـside-effect imports (`declare module '*.css'`) قبل أي ترقية.
- **pdfjs-dist 6**: شيل `isEvalSupported` + مراجعة إعدادات الـworker و`getDocument`.

لما واحدة منهم تتعمل فعلًا، **اشيل الـ`ignore` بتاعها في نفس الكوميت** اللي بيدخل الترقية.

## إزاي تشوف الحالة بنفسك

```bash
npm audit                 # كل التحذيرات
npm audit --omit=dev      # مكتبات التشغيل بس
npm outdated              # اللي ليه نسخة أحدث
npm ls exceljs            # منين جاية المكتبة فعلاً
```

## إضافة مكتبة — قائمة تحقق

- [ ] السبب مكتوب في الجدول فوق.
- [ ] مش بتكرّر حاجة موجودة.
- [ ] بتشتغل مع static export (مفيش `fs` ولا `net` ولا كود سيرفر).
- [ ] حجمها معقول (شوف أثرها على `npm run build` → حجم الحزمة).
- [ ] ليها نسخة مُصلَحة معروفة، ومفيش تحذير مفتوح من غير تفسير.
- [ ] الاستخدام مغطّى باختبار في `tests/`.
