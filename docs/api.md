# مرجع الـAPI — API Reference

الواجهة تطبيق ثابت: مفيش سيرفر هنا. كل البيانات بتيجي من **Cloudflare Worker** على
`https://hamzza-law.info-hamzzalaw.workers.dev/api`.

> **مصدر الحقيقة هو الـWorker، مش الملف ده.** الملف ده بيوصّف **العقد اللي الواجهة بتتوقعه**
> (من ١٩٨ نداء في الكود) + اللي **اتقاس فعلاً** من ردود حقيقية. لو الاثنين اختلفوا، الصح هو اللي
> بيرجّعه الـWorker، والملف ده محتاج يتصلّح.

## المصادقة

| الطريقة        | المسار                        | ملاحظات                                                                                                            |
| -------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| كلمة مرور      | `POST /auth/login`            | يرجّع `token` + `user`                                                                                              |
| وصول مفتوح     | `POST /auth/open`             | بيدخل من غير بيانات. **مفعّل على البرودكشن دلوقتي بدور `ADMIN`** — خطر مفتوح، شوف `docs/security-hardening-spec.md` |
| التحقق بخطوتين | `/auth/2fa/*`                 | setup → verify → enable، ومعه `recovery-codes`                                                                     |
| WebAuthn       | `/auth/webauthn/*`            | register/options → register/verify، والمفاتيح تحت `/auth/webauthn/keys`                                            |
| استعادة        | `/auth/forgot`, `/auth/reset` |                                                                                                                    |

بعد الدخول، كل نداء بياخد `Authorization: Bearer <token>`، والتوكن بيتحفظ في `localStorage`
تحت `hl_token` (وده أحد البنود اللي المواصفة الأمنية بتغيّرها لكوكي `HttpOnly`).

**الرد على 401:** الواجهة بتمسح التوكن وبتطلق `hl:unauthorized`، والشاشة بترجّع المستخدم لـ`/login`.
**الرد على 403 + `code: 'PASSWORD_CHANGE_REQUIRED'`:** كل الشاشات بتتقفل إلا `/change-password`.

## الاصطلاحات

- **الجسم JSON**، والمصادقة في الهيدر. الردود `cache: 'no-store'` دايماً.
- **الترقيم:** `?limit=&page=` والرد `{ items, page, limit, total?, truncated? }`.
  `truncated` هي الإشارة الموثوقة لوجود صفحة بعد كده؛ `total` بيبقى مش دقيق بره المدى
  (اتقاس على `/experts/offices`).
- **الأخطاء:** `{ message }` أو `{ code, message }`. الواجهة بتعرض `message` زي ما هو النهاردة —
  ده بند في القائمة الأمنية (رسائل تقنية بتظهر للمستخدم) والمواصفة بتحلّه بأكواد ثابتة.
- **الحذف ناعم:** كذا مسار فيه `archive` / `restore` / `deleted` بدل حذف نهائي.
- **الملفات** (`/documents/:id/file`, `/preview`, `/versions/:id/file`) بترجع blob، والواجهة
  بتنزّلها بـ`apiBlob` (لأن الرابط العادي مش بياخد التوكن).

## عقود متحقَّق منها بند بند

الاتنين دول مكتوبين من **ردود حقيقية** على الإنتاج، مش من الكود:

- [`api-contracts/powers-of-attorney.md`](api-contracts/powers-of-attorney.md) — المعاملات المقبولة،
  الحالات، شكل الرد، وكل حالة خطأ.
- [`api-contracts/experts-offices.md`](api-contracts/experts-offices.md) — الترقيم، `truncated`،
  الحقول المقبولة في التسجيل، وسلوك المعاملات المجهولة.

**بقية المسارات في الجدول تحت متحقَّق منها من الكود بس** (الواجهة بتتوقعها)، مش من رد حقيقي.
ده حد معروف، ومكتوب عشان محدش يفتكر الجدول ده عقد نهائي.

## جرد المسارات

المسارات اللي بتتبني من متغيرات (`\`/cases/${id}\``) مش داخلة الجدول لأنها مش ثابتة، والعدد الكلي
في الكود ١٩٨ نداء.

### المصادقة والجلسة

