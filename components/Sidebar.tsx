'use client';

// القائمة الجانبية: مجموعات واضحة، حالة نشاط ظاهرة، وقابلة للطي مع تلميحات.
// الأيقونات كلها Lucide. مفيش قسم هنا مش موجود فعلًا كشاشة في التطبيق.
import { BrandMark } from './BrandMark';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Home, CalendarDays, ListChecks, Bell, Briefcase, Users, FileText, UserCheck, AlarmClock, Flag, Gavel, PauseCircle, Bookmark, Wallet, BarChart3, Settings, Upload, PanelRightClose, PanelRightOpen, LogOut, ShieldCheck, ChevronDown, DatabaseBackup, Mail, ScrollText, KeyRound, Smartphone } from 'lucide-react';
import { useAuth } from '@/components/auth';

import { arNum } from '@/lib/ar';
import { ar } from '../src/i18n/ar.ts';
import { can as canPerm } from '@/lib/permissions';

export const NAV_GROUPS: { title: string; items: { href: string; label: string; icon: React.ElementType; adminOnly?: boolean; perm?: string; badge?: 'unread' }[] }[] = [
  {
    title: 'العمل اليومي',
    items: [
      { href: '/', label: 'الرئيسية', icon: Home },
      { href: '/calendar', label: 'الأجندة المركزية', icon: CalendarDays },
      { href: '/tasks', label: 'المهام', icon: ListChecks },
      { href: '/sessions', label: 'الجلسات', icon: Gavel },
      { href: '/notifications', label: 'التنبيهات', icon: Bell, badge: 'unread' },
    ],
  },
  {
    title: 'القضايا والموكلون',
    items: [
      { href: '/cases', label: 'جميع القضايا', icon: Briefcase },
      { href: '/clients', label: 'الموكلون', icon: Users },
      { href: '/powers', label: 'التوكيلات', icon: ScrollText },
      { href: '/documents', label: 'المستندات', icon: FileText },
      { href: '/experts', label: 'الخبراء', icon: UserCheck },
      { href: '/appeals', label: 'الطعون', icon: Flag },
    ],
  },
  {
    title: 'المواعيد والمتابعة',
    items: [
      { href: '/deadlines', label: 'المواعيد القانونية', icon: AlarmClock },
      { href: '/bookmarks/view?kind=appeal', label: 'مواعيد الطعون', icon: Flag },
      { href: '/bookmarks/view?kind=reserved', label: 'محجوز للحكم', icon: Gavel },
      { href: '/bookmarks/view?kind=suspended', label: 'القضايا الموقوفة', icon: PauseCircle },
      { href: '/bookmarks', label: 'العلامات المرجعية', icon: Bookmark },
    ],
  },
  {
    title: 'المالية والتقارير',
    items: [
      { href: '/finance', label: 'المالية', icon: Wallet },
      { href: '/reports', label: 'التقارير', icon: BarChart3 },
    ],
  },
  {
    title: 'الإدارة',
    items: [
      // كل بند بيظهر بصلاحيته، مش بدور واحد: موظف عنده `settings:manage` بس
      // لازم يشوف إعدادات الوصول والأجهزة والنسخ، وميشوفش المستخدمين.
      { href: '/admin/users', label: 'المستخدمون والصلاحيات', icon: Settings, adminOnly: true, perm: 'user:manage' },
      { href: '/admin/access', label: 'إعدادات الوصول', icon: KeyRound, adminOnly: true, perm: 'settings:manage' },
      { href: '/admin/devices', label: 'الأجهزة', icon: Smartphone, adminOnly: true, perm: 'settings:manage' },
      { href: '/admin/backup', label: 'النسخ الاحتياطي', icon: DatabaseBackup, adminOnly: true, perm: 'settings:manage' },
      // سجل النشاط: الشاشة كانت موجودة وشغالة على `/admin/audit/` بس مش في
      // القائمة، فالمستخدم ماكانش يوصلها بالتنقّل. الصلاحية `audit:read`.
      { href: '/admin/audit', label: 'سجل النشاط', icon: ShieldCheck, adminOnly: true, perm: 'audit:read' },
      { href: '/admin/channels', label: 'إعدادات الإرسال', icon: Mail, adminOnly: true, perm: 'settings:manage' },
      { href: '/import', label: 'الاستيراد', icon: Upload },
    ],
  },
];

const ROLE_LABEL: Record<string, string> = ar.enum.role as Record<string, string>;

