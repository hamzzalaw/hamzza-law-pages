# تغطية حقول الـAPI — حقول بيرجّعها الخادم ومفيش كود بيقراها

اتولدت: 2026-12-22 · `node scripts/report-field-coverage.mjs`

**تقرير مش بوابة.** الحقل اللي الواجهة مش بتقراه مش عيب دايمًا: ممكن (أ) حقل بيستخدمه مسار تاني، (ب) حقل مش مهم للمحامي، (ج) **حقل مهم ومتسيّب** — والتالت هو العيب. الترتيب بالخطر: فلوس ← مواعيد ← بيانات موكل ← حالة قضية ← عام.

**حدود الأداة:** مبنية على الفيكستشرز في `scripts/error-states/fixtures`، فحقل مش موجود في فيكستشر مش هيظهر. يعني بتقيس الحقول اللي إحنا عارفينها، مش كل حقل بيرجّعه الخادم فعليًا. و«مفيش قراءة» = الاسم مش موجود في أي ملف مصدر — حقل بيتقرا باسم متغيّر مختلف مش هيتلقط.

**الإجمالي: 21 حقل من 8 مسار.**

**تغطية الأداة نفسها: 21 فيكستشر مفيش ليهم نداء حرفي في الكود** (مسارات بتبني عنوانها بمتغيّر، زي `/cases/${id}`). دول مش داخلين التحليل خالص — يعني التقرير ده بيغطي جزء من الـAPI مش كله، والقايمة تحت عشان تتعرف الفجوة.

<details><summary>الفيكستشرز اللي الأداة مش شايفاها</summary>

- `agenda`
- `auth__security__devices`
- `cases__case-syn-1`
- `cases__case-syn-1__archive`
- `cases__case-syn-1__archive-hard`
- `cases__case-syn-1__experts`
- `cases__case-syn-1__legal`
- `deadlines__case-syn-1`
- `documents__case-syn-1`
- `holidays`
- `holidays__proposed`
- `judgments__j-syn-1__notifications`
- `judgments__j-syn-2__notifications`
- `judgments__j-syn-3__notifications`
- `reports__cases`
- `reports__financial`
- `reports__hearing-roll`
- `reports__lawyers`
- `sessions__s-syn-1__draft`
- `users__u1__case-access`
- `users__u1__permissions`

</details>

## مواعيد — 1

| المسار (فيكستشر)       | الحقل           |
| ---------------------- | --------------- |
| `reference__bootstrap` | `deadlineRules` |

## حالة قضية — 5

| المسار (فيكستشر)     | الحقل                                     |
| -------------------- | ----------------------------------------- |
| `appeals`            | `items[].appealDeadline.linkedToJudgment` |
| `documents`          | `items[].scanStatus`                      |
| `documents`          | `items[].ocrStatus`                       |
| `experts__offices`   | `items[].archived`                        |
| `powers-of-attorney` | `states`                                  |

## عام — 8

| المسار (فيكستشر)       | الحقل                                   |
| ---------------------- | --------------------------------------- |
| `appeals`              | `items[].appealDeadline.onCaseId`       |
| `appeals`              | `items[].appealDeadline.fromParentCase` |
| `reference__bootstrap` | `courts[].circuits`                     |
| `reference__bootstrap` | `categories[].sortOrder`                |
| `reference__bootstrap` | `categories[].subcategories`            |
| `reference__bootstrap` | `documentCategories`                    |
| `reference__bootstrap` | `expertOffices`                         |
| `tasks`                | `items[].assigneeId`                    |

## مظروف عام — 7

| المسار (فيكستشر)           | الحقل            |
| -------------------------- | ---------------- |
| `appeals`                  | `requestedLimit` |
| `auth__security__sessions` | `items`          |
| `clients`                  | `hasMore`        |
| `powers-of-attorney`       | `requestedLimit` |
| `powers-of-attorney`       | `hasMore`        |
| `powers-of-attorney`       | `nextCursor`     |
| `powers-of-attorney`       | `nextPage`       |
