// مسودة الفورم عبر انتهاء الجلسة.
//
// ليه: على ٤٠١ الـAPI بيشيل التوكن والشل بيرجّع المستخدم لشاشة الدخول — يعني أي حاجة
// مكتوبة في بانل بتضيع. لمحامي بيكتب ملاحظات إيداع ده شغل حقيقي بيروح.
//
// الطريقة: الفورم بيحفظ مدخلاته في sessionStorage قبل ما يبعت، وبيقراها لما يرجع.
// sessionStorage مش localStorage: المسودة عمرها عمر التاب، ومابتسيبش بيانات مكتب
// على جهاز مشترك بعد ما التاب يتقفل.
const PREFIX = 'hl_draft_';

export function saveDraft(key: string, data: unknown): void {
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify(data));
  } catch {}
}

export function readDraft<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function clearDraft(key: string): void {
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {}
}

// مفاتيح المسودات الموجودة — الشاشة بتستخدمها عشان تعرف تفتح البانل تاني لوحده.
export function draftKeys(prefix: string): string[] {
  try {
    return Object.keys(sessionStorage)
      .filter((k) => k.startsWith(PREFIX + prefix))
      .map((k) => k.slice(PREFIX.length));
  } catch {
    return [];
  }
}

// بعد الدخول: نرجع المستخدم لنفس الصفحة اللي كان فيها بدل الرئيسية.
const RETURN_KEY = 'hl_return_to';

export function saveReturnPath(): void {
  try {
    const here = window.location.pathname + window.location.search;
    if (!/\/login\/?$/.test(window.location.pathname)) sessionStorage.setItem(RETURN_KEY, here);
  } catch {}
}

export function takeReturnPath(): string | null {
  try {
    const value = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    return value;
  } catch {
    return null;
  }
}
