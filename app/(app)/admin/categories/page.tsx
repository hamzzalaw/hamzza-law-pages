'use client';

import { AdminNav } from '@/features/ui/admin-nav';
import { CategoriesScreen } from '@/features/case-categories/CategoriesScreen';

// تصنيفات القضايا: شاشة إدارية، فبتشيل شريط تبويبات الإدارة زي باقي شاشات الأدمن.
export default function AdminCategoriesPage() {
  return (
    <>
      <AdminNav />
      <CategoriesScreen />
    </>
  );
}
