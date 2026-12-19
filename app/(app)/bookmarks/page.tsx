'use client';

// The bookmark index: the eight bookmarks with the server's own counts, so the sidebar
// names have a page behind them and the number on the index cannot drift from the list.
//
// GET /api/bookmarks/counts returns one case count per bookmark key
// (today, tomorrow, experts, reserved, suspended, appeal, needs-action, stale, missed,
// archive). These are cases, not rows: a case can hold two appeal deadlines and it still
// counts once here, so the label says قضية and never بند.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { Empty, Spinner } from '@/components/ui';

type Counts = Record<string, number>;

const ITEMS: Array<{ kind: string; label: string; hint: string }> = [
  { kind: 'missed', label: 'جلسات بلا نتيجة', hint: 'جلسة مضت ولم يُسجَّل قرارها' },
  { kind: 'appeal', label: 'مواعيد الطعون', hint: 'مواعيد محسوبة وعليها إجراء' },
  { kind: 'needs-action', label: 'قضايا تحتاج إجراء', hint: 'القضية مستنية خطوة من المكتب' },
  { kind: 'experts', label: 'قضايا الخبراء', hint: 'مأموريات وتقارير الخبراء' },
  { kind: 'reserved', label: 'محجوزة للحكم', hint: 'محجوزة للنطق بالحكم' },
  { kind: 'suspended', label: 'القضايا الموقوفة', hint: 'وقف بسبب أو مدة أو تعجيل' },
  { kind: 'stale', label: 'قضايا لم تُحدَّث', hint: 'من غير حركة من 30 يوم' },
  { kind: 'archive', label: 'الأرشيف', hint: 'قضايا منتهية ومؤرشفة' },
];

export default function BookmarksIndexPage() {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setCounts(await api<Counts>('/bookmarks/counts'));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="h-title">العلامات المرجعية</h1>
        <p className="text-sm text-[var(--text)]/60">كل علامة بعدد قضاياها من السيرفر.</p>
      </div>

      {loading ? <Spinner label="جارٍ تحميل الأعداد…" /> : null}
      {error ? <Empty>{error}</Empty> : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map((item) => {
          const count = counts ? counts[item.kind] : undefined;
          return (
            <Link key={item.kind} href={`/bookmarks/view?kind=${item.kind}`} className="card card-pad block transition hover:shadow-md">
              <div className="muted">{item.label}</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[var(--text)]">{typeof count === 'number' ? count : '—'}</span>
                {typeof count === 'number' ? <span className="text-xs text-[var(--text)]/50">قضية</span> : null}
              </div>
              <div className="mt-1 text-xs text-[var(--text)]/45">{item.hint}</div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
