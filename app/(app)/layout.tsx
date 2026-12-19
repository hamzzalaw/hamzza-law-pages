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
import { apiSafe, getToken } from '@/lib/api';
import { arNum } from '@/lib/ar';
import { Spinner } from '@/components/ui';
import { Badge, IconButton } from '@/components/ds';
import { CommandPalette } from '@/components/CommandPalette';
import { Toaster } from '@/components/Toast';

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'مدير المكتب', LAWYER: 'محامي', SECRETARY: 'موظف إداري', ACCOUNTANT: 'محاسب',
};

function todayLine(): string {
  return new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date());
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, logout, theme, setTheme } = useAuth();
  // الوقت الباقي قبل قفل الجلسة، من /auth/me.session.idleMinutesRemaining.
  const idleLeft = typeof me?.session?.idleMinutesRemaining === 'number' ? me.session.idleMinutesRemaining : null;
  // الباب المفتوح: بانر ثابت فوق كل الشاشات طول ما هو مفتوح، وبيختفي أول ما يتقفل.
  const openAccess = me?.session?.openAccess ?? null;
  const openAccessOn = openAccess?.enabled === true;
  const openAccessRole = openAccess?.role === 'LAWYER' ? 'محامي' : 'أدمن';
  const router = useRouter();
  const pathname = usePathname();
  const [unread, setUnread] = useState<number | null>(null);
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    if (!loading && !me) router.replace('/login');
  }, [loading, me, router]);

  useEffect(() => {
    let alive = true;
    apiSafe<{ unread?: number }>('/notifications').then((res) => {
      if (alive && typeof res?.unread === 'number') setUnread(res.unread);
    });
    return () => { alive = false; };
  }, [pathname]);

  useEffect(() => { setMobileNav(false); }, [pathname]);

  // مفيش رسم للشل قبل ما الحارس يحسم: تحميل → شاشة انتظار، مش مكتب. ومن غير
  // توكن مفيش مكتب أصلًا، حتى لو فيه مستخدم في الذاكرة.
  if (loading) {
    return <div className="flex min-h-screen items-center justify-center"><Spinner label="جارٍ التحقق من الجلسة…" /></div>;
  }
  if (!me || !getToken()) return null;

  return (
    <div className="min-h-screen md:flex">
      {/* سطح المكتب */}
      <aside className="hidden shrink-0 md:sticky md:top-0 md:block md:h-screen">
        <Sidebar unread={unread} />
      </aside>

      {/* الموبايل */}
      {mobileNav ? (
        <div className="fixed inset-0 z-[90] md:hidden" role="presentation">
          <div className="absolute inset-0 bg-[var(--surface-overlay)]" onClick={() => setMobileNav(false)} />
          <div className="absolute inset-y-0" style={{ insetInlineStart: 0 }}>
            <Sidebar unread={unread} onNavigate={() => setMobileNav(false)} />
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
              className="touch flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--text-muted)] md:h-9 md:w-9">
              <Menu size={17} aria-hidden />
            </button>

            <div className="hidden shrink-0 lg:block">
              <div className="whitespace-nowrap text-[12px] font-semibold text-[var(--text)]">{me.firm || 'مكتب محمد حمزة مهدي'}</div>
              <div className="whitespace-nowrap text-[10.5px] text-[var(--text-muted)]">{todayLine()}</div>
            </div>

            <div className="mx-auto w-full min-w-0 max-w-xl flex-1"><GlobalSearch /></div>

            <div className="flex items-center gap-1.5">
              <Link href="/notifications" aria-label="التنبيهات" className="touch relative flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] md:h-9 md:w-9">
                <Bell size={17} aria-hidden />
                {unread ? (
                  <span className="absolute -top-1.5 rounded-full bg-[var(--danger)] px-1.5 text-[10px] font-bold text-white" style={{ insetInlineEnd: -4 }}>
                    {arNum(unread)}
                  </span>
                ) : null}
              </Link>
              <IconButton label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'} icon={theme === 'dark' ? Sun : Moon}
                variant="secondary" className="touch h-11 w-11 md:h-10 md:w-10" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
            </div>
          </div>
        </header>
        {/* Every route change re-mounts this wrapper, so the screen fades in instead
            of snapping. The reduced-motion guard turns it off for anyone who asked. */}
        {openAccessOn ? (
          <div className="mx-3 mt-3 rounded-[var(--radius)] border px-3 py-2 text-[12.5px] font-semibold md:mx-6"
            style={{ borderColor: 'var(--warning-border)', background: 'var(--warning-bg)', color: 'var(--warning)' }}>
            الباب مفتوح — أي حد معاه اللينك داخل كـ{openAccessRole} على المكتب. اقفله من إعدادات الوصول أول ما تخلص.
          </div>
        ) : null}
        <main className="flex-1 p-3 md:p-6">
          {/* تحذير القفل قبل الخروج: بيظهر بس لما الباقي من الجلسة أقل من ١٠ دقايق.
              الجلسة الطويلة (٣٠ يوم) مش المفروض ترعب صاحبها بتحذير كل شوية. */}
          {idleLeft !== null && idleLeft < 10 ? (
            <div className="mb-3 rounded-[var(--radius)] border px-3 py-2 text-[12.5px]"
              style={{ borderColor: 'var(--warning-border)', background: 'var(--warning-bg)', color: 'var(--warning)' }}>
              الجلسة هتقفل بعد {arNum(idleLeft)} دقيقة من غير نشاط. احفظ اللي بتعمله.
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
