'use client';

// صفحة «المحذوفة» القديمة. بقى فيه مفتاح «اعرض الأرشيف» في قايمة القضايا،
// وطريقين لنفس الحاجة أسوأ من طريق واحد — فالصفحة دي بتحوّل على القايمة
// بالمفتاح مفتوح، عشان اللينكات القديمة المحفوظة تفضل شغالة.

import { Suspense, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Spinner } from '@/components/ui';

function BinRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/cases/?includeArchived=1');
  }, [router]);
  return <div className="card"><Spinner label="بنروح للقضايا المؤرشفة…" /></div>;
}

export default function CasesBinPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <BinRedirect />
    </Suspense>
  );
}
