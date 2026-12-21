'use client';

// هيدر البوابة: اسم المكتب، «بوابة الموكل»، وزرار خروج.
// مفيش أي تنقّل مكتب هنا — الموكل مالوش وصول لشاشات الإدارة من البوابة.

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { getPortalToken, portalApi, setPortalToken } from '@/lib/portal-api';
import s from './portal.module.css';

export function PortalHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [hasSession, setHasSession] = useState(false);
  // التنقّل بيتبني من اللي المكتب شاركه فعلاً: مفيش لينك لقسم مقفول.
  // `null` = لسه مش عارفين (أو فشل الطلب): بنعرض الأقسام كلها بدل ما نبلع
  // الفشل ونشيل لينكات المستخدم محتاجها. الشاشة نفسها بتشرح لو القسم مقفول.
  const [features, setFeatures] = useState<{ casesEnabled?: boolean; messagesEnabled?: boolean; invoicesEnabled?: boolean } | null>(null);
  const [navFailed, setNavFailed] = useState(false);

  useEffect(() => {
    const token = getPortalToken();
    setHasSession(Boolean(token));
    if (!token) {
      setFeatures(null);
      return;
    }
    let alive = true;
    portalApi<{ features?: { casesEnabled?: boolean; messagesEnabled?: boolean; invoicesEnabled?: boolean } }>('/portal/me')
      .then((me) => {
        if (alive) setFeatures(me.features ?? {});
      })
      .catch(() => {
        if (!alive) return;
        // الفشل بيتسجّل: بنعرض الأقسام كلها، وبنقول إن ده احتياطي مش قرار.
        setNavFailed(true);
        setFeatures(null);
      });
    return () => {
      alive = false;
    };
  }, [pathname]);

  const logout = async () => {
    try {
      await portalApi('/portal/logout', { method: 'POST' });
    } catch {
      // الخروج المحلي مش محتاج موافقة الخادم: بنمسح التوكن في كل الأحوال.
    }
    setPortalToken(null);
    router.replace('/portal/');
  };

  return (
    <header className={s.header}>
      <div className={s.brand}>
        <span className={s.mark} aria-hidden="true">
          ح
        </span>
        <div>
          <div className={s.name}>HAMZZA LAW</div>
          <div className={s.sub}>بوابة الموكل</div>
        </div>
      </div>
      {hasSession ? (
        <div className={s.headerRight}>
          <nav className={s.nav} aria-label="أقسام البوابة">
            {features === null || features.casesEnabled ? (
              <Link href="/portal/cases" className={pathname.startsWith('/portal/cases') ? s.navOn : s.navLink}>
                قضاياي
              </Link>
            ) : null}
            {features === null || features.messagesEnabled ? (
              <Link href="/portal/messages" className={pathname.startsWith('/portal/messages') ? s.navOn : s.navLink}>
                رسائلي
              </Link>
            ) : null}
            {features === null || features.invoicesEnabled ? (
              <Link href="/portal/invoices" className={pathname.startsWith('/portal/invoices') ? s.navOn : s.navLink}>
                فواتيري
              </Link>
            ) : null}
          </nav>
          {navFailed ? <span className={s.navWarn}>الأقسام كلها معروضة — تعذّر تحميل اللي المكتب شاركه.</span> : null}
          <button type="button" className={s.logout} onClick={logout}>
            خروج
          </button>
        </div>
      ) : null}
    </header>
  );
}
