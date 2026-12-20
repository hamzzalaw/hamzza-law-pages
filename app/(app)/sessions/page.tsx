'use client';

import { Suspense } from 'react';
import { SessionsScreen } from '@/features/sessions/SessionsScreen';
import { LoadingRows } from '@/features/ui/kit';

// الجلسات: الشاشة في src/features/sessions، والصفحة دي بتلفّها في الشل بس.
// الـSuspense مطلوب عشان الشاشة بتقرا `caseId` من الـURL.
export default function SessionsPage() {
  return (
    <Suspense fallback={<LoadingRows rows={6} />}>
      <SessionsScreen />
    </Suspense>
  );
}
