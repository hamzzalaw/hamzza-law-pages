# جرد الحقول الإلزامية في الواجهة — «الخادم بيرفضه فعلًا؟»

**القاعدة (٢٢ ديسمبر):** الحقل الفاضي مش غلط — الفاضي معناه «استخدم الافتراضي»،
إلا لو الخادم بيرفضه بالاسم. **«مش مقاس» مش سبب للاحتفاظ بالإلزام:** لو العقد مش
بيقول إنه مطلوب، الإلزام في الواجهة **قاعدة مخترعة** وبيتشال.

**مصدر الحكم:** `docs/api-contracts.md` (متولّد من كود الـWorker) + باتشات الـWorker
المطبقة على `backup/worker-*`. **مش** قراءة كود، ومش تخمين.

## اللي الخادم بيرفضه فعلًا (يفضل إلزامي، والرسالة من الخادم)

| الحقل | المسار | الرسالة | المصدر |
|---|---|---|---|
| `registeredAt` | `POST /api/cases` | «تاريخ القيد مطلوب» | العقد §POST /api/cases |
| `responsibleLawyerId` | `POST /api/cases` | «المحامي المسؤول مطلوب» | العقد §POST /api/cases |
| `parties` (فيها طرف `CLIENT` مربوط بـ`clientId`) | `POST /api/cases` | 400 لو ناقصة | العقد §POST /api/cases |
| `type` · `judgmentDate` | مسار الحكم (`0003-judgment-and-enums`) | «نوع الحكم مطلوب» · «تاريخ الحكم مطلوب» | باتش `0003` |

## اللي الواجهة بتفرضه من غير دليل — «غير مقاس»

| الشاشة (ملف) | الحقول | المسار |
|---|---|---|
| `components/CaseEditForm.tsx` | `caseNumber` · `caseYear` · `categoryId` · `subject` | `PATCH /api/cases/:id` |
| `components/CaseEditForm.tsx` | `responsibleLawyerId` | `PATCH /api/cases/:id` — العقد بيقول مطلوب على **الإنشاء** بس، مش على التعديل |
| `components/CreateForms.tsx` (قضية) | `caseNumber` · `caseYear` · `categoryId` · `clientId` · `subject` | `POST /api/cases` |
| `components/CreateForms.tsx` (موكل) | `fullName` · `primaryPhone` | `POST /api/clients` |
| `components/DecisionForm.tsx` | `judgmentType` · `judgmentDate` · `judgmentDetails` | `POST /api/sessions/:id/decision` — **مش** مسار الحكم، فباتش `0003` مابيغطيهوش |
| `components/StatusForm.tsx` | `pronouncementDate` · `suspensionReason` | `POST /api/cases/:id/status` |
| `components/DeadlineForms.tsx` | `procedureKey` · `startDate` | `POST /api/deadlines` |
| `components/DeadlineForms.tsx` | `filedAt` | `POST /api/deadlines/:id/filing` |
| `components/ClientPowers.tsx` | `number` · `year` | `POST /api/clients/:id/powers` |
| `components/TaskCreateForm.tsx` | `title` | `POST /api/tasks` |
| `components/NewSessionForm.tsx` | حقول الجلسة الإلزامية | `POST /api/sessions` |
| `add-office-modal.tsx` · `add-expert-modal.tsx` | `name` | `POST /api/experts/offices` · `POST /api/experts/offices/:id/experts` |

**ملاحظة على `components/DeadlineForms.tsx`:** حقل «رقم الإيصال / المرجع» في فورم
الإيداع (`referenceNo`) **مش في الجدول فوق** لأنه أصلاً مش إلزامي في الكود، والبروب
أثبت ده: إيداع بمرجع فاضي → ٢٠٠ والباكدل بيتقفل.

## الخطة
1. كل حقل «غير مقاس» → الإلزام يتشال ويبقى اختياري، والرسالة تيجي من الخادم.
2. الاستثناء: حقل يظهر في القياس إن الخادم بيرفضه بالاسم → يرجع إلزامي **برسالة الخادم**.
3. أي شاشة تتغير، البروب (`scripts/visual/run-probe.sh`) بيغطيها بحالة «فاضي → نجاح» وحالة «فشل الخادم → رسالة مرئية».
