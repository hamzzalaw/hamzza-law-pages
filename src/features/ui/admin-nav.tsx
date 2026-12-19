'use client';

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
  { href: '/admin/audit', label: 'سجل النشاط' },
  { href: '/admin/channels', label: 'المراسلة' },
  { href: '/admin/backup', label: 'النسخ الاحتياطي' },
  { href: '/admin/devices', label: 'جلسات الدخول' },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className={s.scrollX} aria-label="أقسام الإدارة">
      <div className={s.chips} style={{ flexWrap: 'nowrap', paddingBottom: 2 }}>
        {ADMIN_TABS.map((t) => {
          const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? 'page' : undefined}
              className={active ? s.chipOn : s.chip}
              style={{ textDecoration: 'none' }}
            >
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
