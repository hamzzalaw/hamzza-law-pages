'use client';

import { useCallback, useState } from 'react';
import { api } from '@/lib/api';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Skeleton } from '@/components';
import { ScreenHeader } from './components/screen-header';
import { ReferralModal } from './components/referral-modal';
import { AddOfficeModal } from './components/add-office-modal';
import { ArchiveOfficeModal } from './components/archive-office-modal';
import { useResource } from '@/features/ui/use-resource';
import { num } from '@/features/ui/format';

type Office = {
  id: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  experts: Array<{ id: string; name: string; phone?: string | null }>;
};

// عقد `/experts/offices`: items + page + limit + total + truncated.
// `truncated` معناها فيه صفحة بعد دي — الترقيم بيعتمد عليها، مش على `total`،
// لأن `total` بيرجع صفر لما الصفحة تطلع فاضية (اتقاس على الإنتاج).
type OfficesPage = {
  items: Office[];
  page: number;
  limit: number;
  total: number;
  truncated: boolean;
};

const PAGE_SIZE = 12;

export function ExpertsScreen() {
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [referring, setReferring] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [archiving, setArchiving] = useState<Office | null>(null);

  const load = useCallback(async () => {
    const res = await api<OfficesPage>(`/experts/offices?limit=${PAGE_SIZE}&page=${page}`);
    return {
      items: res.items ?? [],
      page: res.page ?? page,
      limit: res.limit ?? PAGE_SIZE,
      total: res.total ?? 0,
      truncated: res.truncated === true,
    };
  }, [page]);
  const { data, error, loading, reload } = useResource(load, [page]);

  const offices = data?.items ?? [];
  const total = data?.total ?? 0;
  const hasNext = data?.truncated === true;

  function added(name: string) {
    setAdding(false);
    setFlash(`اتضاف مكتب الخبراء «${name}».`);
    reload();
  }

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader
        eyebrow="الخبراء"
        title="مكاتب الخبراء والمأموريات"
        hint={
          loading
            ? 'بنحمّل مكاتب الخبراء…'
            : `${num(total)} مكتب مسجّل على المكتب. الإحالة بتتم من صفحة القضية عشان المأمورية تتفتح على القضية نفسها.`
        }
        primary={
          <Button variant="gold" onClick={() => setReferring(true)} disabled={offices.length === 0}>
            إحالة قضية لخبير
          </Button>
        }
        secondary={
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => setAdding(true)}>
              إضافة مكتب خبراء
            </Button>
            <Button variant="ghost" onClick={() => reload()} loading={loading}>
              تحديث
            </Button>
          </div>
        }
      />

      {flash ? (
        <Alert tone="success" onClose={() => setFlash(null)}>
          {flash}
        </Alert>
      ) : null}

      {error ? <ErrorState hint={error} onRetry={reload} /> : null}

      <AddOfficeModal open={adding} onClose={() => setAdding(false)} onDone={added} />

      {archiving ? (
        <ArchiveOfficeModal
          open
          officeId={archiving.id}
          officeName={archiving.name}
          onClose={() => setArchiving(null)}
          onDone={() => {
            setFlash(`اتأرشف مكتب الخبراء «${archiving.name}».`);
            setArchiving(null);
            reload();
          }}
        />
      ) : null}

      <ReferralModal
        open={referring}
        onClose={() => setReferring(false)}
        offices={offices}
        onDone={() => {
          setReferring(false);
          reload();
        }}
      />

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
            title={page > 1 ? 'مفيش مكاتب في الصفحة دي' : 'مفيش مكاتب خبراء مسجلة'}
            hint={page > 1 ? 'ارجع للصفحة اللي قبلها.' : 'سجّل أول مكتب خبراء من «إضافة مكتب خبراء»، وبعدها هيظهر هنا للإحالة.'}
            action={
              page > 1 ? (
                <Button variant="ghost" onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  الصفحة السابقة
                </Button>
              ) : (
                <Button variant="gold" onClick={() => setAdding(true)}>
                  إضافة مكتب خبراء
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            {offices.map((office) => (
              <Card key={office.id}>
                <CardHeader
                  title={office.name}
                  subtitle={office.address ?? undefined}
                  action={
                    <div className="flex items-center gap-1.5">
                      <Badge tone="gold">{num(office.experts.length)} خبير</Badge>
                      <Button variant="ghost" onClick={() => setArchiving(office)}>
                        أرشف
                      </Button>
                    </div>
                  }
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

          {page > 1 || hasNext ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="ghost" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1 || loading}>
                الصفحة السابقة
              </Button>
              <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                صفحة {num(page)} · {num(offices.length)} من {num(total)} مكتب
              </span>
              <Button variant="ghost" onClick={() => setPage((p) => p + 1)} disabled={!hasNext || loading}>
                الصفحة التالية
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
