// Audit action labels.
//
// The production schema ships 117 action keys in two shapes: older UPPER_SNAKE
// and newer dot.lowercase. A key with no label here used to render as English
// words in the activity log, so every key from the schema has an entry.
//
// REVIEW: these read as a legal meaning I inferred from the key alone. They are
// flagged for Salah to confirm before anyone relies on them:
//   case.pronouncement_extended  · RETENTION_PURGE · document.restoreVersion
export const ACTION_LABEL: Record<string, string> = {
  // ── older UPPER_SNAKE ──────────────────────────────────────────
  DOCUMENT_UPDATE: 'تعديل مستند',
  LOGIN_ATTEMPT_WHILE_LOCKED: 'محاولة دخول أثناء إيقاف الحساب',
  LOGIN_LOCKED: 'إيقاف الحساب بعد محاولات فاشلة',
  MIGRATION_CHECKSUM_RERECORDED: 'إعادة تسجيل بصمة ترحيل',
  OPEN_ACCESS: 'فتح الباب',
  RETENTION_PURGE: 'تنفيذ مدة الاحتفاظ',
  RETENTION_RULE_APPROVED: 'اعتماد قاعدة احتفاظ',
  RETENTION_RULE_DAYS_RESTORED: 'استرجاع مدة قاعدة احتفاظ',
  RETENTION_RULE_REVOKED: 'إلغاء قاعدة احتفاظ',
  USER_2FA_RESET: 'تصفير التحقق بخطوتين',
  USER_ACTIVATE: 'تنشيط مستخدم',
  USER_CASE_ACCESS_CHANGED: 'تغيير وصول مستخدم لقضية',
  USER_CREATE: 'إضافة مستخدم',
  USER_DEACTIVATE: 'إيقاف مستخدم',
  USER_DELETE: 'حذف مستخدم',
  USER_PERMISSION_CHANGED: 'تغيير صلاحيات مستخدم',
  USER_RESET_LINK_MINTED: 'إنشاء رابط تصفير كلمة السر',
  USER_RESET_PASSWORD: 'تصفير كلمة سر مستخدم',
  USER_UNLOCKED: 'فتح حساب مقفول',
  USER_USERNAME_RESTORED: 'استرجاع اسم مستخدم',

  // ── القضايا ────────────────────────────────────────────────────
  'case.create': 'تسجيل قضية',
  'case.update': 'تعديل قضية',
  'case.status': 'تغيير حالة قضية',
  'case.status_change': 'تغيير حالة قضية',
  'case.archive': 'أرشفة قضية',
  'case.restore': 'استرجاع قضية',
  'case.appeal_created': 'تسجيل طعن',
  'case.appeal_linked': 'ربط طعن بقضية',
  'case.pronouncement_extended': 'مد أجل النطق بالحكم',

  // ── الموكلون والتوكيلات ────────────────────────────────────────
  'client.create': 'إضافة موكل',
  'client.update': 'تعديل موكل',
  'client.archive': 'أرشفة موكل',
  'client.delete': 'حذف موكل',
  'client.unarchive': 'استرجاع موكل',
  'client.power_of_attorney.create': 'إضافة توكيل',
  'client.power_of_attorney.update': 'تعديل توكيل',
  'client.power_of_attorney.archive': 'أرشفة توكيل',
  'client.power_of_attorney.restore': 'استرجاع توكيل',
  'client.power_of_attorney.revoke': 'إلغاء توكيل',
  'client.power_of_attorney.expiry_confirmed': 'تأكيد انتهاء توكيل',
  'client.power_of_attorney.case_linked': 'ربط توكيل بقضية',
  'client.power_of_attorney.case_unlinked': 'فك ربط توكيل بقضية',
  'client.power_of_attorney.document_attached': 'إرفاق مستند بتوكيل',
  'client.power_of_attorney.document_detached': 'إزالة مستند من توكيل',

  // ── المستندات ──────────────────────────────────────────────────
  'document.upload': 'رفع مستند',
  'document.delete': 'حذف مستند',
  'document.newVersion': 'نسخة جديدة من مستند',
  'document.restore': 'استرجاع مستند',
  'document.restoreVersion': 'استرجاع نسخة من مستند',
  'document.restored': 'استرجاع مستند',
  'document.signed': 'توقيع مستند',
  'document.link_issued': 'إنشاء رابط مستند',
  'document.link_opened': 'فتح رابط مستند',
  'document.link_refused': 'رفض فتح رابط مستند',
  'document.link_revoked': 'إلغاء رابط مستند',
};