| المسار                            | الطريقة |
| --------------------------------- | ------- |
| `/auth/2fa/disable`               | POST    |
| `/auth/2fa/enable`                | POST    |
| `/auth/2fa/recovery-codes`        | POST    |
| `/auth/2fa/setup`                 | POST    |
| `/auth/2fa/status`                | GET     |
| `/auth/2fa/verify`                | POST    |
| `/auth/change-password`           | POST    |
| `/auth/forgot`                    | POST    |
| `/auth/login`                     | GET     |
| `/auth/login/webauthn/verify`     | POST    |
| `/auth/logout`                    | POST    |
| `/auth/me`                        | GET     |
| `/auth/open`                      | POST    |
| `/auth/reset`                     | POST    |
| `/auth/security/logout-others`    | POST    |
| `/auth/security/sessions`         | GET     |
| `/auth/webauthn/keys`             | GET     |
| `/auth/webauthn/register/options` | POST    |
| `/auth/webauthn/register/verify`  | POST    |

### الرئيسية والبحث

| المسار       | الطريقة |
| ------------ | ------- |
| `/dashboard` | GET     |

### القضايا

| المسار   | الطريقة  |
| -------- | -------- |
| `/cases` | GET/POST |

### الموكلون

| المسار     | الطريقة  |
| ---------- | -------- |
| `/clients` | GET/POST |

### الجلسات والأجندة

| المسار      | الطريقة |
| ----------- | ------- |
| `/sessions` | POST    |

### المواعيد والإنذارات

| المسار             | الطريقة |
| ------------------ | ------- |
| `/deadlines`       | POST    |
| `/deadlines/rules` | GET     |

### المستندات

| المسار       | الطريقة  |
| ------------ | -------- |
| `/documents` | GET/POST |

### الأحكام والاستئنافات

| المسار       | الطريقة |
| ------------ | ------- |
| `/judgments` | POST    |

### التوكيلات

| المسار                | الطريقة |
| --------------------- | ------- |
| `/powers-of-attorney` | GET     |

### مكاتب الخبراء

| المسار             | الطريقة |
| ------------------ | ------- |
| `/experts/offices` | GET     |

### المالية والإجازات

| المسار              | الطريقة  |
| ------------------- | -------- |
| `/fees`             | GET/POST |
| `/finance/summary`  | GET      |
| `/holidays/confirm` | POST     |

### التقارير

| المسار             | الطريقة |
| ------------------ | ------- |
| `/reports/summary` | GET     |

### المهام، التنبيهات، الدفع، التوقيع، الاستيراد

| المسار                    | الطريقة  |
| ------------------------- | -------- |
| `/import/commit`          | POST     |
| `/import/preview`         | POST     |
| `/notifications`          | GET      |
| `/notifications/read-all` | POST     |
| `/push/key`               | GET      |
| `/push/subscribe`         | POST     |
| `/push/test`              | POST     |
| `/push/unsubscribe`       | POST     |
| `/reference/bootstrap`    | GET      |
| `/tasks`                  | GET/POST |

### المستخدمون

| المسار           | الطريقة |
| ---------------- | ------- |
| `/users`         | GET     |
| `/users/deleted` | GET     |

### الأدوار والصلاحيات وسجل التدقيق

| المسار             | الطريقة   |
| ------------------ | --------- |
| `/audit`           | GET       |
| `/roles`           | GET/POST  |
| `/roles/catalog`   | GET       |
| `/settings/access` | GET/PATCH |

### الفروع والقنوات والنسخ الاحتياطية

| المسار            | الطريقة  |
| ----------------- | -------- |
| `/admin/backups`  | GET/POST |
| `/admin/channels` | GET      |
| `/branches`       | GET/POST |

## إزاي تضيف مسار جديد

1. حط النداء في `lib/api.ts` بس — مفيش `fetch` في شاشة.
2. اكتب النوع اللي بترجّعه، واضيّقه عند الاستخدام.
3. لو المسار مهم أو جديد، قِيسه على بيئة حقيقية وحطّه في `docs/api-contracts/`.
4. أي مسار جديد لازم يمر على middleware المصادقة في الـWorker — مفيش استثناء.
