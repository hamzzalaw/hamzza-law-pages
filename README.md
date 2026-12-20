# HAMZZA LAW

**واجهة نظام إدارة مكتب المحاماة: كل قضية في مكانها، وكل موعد تحت السيطرة.**
تطبيق ويب عربي بالكامل (من اليمين للشمال) بيدير القضايا والجلسات والموكلين والمستندات والمهام والمالية،
ويشتغل من غير سيرفر خاص: الصفحات ثابتة، والبيانات بتيجي من API خارجي.

> **English version:** [scroll down ↓](#hamzza-law-english) — the same guide in English.

---

## لقطات الشاشة

> مكان اللقطات محفوظ هنا. حطّ الصور في `docs/screenshots/` بنفس الأسماء، وهتظهر في الـREADME على GitHub تلقائياً.

| الشاشة        | الصورة                                | إيه اللي بتوريه                                 |
| ------------- | ------------------------------------- | ----------------------------------------------- |
| تسجيل الدخول  | `docs/screenshots/01-login.png`       | شاشة الدخول بالهوية الذهبية                     |
| الرئيسية      | `docs/screenshots/02-home.png`        | مواعيد اليوم، والجلسات الجاية، والأرقام السريعة |
| القضايا       | `docs/screenshots/03-cases.png`       | جدول القضايا والفلاتر                           |
| تفاصيل القضية | `docs/screenshots/04-case-detail.png` | الأطراف، والجلسات، والمستندات، والقرارات        |
| الوضع الليلي  | `docs/screenshots/05-dark.png`        | نفس الشاشة بالثيم الداكن                        |

طريقة تصوير لقطة: افتح الموقع، اضغط `PrtSc` (ويندوز) أو `Cmd+Shift+4` (ماك)، واحفظ الصورة بالاسم اللي فوق.

## الستاك

| الطبقة  | التقنية                                     | ليه                                                |
| ------- | ------------------------------------------- | -------------------------------------------------- |
| الإطار  | **Next.js 15** بوضع `output: 'export'`      | صفحات ثابتة تُنشر على أي استضافة، بدون سيرفر Node   |
| الواجهة | **React 19** + **TypeScript**               | مكوّنات واضحة، وأخطاء تظهر وقت البناء مش عند العميل |
| التنسيق | **Tailwind CSS 3** + متغيّرات CSS            | ألوان الهوية في مكان واحد، وثيم داكن بدون تكرار    |
| الخطوط  | **Cairo** و**Amiri** مستضافة داخلياً         | بتشتغل من غير إنترنت خارجي ومن غير طلبات لجوجل     |
| PDF     | **pdf-lib**                                 | توقيع المستندات وختم الملحق داخل المتصفح           |
| Excel   | **xlsx**                                    | تصدير التقارير                                     |
| الجودة  | **ESLint 9** + **Prettier 3** + `node:test` | فحص وتنسيق واختبارات بأمر واحد                     |
| النشر   | **GitHub Pages** + **GitHub Actions**       | نشر مجاني مع فحص تلقائي قبل كل نشر                 |

## خريطة المجلدات

```
.
├── app/                        ← المسارات فقط (Next.js App Router)
│   ├── layout.tsx              ← الإطار العام: اللغة، الاتجاه، الخطوط، الثيم
│   ├── globals.css             ← التوكنز (ألوان/ظلال) وأنماط المكوّنات
│   ├── login/                  ← تسجيل الدخول
│   ├── change-password/        ← تغيير كلمة المرور الإجبارية
│   └── (app)/                  ← كل المسارات بعد الدخول (فيها الشريط الجانبي)
│       ├── page.tsx            ← الرئيسية
│       ├── cases/ clients/ calendar/ documents/ tasks/
│       ├── finance/ reports/ notifications/ import/
│       ├── appeals/ deadlines/ sessions/ judgments/ experts/ bookmarks/ account/
│       ├── admin/              ← المستخدمون، الأدوار، الصلاحيات، الفروع، القنوات،
│       │                          النسخ الاحتياطي، سجل التدقيق، الإجازات، الأجهزة
│       └── two-factor/         ← إعداد التحقق بخطوتين
├── src/                        ← الشاشات الحقيقية (المنطق والواجهة)
│   ├── features/               ← شاشة لكل مجال، وكل واحدة ليها مجلد components/ لو محتاجة
│   │   ├── users/ roles/ access/ audit/ backup/ branches/ channels/
│   │   ├── finance/ holidays/ import/ notifications/
│   │   └── ui/                 ← العدّة المشتركة: kit.tsx، format.ts، use-resource.ts،
│   │                              date-field.tsx، admin-nav.tsx، ui.module.css
│   └── i18n/                   ← ar.ts + ar.json: كل نص عربي يراه المستخدم
├── components/                 ← مكوّنات مشتركة على مستوى التطبيق (النماذج، الجداول، auth)
├── lib/
│   ├── api.ts                  ← كل نداءات الـAPI في مكان واحد
│   ├── base.ts                 ← بناء مسارات الملفات مع مسار GitHub Pages
│   ├── format.ts               ← تنسيق التواريخ والمبالغ (أرقام عربية ar-EG)
│   ├── site.ts                 ← اسم المنتج ووصفه (عدّل من هنا)
│   ├── theme.ts                ← ألوان الهوية (عدّل من هنا)
│   ├── nav.ts                  ← قائمة الشاشات في الشريط الجانبي
│   ├── roles.ts                ← مسمّيات الأدوار بالعربية
│   ├── device.ts               ← بصمة الجهاز لشاشة الأجهزة
│   └── signatureAppendix.ts    ← ملحق التوقيع في PDF
├── public/                     ← اللوجو، الأيقونات، الخطوط، config.json
├── scripts/                    ← postbuild، serve، slots، backup، release، clean، check-secrets
├── tests/                      ← اختبارات وحدة (node:test)
├── sample-data/                ← بيانات وهمية للعرض فقط
├── docs/                       ← الأدلة التفصيلية (شوف الجدول تحت)
├── .github/                    ← الفحص التلقائي، النشر، النسخ الاحتياطي، القوالب
├── README.md · CHANGELOG.md · CONTRIBUTING.md · SECURITY.md · LICENSE
└── setup.sh · setup.bat · .env.example
```

### فين الشاشة؟ `app/` ولا `src/`؟

- **`app/`** فيه **المسار** بس: صفحة رقيقة شغلها إنها تنده الشاشة.
  ```tsx
  // app/(app)/finance/page.tsx
  'use client';
  import { FinanceScreen } from '@/features/finance/FinanceScreen';
  export default function FinancePage() {
    return <FinanceScreen />;
  }
  ```
- **`src/features/`** فيه الشاشة نفسها: الحالة، النداءات، والواجهة.
- **`src/features/ui/`** العدّة المشتركة لكل شاشات `src/` (المكوّنات، التنسيق، `use-resource`).
- **`src/i18n/ar.ts`** كل نص عربي. القاعدة: مفيش جملة عربية مكتوبة جوّه شاشة في `src/`.

عايز تعدّل شاشة؟ عدّل `src/features/<المجال>/<XScreen>.tsx`. عايز تضيف مسار جديد؟ اعمل صفحة في `app/` تنده شاشة في `src/`.
المسار `@/features/*` مضبوط في `tsconfig.json`، فممكن تستورد بأي مكان.

> **تنسيقين للأرقام عن قصد:** `lib/format.ts` بيطلع أرقام عربية (١٢٣) للشاشات القديمة في `app/`،
> و`src/features/ui/format.ts` بيطلع أرقام لاتينية (123) وتواريخ `YYYY/MM/DD` لشاشات المالية والإدارة،
> لأن المحامي بيقرا الرقم في التليفون بالأرقام اللاتينية. مش تكرار — القرار مكتوب في أول الملف.

**الأدلة التفصيلية في `docs/`:**

| الملف                             | إيه اللي فيه                                                    |
| --------------------------------- | --------------------------------------------------------------- |
| `docs/edit-guide.md`              | إزاي تعدّل أي حاجة: ألوان، نصوص، لوجو، شاشة جديدة — خطوة بخطوة   |
| `docs/deploy-guide.md`            | النشر على GitHub Pages أو أي استضافة تانية                      |
| `docs/design-system.md`           | نظام التصميم: التوكنز، الأزرار، الجداول، الوضع الداكن           |
| `docs/architecture.md`            | المعمارية: إزاي الصفحات الثابتة بتتكلم مع الـAPI، والأمان       |
| `docs/git-guide.md`               | Git بالعربي المبسّط: فرع، حفظ، رفع، دمج، حماية `main`            |
| `docs/security-checklist.md`      | كل خطر لازم يتقفل قبل التشغيل الحقيقي، بدرجة خطورة وخطوات إصلاح |
| `docs/api.md`                     | مرجع الـAPI: المصادقة، الاصطلاحات، وجرد المسارات                |
| `docs/api-contracts/`             | عقود متحقَّق منها بند بند من ردود حقيقية                          |
| `docs/migrations.md`              | الترحيلات: فين عايشة، وقواعد التوافق مع الواجهة                 |
| `docs/dependencies.md`            | كل مكتبة وسببها ومخاطرها وسياسة التحديث                         |
| `docs/security-hardening-spec.md` | مواصفة تنفيذية للأمان (CSP، التوكن، الخمول)                     |
| `docs/qa-checklist.md`            | قائمة QA مقاسة على الموقع الحي                                  |
| `PROJECT_STATUS.md`               | حالة المشروع وخطة الاستكمال                                     |

## المتطلبات

- **Node.js 20.11 أو أحدث** (المُوصى به 22). نزّله من [nodejs.org](https://nodejs.org) — اختار نسخة LTS.
- **npm** (بييجي مع Node، مفيش حاجة تتعمل).
- **Git** لو هتشتغل بنظام الفروع والنسخ.
- محرّر أكواد زي [VS Code](https://code.visualstudio.com) (مش شرط، بس بيسهّل).

للتأكد إنهم متثبتين:

```bash
node -v    # المفروض يطلع v20.x أو أعلى
npm -v     # المفروض يطلع 10.x أو أعلى
git --version
```

## التشغيل المحلي

من جوّه مجلد المشروع، الأوامر دي بالترتيب:

```bash
npm install
npm run dev
```

بعدها افتح المتصفح على:

**http://localhost:3010**

> `npm run dev` بيسيب الملفات مراقبة: أي تعديل تحفظه بيظهر في المتصفح فوراً من غير ما تعيد التشغيل.

**على ويندوز:** فيه طريقة أسرع، دوس مرتين على `setup.bat`.
**على ماك/لينكس:** شغّل `./setup.sh` مرة واحدة، وهو بيثبّت ويشغّل.

## البناء للإنتاج

البناء بيطلع نسخة ثابتة (مجلد `out/`) تتحط على أي استضافة.

```bash
# 1) بناء الموقع
npm run build

# 2) تجربة النسخة المبنية محلياً (زي ما هتشتغل على GitHub Pages بالظبط)
npm run preview
# افتح http://127.0.0.1:8099/
```

ولو الموقع بينشر على مسار مش الجذر (زي GitHub Pages: `/hamzza-law-pages`)، لازم تقول للبناء المسار:

```bash
# ماك / لينكس
NEXT_PUBLIC_BASE_PATH=/hamzza-law-pages npm run build

# ويندوز (PowerShell)
$env:NEXT_PUBLIC_BASE_PATH="/hamzza-law-pages"; npm run build

# ويندوز (CMD)
set NEXT_PUBLIC_BASE_PATH=/hamzza-law-pages && npm run build
```

المخرجات كلها في `out/`. ارفع محتواه كما هو.

## إزاي تعدّل

كل حاجة تقدر تعدّلها من غير ما تلمس كود الشاشات:

| عايز تغيّر         | الملف                                                  | الشكل                                      |
| ----------------- | ------------------------------------------------------ | ------------------------------------------ |
| اسم المنتج والوصف | `lib/site.ts`                                          | `name`, `title`, `tagline`, `firmFallback` |
| ألوان الهوية      | `lib/theme.ts` (وبعدها نفس القيم في `app/globals.css`) | `COLORS.navy`, `COLORS.gold` …             |
| قائمة الشاشات     | `lib/nav.ts`                                           | `NAV_ITEMS`                                |
| مسمّيات الأدوار    | `lib/roles.ts`                                         | `ROLE_LABEL`, `CASE_ROLE_LABEL`            |
| اللوجو            | `public/mark.png` + `public/icon-*.png`                | استبدل الملفات بنفس الأسماء                |
| عنوان الـAPI      | `public/config.json`                                   | `{ "apiUrl": "..." }`                      |

### ١) غيّر اللون الدهبي

الدهبي الحالي `#C8A24A`. غيّره لأحمر نبيتي مثلاً `#8C2F39`:

1. افتح `lib/theme.ts` وغيّر `gold`.
2. افتح `app/globals.css` وغيّر `--gold` (ونفس القيمة في `--gold-ink` لو عايز النص يبان).
3. غيّر تدرّج الأزرار في `lib/theme.ts` → `GOLD_GRADIENT` (البداية والنهاية).
4. احفظ، وشوف النتيجة على `http://localhost:3010`.

> **ليه مكانين؟** `lib/theme.ts` هو المصدر اللي الكود والتوليويند بيقروا منه، و`globals.css` هو النسخة اللي المتصفح بيستخدمها فعلاً (وفيها الثيم الداكن). لازم الاتنين يتغيّروا مع بعض.

### ٢) غيّر اسم المكتب

1. افتح `lib/site.ts`.
2. غيّر `name: 'HAMZZA LAW'` لاسم المكتب الجديد، وغيّر `title` و`tagline` زي ما تحب.
3. لو عايز اسم المكتب يظهر تحت اللوجو بدل الاسم اللي جاي من الـAPI، عدّل `firmFallback`.

الاسم في الشريط الجانبي وشاشة الدخول وعنوان التاب كله بيتغيّر بأمر واحد.

### ٣) ضيف عنصر في القائمة

1. افتح `lib/nav.ts`.
2. ضيف سطر في `NAV_ITEMS`:

   ```ts
   { href: '/expenses', label: 'المصروفات', icon: '₪' },
   ```

3. اعمل الشاشة نفسها في `app/(app)/expenses/page.tsx` (انسخ شاشة قريبة منها وعدّل).
4. عايزها تظهر للمدير بس؟ ضيف `adminOnly: true`.

### ٤) غيّر نص في شاشة معيّنة

1. افتح ملف الشاشة، مثلاً `app/(app)/cases/page.tsx`.
2. دوّر على النص العربي اللي عايز تغيّره (`Ctrl+F`) واكتب الجديد مكانه.
3. لو النص بيتكرّر في أكتر من شاشة، شيله وحطّه في `lib/site.ts` أو `lib/format.ts` عشان تعدّله من مكان واحد.

### ٥) غيّر شكل زر أو جدول لكل الموقع

كل الأنماط المشتركة في `app/globals.css`: `.btn-primary`, `.btn-gold`, `.card`, `.input`, `table.data`.
عدّل القاعدة مرة واحدة، وهتتغيّر في كل الشاشات.

```css
.btn-primary {
  background: var(--navy);
  border-radius: 999px; /* كان 8px — بقى دائري */
}
```

### ٦) إزاي تلاقي أي شاشة بسرعة

| الشاشة      | المسار في الموقع   | الملف                                                                   |
| ----------- | ------------------ | ----------------------------------------------------------------------- |
| الدخول      | `/login`           | `app/login/page.tsx`                                                    |
| الرئيسية    | `/`                | `app/(app)/page.tsx`                                                    |
| القضايا     | `/cases`           | `app/(app)/cases/page.tsx`                                              |
| تفاصيل قضية | `/cases/view?id=…` | `app/(app)/cases/view/page.tsx`                                         |
| موكلون      | `/clients`         | `app/(app)/clients/page.tsx`                                            |
| الأجندة     | `/calendar`        | `app/(app)/calendar/page.tsx`                                           |
| المستندات   | `/documents`       | `app/(app)/documents/page.tsx`                                          |
| المالية     | `/finance`         | `app/(app)/finance/page.tsx` → `src/features/finance/FinanceScreen.tsx` |
| التقارير    | `/reports`         | `app/(app)/reports/page.tsx`                                            |
| الإدارة     | `/admin/users`     | `app/(app)/admin/users/page.tsx` → `src/features/users/UsersScreen.tsx` |

## إزاي تنسخ المشروع

### أ) نسخة على جهازك (clone)

```bash
git clone https://github.com/hamzzalaw/hamzza-law-pages.git
cd hamzza-law-pages
npm install
npm run dev
```

### ب) نسخة في حسابك على GitHub (fork)

1. افتح صفحة الريبو على GitHub.
2. اضغط **Fork** فوق على اليمين، واختار حسابك.
3. عندك دلوقتي نسخة كاملة تحت اسمك، تعدّل فيها من غير ما تلمس الأصل.
4. لو عايز تجيب تحديثات الأصل بعدين:

   ```bash
   git remote add upstream https://github.com/hamzzalaw/hamzza-law-pages.git
   git fetch upstream
   git merge upstream/main
   ```

### ج) نسخة لمكتب تاني (نسخة مستقلة)

1. اعمل clone (فوق)، وبعدين امسح تاريخ Git وابدأ تاريخ جديد:

   ```bash
   rm -rf .git
   git init
   git add .
   git commit -m "feat: initial version for <اسم المكتب>"
   ```

2. غيّر الهوية: `lib/site.ts` (الاسم)، `lib/theme.ts` + `app/globals.css` (الألوان)،
   `public/mark.png` و`public/icon-*.png` (اللوجو).
3. غيّر `public/config.json` لعنوان API المكتب الجديد.
4. غيّر اسم الريبو في `package.json` (`name`) وفي ملفات `.github/workflows/` لو النشر على مسار مختلف.
5. اعمل ريبو جديد على GitHub، وارفع:

   ```bash
   git remote add origin https://github.com/<حسابك>/<اسم-الريبو>.git
   git push -u origin main
   ```

### د) نسخة آمنة (باك-أب)

نسخة zip بتاريخ، من غير `node_modules` ومن غير أي أسرار:

```bash
npm run backup
# الناتج: backups/hamzza-law-YYYY-MM-DD-HHmm.zip
```

للرجوع للنسخة: فك الضغط في مجلد جديد، وبعدين `npm install`.

ونسخة كاملة بالتاريخ كله (أفضل طريقة للاحتفاظ بالمشروع):

```bash
git bundle create hamzza-law-$(date +%F).bundle --all
# الاسترجاع:
git clone hamzza-law-2026-12-19.bundle hamzza-law
```

## النشر خطوة بخطوة

### الطريقة الأولى: GitHub Pages تلقائي (الطريقة المستخدمة)

1. **ارفع الكود على فرع `main`:**

   ```bash
   git push origin main
   ```

2. **شغّل Pages مرة واحدة:** افتح الريبو → **Settings** → **Pages** → في **Source** اختار **GitHub Actions**.
3. **خلّي الفحص يعدّي:** كل push على `main` بيشغّل `.github/workflows/ci.yml` (فحص + اختبار + بناء).
4. **النشر بيحصل لوحده:** بعد نجاح الفحص، `.github/workflows/deploy-pages.yml` بيبني النسخة ويرفعها.
5. **افتح الموقع:** `https://<الحساب>.github.io/<اسم-الريبو>/`
6. **تأكد إن المسار مظبوط:** لازم `NEXT_PUBLIC_BASE_PATH=/<اسم-الريبو>` (متظبّط بالفعل في الـworkflow).

### الطريقة الثانية: أي استضافة ثابتة (Netlify، Cloudflare Pages، Vercel، سيرفر عادي)

```bash
npm run build          # المخرجات في out/
```

ارفع محتوى `out/` كما هو. مفيش سيرفر ولا قاعدة بيانات على الاستضافة.

### الطريقة الثالثة: نشر يدوي على فرع `gh-pages`

```bash
npm run build
npx gh-pages -d out    # أو انسخ محتوى out/ على فرع gh-pages يدوياً
```

## التحديث والرجوع لإصدار قديم

### تحديث الموقع بتغيير جديد

```bash
git switch main
git pull
npm install          # لو في مكتبات جديدة
npm run build        # اتأكد إنه بيبني
git push origin main # النشر بيحصل لوحده بعد الفحص
```

### إصدار جديد برقم

```bash
npm run release -- patch     # 1.0.0 → 1.0.1 (إصلاح)
npm run release -- minor     # 1.0.0 → 1.1.0 (ميزة)
npm run release -- major     # 1.0.0 → 2.0.0 (تغيير كبير)

# بعد المراجعة، للنشر:
npm run release -- patch --push
gh release create v1.0.1 --generate-notes
```

### الرجوع لإصدار قديم

**لو المشكلة في الكود ولسه محتاج تحقق:**

```bash
git log --oneline            # شوف أرقام الكوميتات
git revert <رقم-الكوميت>     # بيعمل كوميت جديد بيلغي القديم (آمن)
git push origin main
```

**لو عايز ترجّع الموقع لإصدار كامل مسجّل:**

```bash
git switch main
git checkout v1.0.0 -- .     # رجّع ملفات الإصدار ده
npm install
npm run build
git commit -am "revert: back to v1.0.0"
git push origin main
```

> **متعملش force-push أبداً** على `main`. الـrevert بيسجّل التاريخ، والـforce-push بيمسحه.

## حل 5 مشاكل متوقعة

**١) `npm install` بيفشل برسالة `EACCES` أو `permission denied`**
الصلاحيات على مجلد المشروع. الحل: متشغّلش بـ`sudo`. امسح `node_modules` وحاول تاني:

```bash
rm -rf node_modules package-lock.json
npm install
```

لو لسه: غيّر مالك المجلد لحسابك (`sudo chown -R $USER .` على ماك/لينكس).

**٢) الصفحة فاضية أو الأيقونات والخطوط مش ظاهرة بعد النشر**
مسار الموقع مش مظبوط. على GitHub Pages لازم:

```bash
NEXT_PUBLIC_BASE_PATH=/hamzza-law-pages npm run build
```

وتأكد إن `Settings → Pages → Source` = **GitHub Actions**، وإن الفحص عدّى من غير أخطاء.

**٣) `npm run build` بيفشل بـ`Type error`**
في تعديل لكسر نوع في TypeScript. شغّل `npm run typecheck` وشوف الملف والسطر. غالباً ناقص حقل في `type` أو قيمة `null` مش متعالجة.

