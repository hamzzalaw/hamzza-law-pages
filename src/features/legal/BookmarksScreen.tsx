'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Badge, Card, EmptyState, ErrorState, Skeleton } from '@/components';
import { ScreenHeader } from './components/screen-header';
import { useResource } from '@/features/ui/use-resource';
import { num } from '@/features/ui/format';

// GET /api/bookmarks/counts returns one count per bookmark key.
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

export function BookmarksScreen() {
  const load = useCallback(async () => api<Record<string, number>>('/bookmarks/counts'), []);
  const { data, error, loading, reload } = useResource(load, []);
  const counts = data ?? {};

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader
        eyebrow="العلامات المرجعية"
        title="القضايا المعلّمة"
        hint="ثمانية اختصارات للقضايا اللي المكتب بيرجع لها كل أسبوع. الأرقام من الخادم لحظة الفتح."
      />

      {error ? <ErrorState hint={error} onRetry={reload} /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {ITEMS.map((item) => {
          const value = counts[item.kind];
          return (
            <Link key={item.kind} href={`/bookmarks/view?kind=${item.kind}`} className="no-underline">
              <Card className="h-full transition-[transform,border-color] duration-200 hover:-translate-y-0.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[13px] font-bold" style={{ color: 'var(--text)' }}>
                    {item.label}
                  </span>
                  {loading ? (
                    <Skeleton h={22} w={38} />
                  ) : (
                    <Badge tone={value ? 'gold' : 'neutral'}>{num(value ?? 0)}</Badge>
                  )}
                </div>
                <p className="mt-1 text-[11.5px] leading-6" style={{ color: 'var(--text-muted)' }}>
                  {item.hint}
                </p>
              </Card>
            </Link>
          );
        })}
      </div>

      {!loading && Object.keys(counts).length === 0 ? (
        <Card>
          <EmptyState title="مفيش علامات مسجلة" hint="العلامات بتتحسب من حالة القضايا نفسها — أول ما تتحرك قضية هتظهر هنا." />
        </Card>
      ) : null}
    </div>
  );
}
