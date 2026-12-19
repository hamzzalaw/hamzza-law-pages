'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/admin/users', label: 'المستخدمون' },
  { href: '/admin/roles', label: 'الأدوار والصلاحيات' },
  { href: '/admin/audit', label: 'سجل الحركات' },
  { href: '/admin/devices', label: 'الجلسات' },
  { href: '/admin/access', label: 'إعدادات الوصول' },
  { href: '/admin/branches', label: 'الفروع' },
  { href: '/admin/holidays', label: 'العطلات' },
];

export function AdminTabs() {
  const pathname = usePathname();
  return (
    <div className="flex flex-wrap gap-2">
      {TABS.map((t) => {
        // Longest matching href wins, so /admin/users/deleted does not also light
        // up «المستخدمون».
        const active = pathname === t.href || (pathname.startsWith(`${t.href}/`) && !TABS.some((o) => o.href !== t.href && pathname.startsWith(`${o.href}/`)));
        return (
          <Link key={t.href} href={t.href} className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${active ? 'bg-navy text-white' : 'bg-white text-[var(--text)] ring-1 ring-slate-200 hover:bg-[var(--surface-sunken)]'}`}>
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
