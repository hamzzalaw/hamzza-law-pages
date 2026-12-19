// The sidebar menu. Add a screen by adding a line here: the shell renders the
// list and hides the admin-only entries from non-admins.
//
// `href` is relative to the base path, so it stays correct on GitHub Pages.

export type NavItem = {
  href: string;
  label: string;
  /** A single glyph; the shell renders it in a fixed-width column. */
  icon: string;
  /** Only shown to accounts with the ADMIN role. */
  adminOnly?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'الرئيسية', icon: '⌂' },
  { href: '/calendar', label: 'الأجندة المركزية', icon: '▤' },
  { href: '/cases', label: 'جميع القضايا', icon: '§' },
  { href: '/clients', label: 'الموكلون', icon: '☰' },
  { href: '/documents', label: 'المستندات', icon: '▤' },
  { href: '/notifications', label: 'التنبيهات', icon: '◔' },
  { href: '/tasks', label: 'المهام', icon: '✓' },
  { href: '/finance', label: 'المالية', icon: '₪' },
  { href: '/reports', label: 'التقارير', icon: '▦' },
  { href: '/import', label: 'الاستيراد', icon: '⇪' },
  { href: '/admin/users', label: 'الإدارة', icon: '⚙', adminOnly: true },
];