**٤) الشاشة بتفتح وبعدين ترجّعك لصفحة الدخول على طول**
الجلسة انتهت أو التوكن مش مقبول. امسح بيانات الموقع من المتصفح (F12 → Application → Clear storage)، واتأكد إن `public/config.json` فيه عنوان الـAPI الصح، وإن الـAPI شغال.

**٥) `npm run dev` بيقول `Port 3010 is already in use`**
فيه نسخة قديمة شغالة. اقفلها أو غيّر البورت:

```bash
# ماك/لينكس: شوف مين واخد البورت
lsof -i :3010
# أو شغّل على بورت تاني
npx next dev -p 3011
```

## متغيرات البيئة

ملف `.env.example` فيه الشرح كامل. الأهم: **الملف الحقيقي اسمه `.env.local`** وهو مش بيتحفظ في Git أبداً.

| المتغير                 | معناه بالبلدي                                                                             | مثال                          | سري؟ |
| ----------------------- | ----------------------------------------------------------------------------------------- | ----------------------------- | ---- |
| `NEXT_PUBLIC_API_URL`   | عنوان الـAPI اللي الصفحات بتبعتله. لو فاضي، الموقع بيقرأ العنوان من `public/config.json`. | `https://api.example.com/api` | لا   |
| `NEXT_PUBLIC_BASE_PATH` | المسار اللي الموقع بينشر عليه. فاضي = على الجذر.                                          | `/hamzza-law-pages`           | لا   |
| `PORT`                  | بورت سيرفر المعاينة المحلي.                                                               | `8099`                        | لا   |

