'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { DocumentSign } from '@/components/DocumentSign';
import { SignatureRequests } from '@/components/SignatureRequests';
import { Empty, Spinner } from '@/components/ui';

function SignInner() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const name = params.get('name') ?? 'مستند.pdf';

  if (!id) {
    return <Empty>افتح الصفحة من زر «توقيع» على مستند في الأرشيف.</Empty>;
  }

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">المستندات</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">توقيع إلكتروني</h1>
        <p className="muted mt-1">{name}</p>
      </header>
      <div className="flex flex-wrap gap-2 text-xs">
        <Link href="/documents" className="btn-ghost">
          ← رجوع للأرشيف
        </Link>
      </div>
      <DocumentSign documentId={id} documentName={name} />
      <SignatureRequests documentId={id} />
    </div>
  );
}

export default function SignPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <SignInner />
    </Suspense>
  );
}
