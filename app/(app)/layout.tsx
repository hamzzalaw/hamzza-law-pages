'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth';
import { ThemeToggle } from '@/components/ThemeToggle';
import { asset } from '@/lib/base';
import { Spinner } from '@/components/ui';
import { useEffect } from 'react';
import { NAV_ITEMS } from '@/lib/nav';
import { roleLabel } from '@/lib/roles';
import { SITE } from '@/lib/site';

function NavLinks() {
  const pathname = usePathname();
  const { me } = useAuth();
  const isAdmin = (me?.roles ?? []).includes('ADMIN');
  return (
    <>
      {NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin).map((item) => {
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm transition hover:bg-white/10 hover:text-white ${active ? 'bg-white/15 text-white' : 'text-white/80'}`}
          >
            <span className="flex items-center gap-2">
              <span className="w-4 text-center text-white/50">{item.icon}</span>
              {item.label}
            </span>
          </Link>
        );
      })}
    </>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !me) router.replace('/login');
  }, [loading, me, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="جارٍ التحقق من الجلسة…" />
      </div>
    );
  }
  if (!me) return null;

  return (
    <div className="min-h-screen md:flex">
      <aside className="w-full shrink-0 bg-navy text-white md:sticky md:top-0 md:h-screen md:w-64 md:overflow-y-auto">
        <div className="flex items-center gap-3 px-4 py-4">
          <img src={asset('/mark.png')} alt={SITE.name} width={42} height={42} className="shrink-0 rounded-full" />
          <div>
            <div className="font-bold leading-tight">{SITE.name}</div>
            <div className="text-xs text-white/50">{me.firm || SITE.firmFallback}</div>
          </div>
        </div>
        <nav className="hidden px-2 pb-4 md:block">
          <NavLinks />
        </nav>
        <details className="mx-3 mb-3 rounded-lg bg-white/5 md:hidden">
          <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-white">القائمة</summary>
          <div className="px-1 pb-2">
            <NavLinks />
            <div className="mt-2 border-t border-white/10 px-2 pt-2 text-xs text-white/60">
              <ThemeToggle />
              <div className="font-semibold text-white">{me.name}</div>
              <div className="mt-0.5">{me.roles.map(roleLabel).join(' · ')}</div>
              <button onClick={logout} className="mt-2 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/20">تسجيل الخروج</button>
            </div>
          </div>
        </details>
        <div className="hidden border-t border-white/10 px-4 py-4 text-xs text-white/60 md:block">
          <ThemeToggle />
          <div className="font-semibold text-white">{me.name}</div>
          <div className="mt-0.5">{me.roles.map(roleLabel).join(' · ')}</div>
          <button onClick={logout} className="mt-3 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/20">تسجيل الخروج</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}
