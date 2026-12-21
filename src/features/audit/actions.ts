// Audit action labels.
//
// The production schema ships 117 action keys in two shapes: older UPPER_SNAKE
// and newer dot.lowercase. A key with no label here used to render as English
// words in the activity log, so every key from the schema has an entry.
//
// REVIEW: these read as a legal meaning I inferred from the key alone. They are
// flagged for Salah to confirm before anyone relies on them:

export const ACTION_LABEL: Record<string, string> = {
  // ── older UPPER_SNAKE ──────────────────────────────────────────
  DOCUMENT_UPDATE: 'تعديل مستند',
  MIGRATION_CHECKSUM_RERECORDED: 'إعادة تسجيل بصمة ترحيل',
  OPEN_ACCESS: 'فتح الباب',
  RETENTION_PURGE: 'حذف تلقائي بعد انتهاء مدة الاحتفاظ',
  RETENTION_RULE_APPROVED: 'اعتماد قاعدة احتفاظ',
  RETENTION_RULE_DAYS_RESTORED: 'استرجاع مدة قاعدة احتفاظ',
  RETENTION_RULE_REVOKED: 'إلغاء قاعدة احتفاظ',
  USER_2FA_RESET: 'تصفير التحقق بخطوتين',
  USER_ACTIVATE: 'تنشيط مستخدم',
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
  'case.pronouncement_extended': 'مدّ أجل النطق بالحكم',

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
  // Dead key: nothing in the production code writes document.restore; it was
  // renamed to document.restored the same day (one row, 2026-12-18). Kept so
  // that old row reads normally, labelled like its replacement.
  'document.restore': 'استرجاع مستند',
  'document.restoreVersion': 'استرجاع نسخة سابقة',
  'document.restored': 'استرجاع مستند',
  'document.signed': 'توقيع مستند',
  'document.link_issued': 'إنشاء رابط مستند',
  'document.link_opened': 'فتح رابط مستند',
  'document.link_refused': 'رفض فتح رابط مستند',
  'document.link_revoked': 'إلغاء رابط مستند',

  // ── الدخول والأمان ─────────────────────────────────────────────
  'auth.login': 'تسجيل دخول',
  'auth.session_created': 'تسجيل دخول',
  'auth.logout': 'تسجيل خروج',
  'auth.logout_all': 'خروج من كل الأجهزة',
  'auth.logout_all_devices': 'خروج من كل الأجهزة',
  'auth.logout_other_devices': 'خروج من الأجهزة الأخرى',
  'auth.password_changed': 'تغيير كلمة السر',
  'auth.password_reset': 'تصفير كلمة السر',
  'auth.session_revoked': 'إلغاء جلسة دخول',
  'auth.sessions_revoked_all': 'إلغاء كل جلسات الدخول',
  'auth.2fa_enabled': 'تشغيل التحقق بخطوتين',
  'auth.2fa_disabled': 'إيقاف التحقق بخطوتين',
  'auth.2fa_setup_started': 'بدء إعداد التحقق بخطوتين',
  'auth.2fa_challenge_used': 'استخدام كود تحقق',
  'auth.2fa_recovery_regenerated': 'تجديد أكواد الاسترجاع',
  'auth.2fa_account_rejected': 'رفض حساب عند التحقق',
  'auth.webauthn_registered': 'تسجيل مفتاح جهاز',
  'auth.webauthn_login': 'دخول بمفتاح جهاز',
  'auth.webauthn_revoked': 'إلغاء مفتاح جهاز',
  'admin.purge': 'حذف نهائي (إدارة)',
  'maintenance.delete': 'حذف بصيانة',

  // ── المواعيد القانونية ─────────────────────────────────────────
  'deadline.created': 'إنشاء ميعاد قانوني',
  'deadline.approved': 'اعتماد ميعاد قانوني',
  'deadline.cancel': 'إلغاء ميعاد قانوني',
  'deadline.filing_recorded': 'تسجيل إيداع',
  'deadline.recomputed': 'إعادة حساب ميعاد',
  'deadline.renewal_recorded': 'تسجيل تجديد',
  'deadline_rule.approved': 'اعتماد قاعدة ميعاد',
  'deadline_rule.approval_revoked': 'سحب اعتماد قاعدة ميعاد',

  // ── الجلسات ────────────────────────────────────────────────────
  'session.create': 'جدولة جلسة',
  'session.cancel': 'إلغاء جلسة',
  'session.decision': 'قرار جلسة',
  'session.decision_corrected': 'تصحيح قرار جلسة',
  'session.mark_missed': 'جلسة بدون نتيجة',
  'session.reschedule': 'تأجيل جلسة',

  // ── الأحكام ────────────────────────────────────────────────────
  'judgment.recorded': 'تسجيل حكم',
  'judgment.updated': 'تعديل حكم',
  'judgment.archived': 'أرشفة حكم',
  'judgment.restored': 'استرجاع حكم',
  'judgment.cancelled': 'إلغاء حكم',
  'judgment.status_changed': 'تغيير حالة حكم',
  'judgment.document_linked': 'ربط مستند بحكم',
  'judgment.document_unlinked': 'فك ربط مستند بحكم',
  'judgment.notification_recorded': 'تسجيل إخطار حكم',
  'judgment.notification_cancelled': 'إلغاء إخطار حكم',
  'judgment.notification_corrected': 'تصحيح إخطار حكم',

  // ── الخبراء والفروع والقنوات ──────────────────────────────────
  'expert.assigned': 'ندب خبير',
  'expert.office_restored': 'استرجاع مكتب خبراء',
  'expert_assignment.cancelled': 'إلغاء ندب خبير',
  'expert_office.created': 'إضافة مكتب خبراء',
  'branch.created': 'إضافة فرع',
  'branch.deleted': 'حذف فرع',
  'channel.configured': 'إعداد قناة إرسال',
  'channel.revoked': 'إلغاء إعداد قناة',

  // ── المالية ────────────────────────────────────────────────────
  'fee.create': 'تسجيل بند أتعاب',
  'finance.fee_amount_changed': 'تعديل مبلغ أتعاب',
  'finance.fee_cancelled': 'إلغاء بند أتعاب',
  'finance.fee_updated': 'تعديل بند أتعاب',
  'payment.create': 'تسجيل دفعة',
  'payment.approve': 'اعتماد دفعة',
  'payment.reject': 'رفض دفعة',
  'payment.reverse': 'عكس دفعة',

  // ── المهام والتنبيهات والإعدادات ──────────────────────────────
  'task.create': 'إضافة مهمة',
  'task.update': 'تعديل مهمة',
  'task.delete': 'حذف مهمة',
  'notification.read': 'قراءة تنبيه',
  'notification.sent': 'إرسال تنبيه',
  'settings.access_updated': 'تعديل إعدادات الدخول',
  'settings.open_access_enabled': 'فتح الباب',
  'holiday.confirmed': 'تأكيد عطلة',
  'backup.requested': 'طلب نسخة احتياطية',
  'import.completed': 'إنهاء استيراد',
  'user.create': 'إضافة مستخدم',
  'user.update': 'تعديل مستخدم',
  'user.purged': 'حذف نهائي لمستخدم',
  'user.sessions_revoked': 'إلغاء جلسات مستخدم',

  // ── أكواد ظهرت فعلًا في `/admin/audit` على النظام الحي (٢١ ديسمبر ٢٠٢٦) ──
  'auth.recovery_code_issued': 'إصدار رمز استرجاع',
  'auth.recovery_failed': 'محاولة استرجاع فاشلة',
  'auth.recovery_used': 'استخدام رمز استرجاع',
  'case_category.created': 'إضافة تصنيف قضية',
  'case_category.deleted': 'حذف تصنيف قضية',
  'case_category.disabled': 'إيقاف تصنيف قضية',
  'case_category.updated': 'تعديل تصنيف قضية',
  'document.signature_attempt_failed': 'محاولة توقيع فاشلة',
  'document.signature_request_cancelled': 'إلغاء طلب توقيع',
  'document.signature_requested': 'طلب توقيع على مستند',
  'document.signed_external': 'توقيع خارجي على مستند',
  'portal.document_visibility': 'تغيير ظهور مستند في البوابة',
  'portal.invite_created': 'إنشاء دعوة بوابة',
  'portal.session_started': 'دخول الموكل للبوابة',
  'portal.setting_changed': 'تغيير إعداد البوابة',
  'saved_view.created': 'إضافة عرض محفوظ',
  'saved_view.deleted': 'حذف عرض محفوظ',
  'saved_view.updated': 'تعديل عرض محفوظ',
  LOGIN_ATTEMPT_WHILE_LOCKED: 'محاولة دخول أثناء إيقاف الحساب',
  LOGIN_LOCKED: 'إيقاف الحساب بعد محاولات فاشلة',
  USER_CASE_ACCESS_CHANGED: 'تغيير وصول مستخدم لقضية',
  USER_CREATE: 'إضافة مستخدم',
  USER_DEACTIVATE: 'إيقاف مستخدم',
  USER_DELETE: 'حذف مستخدم',
  'document.download': 'تنزيل مستند',
};
