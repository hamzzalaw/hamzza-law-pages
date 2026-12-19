'use client';

import Link from 'next/link';
import { ImportFlow } from '@/components/ImportFlow';

export default function ImportPage() {
  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الاستيراد</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">استيراد دفعة موكلين أو قضايا</h1>
        <p className="muted mt-1">نزّل القالب، واملأ الأعمدة، واستعرض المعاينة صفًا بصف، ثم نفّذ. لا تنفيذ قبل معاينة مؤكدة.</p>
      </header>
      <div className="flex flex-wrap gap-2 text-xs">
        <Link href="/clients" className="btn-ghost">الموكلون</Link>
        <Link href="/cases" className="btn-ghost">القضايا</Link>
      </div>
      <ImportFlow />
    </div>
  );
}
