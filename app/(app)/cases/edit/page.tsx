'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Spinner } from '@/components/ui';
import { CaseEditForm } from '@/components/CaseEditForm';

function Inner() {
  const sp = useSearchParams();
  const id = sp.get('id') ?? '';
  if (!id) return <div className="card card-pad text-sm text-danger">لم تُحدَّد قضية.</div>;
  return <CaseEditForm caseId={id} />;
}

export default function CaseEditPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <Inner />
    </Suspense>
  );
}
