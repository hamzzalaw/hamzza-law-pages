'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import s from './ui.module.css';

// The admin screens in this branch carry their own tab strip so the new screens
// (المراسلة، النسخ الاحتياطي، إعدادات الوصول، العطلات) are reachable from every
// one of them. The shared components/AdminTabs.tsx is owned by the shell work.
export const ADMIN_TABS = [
  { href: '/admin/users', label: 'المستخدمون' },
  { href: '/admin/roles', label: 'الأدوار والصلاحيات' },
  { href: '/admin/access', label: 'إعدادات الوصول' },
  { href: '/admin/branches', label: 'الفروع' },
  { href: '/admin/holidays', label: 'العطلات' },
  { href: '/admin/categories', label: 'تصنيفات القضايا' },
  { href: '/admin/audit', label: 'سجل النشاط' },
  { href: '/admin/channels', label: 'المراسلة' },
  { href: '/admin/backup', label: 'النسخ الاحتياطي' },
  { href: '/admin/devices', label: 'جلسات الدخول' },
];

export function AdminNav() {
  const pathname = usePathname();
  const active = useRef<HTMLAnchorElement | null>(null);

  // The strip scrolls sideways on a phone and the active tab is often off
  // screen: bring it into view so the visitor sees where they are.
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pathname]);

  return (
    <nav className={`${s.scrollX} ${s.navFade}`} aria-label="أقسام الإدارة">
      <div className={s.chips} style={{ flexWrap: 'nowrap', paddingBottom: 2 }}>
        {ADMIN_TABS.map((t) => {
          const on = pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <Link
              key={t.href}
              href={t.href}
              ref={on ? active : undefined}
              aria-current={on ? 'page' : undefined}
              className={on ? s.chipOn : s.chip}
              style={{ textDecoration: 'none', whiteSpace: 'nowrap' }}
            >
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