> **قاعدة واحدة تحمي المشروع:** أي متغير بيبدأ بـ`NEXT_PUBLIC_` بيتحط في كود الصفحة، وأي زائر يقدر يشوفه.
> متحطش فيه كلمة مرور ولا توكن ولا مفتاح. المفاتيح الحقيقية مكانها سيرفر الـAPI مش هنا.

## قاعدة بيانات العرض

`sample-data/` بيانات وهمية للعرض، ومفيش أي حاجة في الكود بتقراها وقت التشغيل.
**قاعدة الأرقام:** أي رقم موبايل في بيانات العرض لازم يكون فيه **٦ أصفار متتالية على الأقل**
(مثال: `01000000066`). فحص الأسرار (`npm run check:secrets`) بيعتبر أي رقم فيه `000000` رقم وهمي
وبيتخطاه، وأي رقم شكله حقيقي بيوقف الـCI. الرقم الحقيقي مستحيل يكون فيه ٦ أصفار ورا بعض.

## المساهمة والترخيص

- قبل أي تعديل اقرأ `CONTRIBUTING.md` (قصير).
- سجل التغييرات في `CHANGELOG.md`.
- الترخيص: **MIT** — المشروع مسموح استخدامه وتعديله وتوزيعه، بشرط الحفاظ على إشعار الحقوق.
  الحقوق: © 2026 محمد حمزة مهدي — HAMZZA LAW. التفاصيل في `LICENSE`.