export function Sidebar({ unread, onNavigate, forceExpanded = false }: { unread: number | null; onNavigate?: () => void; forceExpanded?: boolean }) {
  const pathname = usePathname();
  const { me, logout } = useAuth();
  // الظهور بالصلاحية مش بالدور: «ADMIN» مش نفس حاجة «عنده settings:manage».
  const perms = me?.permissions ?? [];
  // `canPerm` بتتعامل مع `*` (المدير الكامل) — `perms.includes` كانت بتقفل المنيو
  // على حساب صلاحياته `["*"]`، فالراجل بيشوف قايمة فاضية.
  const can = (item: { adminOnly?: boolean; perm?: string }) => !item.adminOnly || (!!item.perm && canPerm(perms, item.perm));
  const [collapsed, setCollapsed] = useState(false);
  // كل مجموعة مطوية على عنوانها وعدّاد عناصرها، ومفيش مجموعة فاضية بتترسم.
  // اللي بتفتح لوحدها هي مجموعة الصفحة اللي إنت واقف عليها بس، وأي فتح أو قفل
  // بيدوي بيفضل محفوظ للمستخدم.
  const [userGroups, setUserGroups] = useState<Record<string, boolean> | null>(null);

  useEffect(() => {
    // على الشاشات الواسعة القائمة تفضل مفتوحة دايمًا: قائمة 76px بلا ليبلز
    // بتتقري كأنها ناقصة. الطي بيبدأ من 1024 وتحت بس.
    try {
      const stored = localStorage.getItem('hl_nav_collapsed') === '1';
      // درج الموبايل بيتفتح بالليبلز دايمًا: قائمة 76px جوّه الدرج بتخفي زرار الخروج.
      setCollapsed(!forceExpanded && stored && window.innerWidth < 1024);
    } catch {}
    try {
      const raw = localStorage.getItem('hl_nav_groups_v2');
      if (raw) setUserGroups(JSON.parse(raw) as Record<string, boolean>);
    } catch {}
  }, []);

  const activeGroup = useMemo(() => NAV_GROUPS.find((g) => g.items.some((i) => {
    const path = i.href.split('?')[0];
    return path === '/' ? pathname === '/' : pathname.startsWith(path);
  }))?.title, [pathname]);

  // مجموعة الصفحة الحالية بتتفتح كل ما تتنقّل، مهما كان المستخدم قفلها قبل كده.
  useEffect(() => {
    setUserGroups((cur) => {
      if (!cur || !activeGroup || !(activeGroup in cur)) return cur;
      const next = { ...cur };
      delete next[activeGroup];
      try { localStorage.setItem('hl_nav_groups_v2', JSON.stringify(next)); } catch {}
      return next;
    });
  }, [activeGroup]);

  const isOpen = (title: string) => {
    if (userGroups && title in userGroups) return userGroups[title];
    return title === activeGroup;
  };

  const toggleGroup = (title: string) => {
    const nowOpen = isOpen(title);
    setUserGroups((cur) => {
      const next = { ...(cur ?? {}), [title]: !nowOpen };
      try { localStorage.setItem('hl_nav_groups_v2', JSON.stringify(next)); } catch {}
      return next;
    });
  };
  const toggle = () => setCollapsed((v) => {
    try { localStorage.setItem('hl_nav_collapsed', v ? '0' : '1'); } catch {}
    return !v;
  });

  return (
    <div className="flex h-full flex-col bg-[var(--brand-navy)] text-white" style={{ width: collapsed ? 76 : 268 }}>
      <div className={`flex items-center gap-3 px-3 py-4 ${collapsed ? 'justify-center' : ''}`}>
        <BrandMark size={collapsed ? 40 : 46} />
        {!collapsed ? (
          <div className="min-w-0">
            <div className="truncate text-[14px] font-bold leading-tight">HAMZZA LAW</div>
            <div className="truncate text-[11px] text-white/55">{me?.firm || 'مكتب محمد حمزة مهدي'}</div>
          </div>
        ) : null}
      </div>

      <nav className={`flex-1 overflow-y-auto pb-3 ${collapsed ? 'px-2' : 'px-3'}`} aria-label="القائمة الرئيسية">
        {NAV_GROUPS.map((g) => {
          const items = g.items.filter(can);
          if (!items.length) return null;
          const isClosed = !collapsed && !isOpen(g.title);
          return (
            <div key={g.title} className="mb-2">
              {!collapsed ? (
                <button type="button" onClick={() => toggleGroup(g.title)} aria-expanded={!isClosed}
                  className={`mb-1 flex w-full items-center justify-between rounded-md px-2 py-2 text-[10.5px] font-bold tracking-wide hover:bg-white/10 hover:text-white ${isClosed ? 'text-white/55' : 'text-white/40'}`} style={{ minHeight: 44 }}>
                  <span>{g.title}</span>
                  <span className="flex items-center gap-1.5">
                    {isClosed ? <span className="shrink-0 whitespace-nowrap rounded-full bg-white/10 px-2 py-1 text-[10px] font-semibold leading-none text-white/60">{arNum(items.length)} عناصر</span> : null}
                    <ChevronDown size={14} aria-hidden className={isClosed ? '' : 'rotate-180'} style={{ transition: 'transform .15s' }} />
                  </span>
                </button>
              ) : <div className="mx-1 mb-1 h-px bg-white/10" />}
              {(collapsed || !isClosed) && items.map((item) => {
                const path = item.href.split('?')[0];
                const active = path === '/' ? pathname === '/' : pathname.startsWith(path);
                const badge = item.badge === 'unread' && unread ? unread : null;
                const link = (
                  <Link
                    href={item.href}
                    prefetch={false}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={`group relative flex items-center rounded-[10px] text-[12.5px] transition ${collapsed ? 'justify-center' : 'gap-2.5 px-2.5'} ${active ? 'bg-white/12 font-semibold text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
                    style={{ minHeight: 44 }}
                  >
                    {active ? <span className="absolute inset-y-1.5 rounded-full bg-[var(--brand-gold)]" style={{ insetInlineStart: 0, width: 3 }} aria-hidden /> : null}
                    <item.icon size={17} className={active ? 'text-[var(--brand-champagne)]' : 'text-white/55 group-hover:text-white/80'} aria-hidden />
                    {!collapsed ? <span className="flex-1 truncate">{item.label}</span> : null}
                    {!collapsed && badge ? (
                      <span className="rounded-full bg-[var(--brand-gold)] px-1.5 py-0.5 text-[10.5px] font-bold text-[var(--brand-navy-deep)]">{arNum(badge)}</span>
                    ) : null}
                    {collapsed && badge ? <span className="absolute top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--brand-gold)]" style={{ insetInlineEnd: 8 }} aria-hidden /> : null}
                    {collapsed ? (
                      <span role="tooltip" className="pointer-events-none absolute z-50 whitespace-nowrap rounded-md bg-[var(--brand-navy-deep)] px-2 py-1 text-[11px] text-white opacity-0 shadow-lg transition group-hover:opacity-100" style={{ insetInlineStart: '100%', marginInlineStart: 8 }}>
                        {item.label}
                      </span>
                    ) : null}
                  </Link>
                );
                return <div key={item.href} className="mb-0.5">{link}</div>;
              })}
            </div>
          );
        })}
      </nav>

      <div className={`border-t border-white/10 py-3 ${collapsed ? 'px-2' : 'px-3'}`}>
        {!collapsed ? (
          <div className="mb-2 rounded-[10px] bg-white/6 px-2.5 py-2">
            <div className="truncate text-[12px] font-semibold text-white">{me?.name}</div>
            <div className="mt-0.5 truncate text-[10.5px] text-white/55">{(me?.roles ?? []).map((r) => ROLE_LABEL[r] ?? r).join(' — ')}</div>
          </div>
        ) : null}
        <div className={`flex items-center ${collapsed ? 'flex-col gap-1' : 'gap-1.5'}`}>
          <Link href="/account/security" title="التحقق بخطوتين" aria-label="التحقق بخطوتين"
            className="flex h-11 w-11 items-center justify-center rounded-[10px] text-white/60 hover:bg-white/10 hover:text-white">
            <ShieldCheck size={17} aria-hidden />
          </Link>
          <button type="button" onClick={toggle} aria-label={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
            className="flex h-11 w-11 items-center justify-center rounded-[10px] text-white/60 hover:bg-white/10 hover:text-white">
            {collapsed ? <PanelRightOpen size={17} aria-hidden /> : <PanelRightClose size={17} aria-hidden />}
          </button>
          <button type="button" onClick={logout} aria-label="تسجيل الخروج" title="تسجيل الخروج"
            className={`flex h-11 items-center justify-center gap-1.5 rounded-[10px] text-white/60 hover:bg-white/10 hover:text-white ${collapsed ? 'w-11' : 'px-2.5 text-[12px]'}`}>
            <LogOut size={16} aria-hidden />
            {!collapsed ? 'خروج' : null}
          </button>
        </div>
      </div>
    </div>
  );
}
