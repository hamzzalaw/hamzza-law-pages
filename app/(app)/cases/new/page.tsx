'use client';

import Link from 'next/link';
import { CaseCreateForm } from '@/components/CreateForms';

export default function NewCasePage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="kicker">قضية جديدة</div>
          <h1 className="display mt-2 text-[28px] sm:text-[34px]">تسجيل قضية</h1>
          <p className="muted mt-1">الرقم والسنة والمحكمة والتصنيف هم مفتاح القضية، والتكرار بيتأكد قبل الحفظ.</p>
        </div>
        <Link href="/cases" className="btn-ghost">كل القضايا</Link>
      </div>
      <div className="card card-pad">
        <CaseCreateForm />
      </div>
    </div>
  );
}