---

# HAMZZA LAW (English)

**A law-firm management UI: every case in its place, every hearing under control.**
A fully Arabic, right-to-left web app for cases, hearings, clients, documents, tasks and finance.
It runs without a server of its own: the pages are static files and the data comes from an external API.

## Screenshots

Screenshots are expected in `docs/screenshots/` (`01-login.png`, `02-home.png`, `03-cases.png`,
`04-case-detail.png`, `05-dark.png`). Drop the files in with those names and they show up here.

## Stack

Next.js 15 (static export) · React 19 · TypeScript · Tailwind CSS 3 · self-hosted Cairo/Amiri fonts ·
pdf-lib for document signing · xlsx for report export · ESLint 9 + Prettier 3 + `node:test` ·
GitHub Pages + GitHub Actions for delivery.

## Requirements

- Node.js 20.11+ (22 recommended) and npm
- Git (for the branch workflow and backups)
- Any code editor

## Run locally

```bash
npm install
npm run dev
```

Open **http://localhost:3010**. On Windows you can double-click `setup.bat` instead;
on macOS/Linux run `./setup.sh` once.

## Production build

```bash
npm run build      # static output in out/
npm run preview    # serve out/ at http://127.0.0.1:8099/
```

For a site served from a sub-path (GitHub Pages project sites):

