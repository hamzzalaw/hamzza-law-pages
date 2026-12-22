# جرد الحقول الإلزامية — نتيجة القياس على الخادم

**القاعدة:** الحقل إلزامي **لو الخادم بيرفضه فعلًا**. القياس هو الدليل، مش سكوت العقد
(العقد بيوثّق أسماء الحقول المقبولة، مش إلزامها).

**المصدر:** قياس دفعي على مسارات الكتابة بقيمة فاضية لكل حقل (٢٢ ديسمبر ٢٠٢٦) —
٤١ حقل. **مفيش حقل بيتجاهل بصمت: صفر.**

## ١) الخادم بيرفض الفاضي → الإلزام يفضل، والرسالة من الخادم

| المسار                                      | الحقول                                                                                                                                              |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/clients`                         | `fullName` · `primaryPhone` · `clientType`                                                                                                          |
| `POST /api/cases`                           | `caseNumber` · `caseYear` · `subject` · `categoryId` · `registeredAt` · `responsibleLawyerId` · `parties[]` (لازم طرف `role:"CLIENT"` بـ`clientId`) |
| `PATCH /api/cases/:id`                      | نفس الحقول لو اتبعتت فاضية                                                                                                                          |
| `POST /api/sessions`                        | `date`                                                                                                                                              |
| `POST /api/sessions/:id/decision`           | `judgment.date` · `judgment.type` · `judgment.details`                                                                                              |
| `POST /api/deadlines`                       | `caseId` · `procedureKey` · `startDate`                                                                                                             |
| `POST /api/clients/:id/powers`              | `number` · `year`                                                                                                                                   |
| `POST /api/tasks`                           | `title`                                                                                                                                             |
| `POST /api/fees`                            | `title` · `amount`                                                                                                                                  |
| `POST /api/experts/offices` · `.../experts` | `name`                                                                                                                                              |
| `POST /api/cases/:id/status`                | `pronouncementDate` — **بس لما الحالة `RESERVED_FOR_JUDGMENT`** · `reason` لما `SUSPENDED`                                                          |

**مطابقة الواجهة:** كل دول `required` في الشاشة بالفعل، **ما عدا**:

- `procedureKey` في «موعد جديد»: القائمة المنسدلة مكانتش `required` → **اتضاف**.
- `caseId` في «موعد جديد»: لو مفيش قضية مختارة الفورم كان بيبعت فاضي → **بقى بيوقف برسالة «القضية مطلوبة»**.
- `pronouncementDate`: الإلزام شرطي على الحالة في الشاشة أصلًا (`StatusForm` بيرسمه بس مع `RESERVED_FOR_JUDGMENT`) — مطابق.

## ٢) `PATCH` والفاضي معناه «امسح»

`PATCH /api/clients/:id` بـ`address: ""` **بيمسح العنوان فعلًا**، و`PATCH /api/cases/:id`
بـ`responsibleLawyerId: ""` **بيشيل المحامي المسؤول**.

**اللي اتصلح:** شاشة تعديل الموكل كانت بتبني الجسم من **كل** حالة الفورم كل حفظ،
فأي حقل مش محمّل صح كان بيتبعت فاضي ويتمسح. بقت تبعت **اللي اتغيّر بس** (مقارنة
بسجل الخادم)، ولو مفيش تغيير بتقول «مفيش تغيير» بدل ما تبعت طلب.

**اللي كان سليم أصلًا:** تعديل القضية (بيبعت `changed` بس) · تعديل المستخدم (diff) ·
`lawyerIds` · إشعارات الأحكام · `tasks/:id` (status بس) · الصلاحيات.

## ٣) مفتاح الموكل في `POST /api/cases`

`parties[].clientId` مع `role:"CLIENT"` و`isPrimary: true` — **مش `clientId` على المستوى الأول**،
و`parties: []` مرفوض («ضيف أطراف القضية»). **مطابق** في `CreateForms.tsx` (الحقل إلزامي،
والجسم بيبعت الشكل ده).

## ٤) مش مقاس (متخمّنش)

- `POST /api/deadlines/:id/filing` → `filedAt` (محتاج ميعاد معتمد عشان يتقاس).
- رفع المستند (multipart).
