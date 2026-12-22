// قايمة الشاشات في مكان واحد.
//
// كانت في مكانين: `scripts/visual/shots.mjs` و`scripts/error-states/check.mjs`.
// `deadlines` و`tasks` اتضافوا في الأولى بس، و`documents` مكانتش في ولا واحدة —
// فالفحص كان بيقول «كل الشاشات سليمة» وهو عمره ما فتح `documents`، وفيها خطأ
// + «مفيش مستندات مرفوعة» مع بعض. القايمة دلوقتي واحدة، وأي شاشة تتضاف هنا
// بتتفحص في اللقطات وفي فحص وضع الخطأ مع بعض.
//
// كل شاشة هنا لازم يكون لها fixture في `scripts/error-states/fixtures/`،
// وإلا الهارنس بيرفض ياخد لقطة ويخرج بـ1.
export const SCREENS = [
  'cases',
  'clients',
  'clients/edit?id=probe-client',
  'sessions',
  'documents',
  'powers',
  'judgments',
  'reports',
  'finance',
  'notifications',
  'admin/channels',
  'admin/backup',
  'admin/users',
  'admin/roles',
  'admin/access',
  'admin/branches',
  'admin/holidays',
  'admin/audit',
  'import',
  'deadlines',
  'tasks',
  'portal',
  'portal/cases',
  'portal/invoices',
  'portal/messages',
  'account/security',
  'admin',
  'admin/backups',
  'admin/categories',
  'admin/devices',
  'admin/users/deleted',
  'appeals',
  'bookmarks',
  'bookmarks/view',
  'calendar',
  'cases/bin',
  'documents/bin',
  'experts',
  'reports/roll',
  'sessions/worklist',
  'two-factor',
  'cases/view?id=probe-case',
];

// شاشات مبتجيبش بيانات أول ما تفتح (فورم أو معاينة بتستنى ضغطة) — مينفعش يكون
// عندها «وضع خطأ» على الفتح، فمش من العدل نفشلها لأن مفيش رسالة خطأ.
// أي شاشة جديدة: اسأل «بتجيب بيانات أول ما تفتح؟» وحطها هنا لو الإجابة لأ.
export const NO_FETCH_ON_OPEN = ['import'];