```bash
NEXT_PUBLIC_BASE_PATH=/hamzza-law-pages npm run build
```

## Where to change things

| What                            | File                                                                               |
| ------------------------------- | ---------------------------------------------------------------------------------- |
| Product name, tagline, metadata | `lib/site.ts`                                                                      |
| Brand colours                   | `lib/theme.ts` + the CSS variables in `app/globals.css`                            |
| Sidebar menu                    | `lib/nav.ts`                                                                       |
| Arabic role labels              | `lib/roles.ts`                                                                     |
| Logo and icons                  | `public/mark.png`, `public/icon-*.png`                                             |
| API address at runtime          | `public/config.json`                                                               |
| Shared button/table/card styles | `app/globals.css`                                                                  |
| Screen logic and UI             | `src/features/<domain>/<XScreen>.tsx` (the file in `app/` is only a route wrapper) |
| Arabic copy                     | `src/i18n/ar.ts`                                                                   |

Five worked examples (change the gold colour, rename the firm, add a menu item, change a screen's
text, restyle a shared button) are in the Arabic section above and in `docs/edit-guide.md`.

## Copy the project

- **Clone:** `git clone <repo-url> && cd <repo> && npm install`
- **Fork:** GitHub → _Fork_, then `git remote add upstream <original>` to pull updates later.
- **Another firm:** `rm -rf .git && git init`, change `lib/site.ts`, `lib/theme.ts`, the logo files and
  `public/config.json`, then push to a new repository.
