# التوكيلات — العقد المتحقَّق منه

كل حقل هنا **اتشاف في رد حقيقي** من `https://hamzza-law.info-hamzzalaw.workers.dev/api`
بتوكن `/auth/open`، مش من ذاكرة ولا من تخمين. اللي مش متحقَّق مكتوب إنه مش متحقَّق.

## `GET /powers-of-attorney`

المعاملات المقبولة (أي معامل تاني → ٤٠٠ برسالة بتسمّي المقبول):
`clientId, caseId, q, state, type, expiringWithinDays, limit, page`

`state` بياخد: `ACTIVE, EXPIRING_SOON, END_DATE_PASSED, EXPIRED_CONFIRMED, REVOKED, ARCHIVED`.
مفيش `status` ولا `includeArchived` — الاتنين بيرجّعوا ٤٠٠.

الرد: `{ items, page, limit, returned, truncated, capped, requestedLimit, hasMore, nextCursor, nextPage, states, types }`

### عنصر القايمة

| الحقل                                                     | معناه                                                        |
| --------------------------------------------------------- | ------------------------------------------------------------ |
| `id, clientId, firmId`                                    | معرّفات                                                       |
| `number, year, type, typeLabel`                           | رقم التوكيل وسنته (`GENERAL/SPECIAL/…`)                      |
| `notaryNumber, notaryOffice`                              | التوثيق                                                      |
| `issuedAt, expiresAt`                                     | تواريخ ISO أو null                                           |
| `principalName, clientName`                               | الموكل                                                       |
| `agentName, agentUserId`                                  | الوكيل                                                       |
| `status`                                                  | المخزّن: `ACTIVE`                                             |
| **`displayState`**                                        | **الحالة المحسوبة اللي الشاشة بتعرضها وتفلتر عليها**         |
| `daysLeft, expiresInDays`                                 | نفس الرقم — أيام متبقية (سالب = فات)                         |
| `effectiveStatus, effectiveStatusLabel`                   | أوسع: `EFFECTIVE` / «ساري»؛ بيقول «منتهي» للحالتين، فمبيفرّقش |
| `expiryNote`                                              | نص تحذير من الخادم أو null                                   |
| `revokedAt, revokedReason, expiryConfirmedAt, archivedAt` | آثار الأفعال                                                 |
| `documentId`                                              | مستند التوكيل أو null                                        |
| `warnings, duplicateOf, cases`                            | تحذيرات، تكرارات، قضايا مربوطة                               |

`GET /powers-of-attorney/:id` بيرجّع نفس الشكل **من غير `cases`** — القضايا المربوطة بتظهر في عناصر القايمة بس.

## الأفعال (كلها متجرّبة على توكيل اختباري)

| الفعل          | المسار                           | ملاحظة                                                                                                                            |
| -------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| ربط بقضية      | `POST /:id/cases {caseId}`       | بيرجّع `{ok, id, caseId}`                                                                                                          |
| فك الربط       | `DELETE /:id/cases/:caseId`      | بيرجّع `{ok, caseId}`                                                                                                              |
| أرشفة          | `POST /:id/archive`              |                                                                                                                                   |
| استرجاع        | `POST /:id/restore`              |                                                                                                                                   |
| إلغاء          | `POST /:id/revoke {reason}`      | السبب إلزامي                                                                                                                      |
| تأكيد الانتهاء | `POST /:id/confirm-expiry`       | `END_DATE_PASSED` → `EXPIRED_CONFIRMED`                                                                                           |
| **حذف**        | `DELETE /:id`                    | **= أرشفة**. مفيش حذف نهائي (`/permanent` → ٤٠٤)                                                                                  |
| تصدير          | `GET /powers-of-attorney/export` | CSV: رقم التوكيل, السنة, النوع, رقم التوثيق, مكتب التوثيق, تاريخ الإصدار, تاريخ الانتهاء, الموكل, الوكيل, الحالة, الأيام المتبقية |
| مستندات        | `GET /:id/documents`             | رجّع `[]` — **أسماء حقول المستند مش متحقَّقة**                                                                                       |

كل فعل بيتسجل في `/audit` باسم `client.power_of_attorney.*`.

## إنشاء توكيل

الحقول المطلوبة اللي الخادم طلبها بالترتيب: `clientId` → `number` → `year` →
`expiresAt` (**مطلوب صراحةً؛ لو بلا مدة ابعتها `null`**) → والباقي اختياري
(`type, issuedAt, notaryNumber, notaryOffice`).

## ملاحظة عن الحذف

المكتب مابيحذفش سجلات قانونية: التوكيل والموكل بيتأرشفوا، والقضية المشطوبة بترفض
الأرشفة لحد ما ميعاد تجديدها (٦٠ يوم) يتقفل. ده سلوك مقصود — وأي بيانات اختبار
لازم تتنضف من قِبَل الـAPI مش من الشاشة.
