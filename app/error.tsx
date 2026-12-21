'use client';

// آخر خط دفاع: لو أي شاشة رمت استثناء في المتصفح، Next بيعرض صفحة بيضاء/رسالة
// إنجليزي («Application error: a client-side exception»). حصلت فعلًا بعد نشر
// مباشرة: المتصفح اللي معاه الصفحة القديمة بيطلب ملف اتغيّر، فيقع.
//
// بنعيد التحميل مرة واحدة (بنفس قاعدة ChunkGuard: مرة كل دقيقة، عشان عطل حقيقي
// ما يتحولش للوب)، ولو رجع تاني بنقول للمستخدم إيه اللي حصل بالعربي ونديله زرار.
import { useEffect } from 'react';

const KEY = 'hl_error_reload_at';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    const last = Number(sessionStorage.getItem(KEY) ?? '0');
    if (Date.now() - last > 60_000) {
      sessionStorage.setItem(KEY, String(Date.now()));
      window.location.reload();
    }
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)] p-6" dir="rtl">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <h1 className="text-lg font-extrabold text-[var(--text)]">الصفحة دي محتاجة تحميل من جديد</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          حصل تحديث للنظام وإنت فاتح الصفحة، فملف قديم بقى مش موجود. محدش ضاع — اضغط الزرار وهترجع لنفس المكان.
        </p>
        <button type="button" className="btn-primary mt-4" onClick={() => window.location.reload()}>
          إعادة التحميل
        </button>
        <button type="button" className="btn-ghost mt-2 block w-full" onClick={() => reset()}>
          جرّب من غير تحميل
        </button>
      </div>
    </div>
  );
}
