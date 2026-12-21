'use client';

// الصفحة القديمة للنسخ الاحتياطي. الشغالة هي `/admin/backup` (نفس مكوّن
// `BackupScreen` اللي في `features/backup`). الرابط القديم كان لسه في القائمة
// الرئيسية، فالمستخدم بيفتح شاشة بترفض. القائمة اتصلحت، والصفحة دي بتحوّل بدل
// ما تفضل نسخة تانية بتكدب.
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Spinner } from '@/components/ui';

export default function OldBackupsPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/admin/backup');
  }, [router]);
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner label="بنوديك على شاشة النسخ الاحتياطي…" />
    </div>
  );
}
