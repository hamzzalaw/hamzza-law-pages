'use client';

import { useAuth } from './auth';

export function ThemeToggle() {
  const { theme, setTheme } = useAuth();
  return (
    <button type="button" className="theme-toggle" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
      <span>{theme === 'dark' ? '☀' : '☾'}</span>
      <span>{theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
    </button>
  );
}