- **Safe copy:** `npm run backup` writes a dated zip (no `node_modules`, no secrets);
  `git bundle create hamzza-law-$(date +%F).bundle --all` keeps the full history.

## Deploy

1. Push to `main`.
2. Repository **Settings → Pages → Source: GitHub Actions** (once).
3. CI (`.github/workflows/ci.yml`) runs lint, tests and build on every push and pull request.
4. On success, `.github/workflows/deploy-pages.yml` publishes the static export.
5. The site is at `https://<account>.github.io/<repo>/`.

Any static host works too: upload the contents of `out/`.

## Update and roll back

```bash
git switch main && git pull && npm install && npm run build
npm run release -- patch --push      # version bump, changelog, commit, tag
git revert <commit>                  # undo one change, keeping history
```

Never force-push `main`. `git revert` records the undo; force-push erases history.

## Five common problems

1. **`npm install` fails with EACCES** — never run it with `sudo`; delete `node_modules` and
   `package-lock.json`, then reinstall.
2. **Blank page or missing fonts after deploy** — the base path is wrong; rebuild with
   `NEXT_PUBLIC_BASE_PATH=/<repo>` and confirm Pages uses GitHub Actions.
3. **Build fails with a Type error** — run `npm run typecheck` to get the file and line.
4. **You are bounced back to the login screen** — the session expired; clear site data and check
   `public/config.json` points at a working API.
5. **`Port 3010 is already in use`** — another dev server is running; stop it or use `npx next dev -p 3011`.

## Environment variables

Copy `.env.example` to `.env.local` (never committed). Only `NEXT_PUBLIC_API_URL`,
`NEXT_PUBLIC_BASE_PATH` and `PORT` exist today, and none of them is secret.
Anything prefixed `NEXT_PUBLIC_` is compiled into the page and visible to every visitor, so never put a
password, token or key in one.

## Contributing and license

Read `CONTRIBUTING.md` first; record changes in `CHANGELOG.md`.
Licensed under **MIT** — free to use, modify and distribute, provided the copyright notice is kept.
© 2026 محمد حمزة مهدي — HAMZZA LAW. See `LICENSE`.
