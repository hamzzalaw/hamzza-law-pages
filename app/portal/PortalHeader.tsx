'use client';

// هيدر البوابة: اسم المكتب، «بوابة الموكل»، وزرار خروج.
// مفيش أي تنقّل مكتب هنا — الموكل مالوش وصول لشاشات الإدارة من البوابة.

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getPortalToken, portalApi, setPortalToken } from '@/lib/portal-api';
import s from './portal.module.css';

export function PortalHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    setHasSession(Boolean(getPortalToken()));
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
        <button type="button" className={s.logout} onClick={logout}>
          خروج
        </button>
      ) : null}
    </header>
  );
}
