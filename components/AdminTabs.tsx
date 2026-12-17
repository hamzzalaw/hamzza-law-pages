'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/admin/users', label: 'المستخدمون' },
  { href: '/admin/roles', label: 'الأدوار والصلاحيات' },
  { href: '/admin/audit', label: 'سجل الحركات' },
  { href: '/admin/devices', label: 'الجلسات' },
  { href: '/admin/branches', label: 'الفروع' },
];

export function AdminTabs() {
  const pathname = usePathname();
  return (
    <div className="flex flex-wrap gap-2">
      {TABS.map((t) => {
        const active = pathname.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${active ? 'bg-navy text-white' : 'bg-white text-navy ring-1 ring-slate-200 hover:bg-slate-50'}`}>
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
