'use client';

import { useCallback, useState } from 'react';
import { api } from '@/lib/api';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, SearchInput, Skeleton } from '@/components';
import { ScreenHeader } from './components/screen-header';
import { ReferralModal } from './components/referral-modal';
import { useResource } from '@/features/ui/use-resource';
import { num } from '@/features/ui/format';

type Office = {
  id: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  experts: Array<{ id: string; name: string; phone?: string | null }>;
};

export function ExpertsScreen() {
  const load = useCallback(async () => {
    const res = await api<{ items: Office[] }>('/experts');
    return res.items ?? [];
  }, []);
  const { data, error, loading, reload } = useResource(load, []);
  const [q, setQ] = useState('');
  const [referring, setReferring] = useState(false);

  const offices = (data ?? []).filter((o) => {
    const needle = q.trim();
    if (!needle) return true;
    return [o.name, o.address, ...o.experts.map((e) => e.name)].filter(Boolean).some((v) => String(v).includes(needle));
  });

  const totalExperts = (data ?? []).reduce((sum, o) => sum + o.experts.length, 0);

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader
        eyebrow="الخبراء"
        title="مكاتب الخبراء والمأموريات"
        hint={`${num(data?.length ?? 0)} مكتب · ${num(totalExperts)} خبير. الإحالة بتتم من صفحة القضية عشان المأمورية تتفتح على القضية نفسها.`}
        primary={
          <Button variant="gold" onClick={() => setReferring(true)}>
            إحالة قضية لخبير
          </Button>
        }
        secondary={
          <Button variant="ghost" onClick={() => reload()} loading={loading}>
            تحديث
          </Button>
        }
      />

      <div className="max-w-[420px]">
        <SearchInput value={q} onChange={setQ} placeholder="ابحث باسم المكتب أو الخبير" />
      </div>

      {error ? <ErrorState hint={error} onRetry={reload} /> : null}

      <ReferralModal open={referring} onClose={() => setReferring(false)} offices={data ?? []} onDone={() => reload()} />

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Card>
            <Skeleton h={80} />
          </Card>
          <Card>
            <Skeleton h={80} />
          </Card>
        </div>
      ) : offices.length === 0 ? (
        <Card>
          <EmptyState
            title={data?.length ? 'مفيش مكتب مطابق' : 'مفيش مكاتب خبراء مسجلة'}
            hint={data?.length ? 'جرّب بحث أوسع.' : 'المكاتب بتتسجل من إعدادات المكتب، وبعدها بتظهر هنا للإحالة.'}
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {offices.map((office) => (
            <Card key={office.id}>
              <CardHeader
                title={office.name}
                subtitle={office.address ?? undefined}
                action={<Badge tone="gold">{num(office.experts.length)} خبير</Badge>}
              />
              <div className="mt-2 flex flex-col gap-1.5">
                {office.experts.length === 0 ? (
                  <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    مفيش خبراء مسجلين على المكتب ده.
                  </span>
                ) : (
                  office.experts.map((expert) => (
                    <div key={expert.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="font-semibold">{expert.name}</span>
                      {expert.phone ? (
                        <span dir="ltr" className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                          {expert.phone}
                        </span>
                      ) : null}
                    </div>
                  ))
                )}
                {office.phone ? (
                  <span dir="ltr" className="mt-1 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    {office.phone}
                  </span>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
