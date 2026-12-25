'use client';

// هيكل التطبيق: قائمة جانبية (مجموعات + طي)، وشريط علوي فيه البحث والتنبيهات
// والحساب والوضع الليلي. الشاشات نفسها بتتحمّل جوّه من غير أي تغيير في عناوينها.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Bell, Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '@/components/auth';
import { Sidebar } from '@/components/Sidebar';
import { GlobalSearch } from '@/components/GlobalSearch';
import { api, errorText, getToken } from '@/lib/api';
import { MINUTE_FORMS, arNum, counted } from '@/lib/ar';
import { Spinner } from '@/components/ui';
import { IconButton } from '@/components/ds';
import { CommandPalette } from '@/components/CommandPalette';
import { Ambient } from '@/components/Ambient';
import { Toaster } from '@/components/Toast';
import { ar } from '../../src/i18n/ar.ts';

const _ROLE_LABEL: Record<string, string> = ar.enum.role as Record<string, string>;

function todayLine(): string {
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date());
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, theme, setTheme, refresh } = useAuth();
  const [stopping, setStopping] = useState(false);

  // إيقاف الوصول المفتوح: أخطر إجراء في النظام، فبيتأكد قبل التنفيذ وبيقول إيه اللي هيحصل.
  async function stopOpenAccess() {
    const go = window.confirm(
      'هيتقفل الوصول المفتوح حالًا. أي حد عنده اللينك مش هيقدر يدخل من غير اسم مستخدم وكلمة مرور، وكل جهاز داخل بالطريقة دي هيتطرد في أول طلب. تكمل؟',
    );
    if (!go) return;
    setStopping(true);
    try {
      await api('/settings/access', { method: 'PATCH', body: { openAccess: false } });
      await refresh();
    } catch (e) {
      window.alert(errorText(e));
    } finally {
      setStopping(false);
    }
  }
  // الوقت الباقي قبل قفل الجلسة، من /auth/me.session.idleMinutesRemaining.
  const idleLeft = typeof me?.session?.idleMinutesRemaining === 'number' ? me.session.idleMinutesRemaining : null;
  // الباب المفتوح: بانر ثابت فوق كل الشاشات طول ما هو مفتوح، وبيختفي أول ما يتقفل.
  const openAccess = me?.session?.openAccess ?? null;
  const openAccessOn = openAccess?.enabled === true;
  const openAccessRole = openAccess?.role === 'LAWYER' ? 'محامي' : 'أدمن';
  const router = useRouter();
  const pathname = usePathname();
  // `/documents/sign` بيحتاج جلسة (بيقرا مستند محمي) لكنه عايش جوه مجلد الشل،
  // فالحارس كان بيرميه على /login قبل ما يترسم. بنستثنيه من التحويل عشان الشاشة
  // نفسها تقول «سجّل الدخول الأول» بزرار — مش صفحة بيضا.
  const isPublicSign = pathname === '/documents/sign' || pathname.startsWith('/documents/sign/');
  const [unread, setUnread] = useState<number | null>(null);
  // العدّاد الغايب والعدّاد اللي فشل بيتشافوا زي بعض («مفيش تنبيهات»). لما
  // الطلب يفشل بنحط «؟» بلون هادي مع شرح، بدل ما الشاشة تدّعي إن مفيش حاجة.
  const [unreadFailed, setUnreadFailed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    if (!loading && !me && !isPublicSign) router.replace('/login');
  }, [loading, me, router, pathname]);

  useEffect(() => {
    let alive = true;
    api<{ unread?: number }>('/notifications')
      .then((res) => {
        if (alive && typeof res?.unread === 'number') {
          setUnread(res.unread);
          setUnreadFailed(false);
        }
      })
      .catch(() => {
        if (alive) {
          setUnread(null);
          setUnreadFailed(true);
        }
      });
    return () => { alive = false; };
  }, [pathname]);

  useEffect(() => { setMobileNav(false); }, [pathname]);

  // مفيش رسم للشل قبل ما الحارس يحسم: تحميل → شاشة انتظار، مش مكتب. ومن غير
  // توكن مفيش مكتب أصلًا، حتى لو فيه مستخدم في الذاكرة.
  if (loading) {
    // المخرج ده **CSS مش JS**: لو الـchunk اللي فيه الـJS مابوصلش، مفيش React
    // بيشتغل أصلًا، فأي مؤقّت في الكود مش هيلحق ينفّذ. الأنيميشن بيفتح الرسالة
    // بعد ٨ ثواني من غير أي JS، والرابط بيريّح الصفحة.
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
        <Spinner label="جارٍ التحقق من الجلسة…" />
        <div className="wait-escape" role="alert">
          <p className="text-[15px] font-semibold">مش قادرين نكمّل التحميل</p>
          <p className="max-w-sm text-[13px]" style={{ color: 'var(--muted)' }}>
            الملفات اللي الصفحة محتاجاها ماجتش. لو الموقع اتحدّث قريب، الصفحة القديمة المحفوظة عندك بتشاور على ملفات اتشالت —
            إعادة التحميل بتحلّها.
          </p>
          <a className="hl-btn" href="" style={{ minHeight: 44, padding: '0 20px', display: 'inline-flex', alignItems: 'center' }}>
            إعادة تحميل الصفحة
          </a>
        </div>
      </div>
    );
  }
  // مسارات التوقيع العامة بتترسم من غير شل ومن غير جلسة. قبل كده كانت بترجع
  // null — يعني صفحة بيضا تمامًا، والمستخدم مش عارف إنه محتاج يسجّل دخول ولا
  // إن فيه مشكلة. الصفحة نفسها بتعرض حالتها ورسالتها.
  if (!me || !getToken()) {
    if (!isPublicSign) return null;
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="card card-pad max-w-md text-center">
          <h1 className="h-title">سجّل الدخول الأول</h1>
          <p className="muted mt-2 text-sm">
            شاشة توقيع المستندات جزء من المكتب، ومحتاجة جلسة دخول. لو وصلك لينك توقيع من المكتب، افتحه من الرسالة نفسها —
            ده لينك عام ومش محتاج حساب.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <a className="btn-gold" href="/login" style={{ textDecoration: 'none' }}>
              الدخول للمكتب
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen md:flex">
      {/* سطح المكتب */}
      <aside className="relative z-[2] hidden shrink-0 md:sticky md:top-0 md:block md:h-screen">
        <Sidebar unread={unread} />
      </aside>

      {/* الموبايل */}
      {mobileNav ? (
        <div className="fixed inset-0 z-[90] md:hidden" role="presentation">
          <div className="absolute inset-0 bg-[var(--surface-overlay)]" onClick={() => setMobileNav(false)} />
          <div className="absolute inset-y-0" style={{ insetInlineStart: 0 }}>
            <Sidebar unread={unread} onNavigate={() => setMobileNav(false)} forceExpanded />
          </div>
          <button type="button" onClick={() => setMobileNav(false)} aria-label="إغلاق القائمة"
            className="absolute top-3 rounded-full bg-white/10 p-2 text-white" style={{ insetInlineEnd: 12 }}>
            <X size={18} aria-hidden />
          </button>
        </div>
      ) : null}

      <CommandPalette />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] px-3 py-2.5 backdrop-blur md:px-6">
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => setMobileNav(true)} aria-label="القائمة"
              className="touch flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--text-muted)]">
              <Menu size={17} aria-hidden />
            </button>

            <div className="hidden shrink-0 lg:block">
              <div className="whitespace-nowrap text-[12px] font-semibold text-[var(--text)]">{me.firm || 'مكتب محمد حمزة مهدي'}</div>
              <div className="whitespace-nowrap text-[10.5px] text-[var(--text-muted)]">{todayLine()}</div>
            </div>

            <div className="mx-auto w-full min-w-0 max-w-xl flex-1"><GlobalSearch /></div>

            <div className="flex items-center gap-1.5">
              <Link href="/notifications" aria-label="التنبيهات" className="touch relative flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                <Bell size={17} aria-hidden />
                {unread ? (
                  <span className="absolute -top-1.5 rounded-full bg-[var(--danger)] px-1.5 text-[10px] font-bold text-white" style={{ insetInlineEnd: -4 }}>
                    {arNum(unread)}
                  </span>
                ) : unreadFailed ? (
                  <span
                    title="تعذّر تحميل عدّاد التنبيهات — العدد مش معروف دلوقتي"
                    className="absolute -top-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-1.5 text-[10px] font-bold text-[var(--text-muted)]"
                    style={{ insetInlineEnd: -4 }}
                  >
                    ؟
                  </span>
                ) : null}
              </Link>
              <IconButton label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'} icon={theme === 'dark' ? Sun : Moon}
                tipAlign="end" tipSide="bottom" variant="secondary" className="touch h-11 w-11 md:h-10 md:w-10" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
            </div>
          </div>
        </header>
        {/* Every route change re-mounts this wrapper, so the screen fades in instead
            of snapping. The reduced-motion guard turns it off for anyone who asked. */}
        {openAccessOn ? (
          <div
            className="w-full border-b px-4 py-3 md:px-6"
            style={{
              borderColor: 'var(--danger)',
              borderInlineStart: '3px solid var(--accent)',
              background: '#3a1518',
              color: '#ffeceb',
            }}
          >
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] font-bold leading-relaxed">
                الوصول المفتوح مفتوح دلوقتي بدور «{openAccessRole}»: أي شخص على الإنترنت معاه اللينك بيدخل المكتب
                من غير اسم مستخدم ولا كلمة مرور. اقفله حالًا إلا لو فيه سبب واضح لتركه.
              </p>
              <button
                type="button"
                className="btn shrink-0 text-[13px]"
                style={{ background: '#f0dcae', color: '#2a1a06' }}
                disabled={stopping}
                onClick={stopOpenAccess}
              >
                {stopping ? 'جارٍ الإيقاف…' : 'أوقف الوصول المفتوح حالًا'}
              </button>
            </div>
          </div>
        ) : null}
        <Ambient />
        <main className="relative z-[1] flex-1 p-3 pb-[96px] md:p-6 md:pb-6">
          {/* تحذير القفل قبل الخروج: بيظهر بس لما الباقي من الجلسة أقل من ١٠ دقايق.
              الجلسة الطويلة (٣٠ يوم) مش المفروض ترعب صاحبها بتحذير كل شوية. */}
          {idleLeft !== null && idleLeft < 10 ? (
            <div className="mb-3 rounded-[var(--radius)] border px-3 py-2 text-[12.5px]"
              style={{ borderColor: 'var(--warning-border)', background: 'var(--warning-bg)', color: 'var(--warning)' }}>
              الجلسة هتقفل بعد {counted(idleLeft, MINUTE_FORMS)} من غير نشاط. احفظ اللي بتعمله.
            </div>
          ) : null}
          <div key={pathname} className="page-enter">
            {children}
          </div>
        </main>
        <Toaster />
      </div>
    </div>
  );
}
