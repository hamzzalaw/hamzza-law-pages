'use client';

// بوابة الموكل — مساحة منفصلة عن مساحة المكتب.
//
// الشكل هنا مقصود إنه مختلف: هيدر بسيط فيه اسم المكتب و«بوابة الموكل» وزرار
// خروج. مفيش سايدبار، مفيش توب بار موظف، ومفيش أي لينك بيوصل لشاشة إدارة.
// الموكل مش موظف: أي لينك مكتب هنا يبقى ثغرة مش غلطة تصميم.

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getPortalToken, portalApi, setPortalToken } from '@/lib/portal-api';
import s from './portal.module.css';

export default function PortalLayout({ children }: { children: React.ReactNode }) {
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
    <div className={s.shell}>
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
      <main className={s.main}>{children}</main>
      <footer className={s.footer}>مساحة الموكل — بتشوف فيها اللي المكتب شاركه معاك بس.</footer>
    </div>
  );
}
