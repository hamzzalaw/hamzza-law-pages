'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClientCreateForm } from '@/components/CreateForms';

export default function NewClientPage() {
  const router = useRouter();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="kicker">موكل جديد</div>
          <h1 className="display mt-2 text-[28px] sm:text-[34px]">تسجيل موكل</h1>
          <p className="muted mt-1">رقم الملف بيتولد تلقائيًا من الخادم.</p>
        </div>
        <Link href="/clients" className="btn-ghost">كل الموكلين</Link>
      </div>
      <div className="card card-pad">
        <ClientCreateForm onDone={(id) => router.push(`/clients/view?id=${id}`)} />
      </div>
    </div>
  );
}
