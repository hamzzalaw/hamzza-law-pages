'use client';

import { useCallback, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Skeleton } from '@/components';
import { ScreenHeader } from './components/screen-header';
import { ReferralModal } from './components/referral-modal';
import { AddOfficeModal } from './components/add-office-modal';
import { ArchiveOfficeModal } from './components/archive-office-modal';
import { AddExpertModal } from './components/add-expert-modal';
import { useResource } from '@/features/ui/use-resource';
import { num } from '@/features/ui/format';

type Office = {
  id: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  // `archived` بترجع من الخادم على المكتب نفسه. الشاشة كانت بتستنتجها بمقارنة
  // قايمة `includeArchived` بقايمة النشط — استنتاج سليم بس هش: أي تغيير في
  // ترتيب النداءين أو حد أقصى للصفحة بيخلي مكتب مؤرشف يظهر كأنه شغال.
  archived?: boolean | null;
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

type OfficesView = OfficesPage & { archivedIds: string[] };

const PAGE_SIZE = 12;

export function ExpertsScreen() {
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [referring, setReferring] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [archiving, setArchiving] = useState<Office | null>(null);
  const [addingExpertTo, setAddingExpertTo] = useState<Office | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  // القايمة بتحجب المؤرشف افتراضيًا. الخادم مابيرجّعش علامة «مؤرشف» على الصف،
  // فبنعرفها بمقارنة قايمة `includeArchived=true` بالقايمة العادية: اللي موجود
  // في التانية ومش في الأولى = مؤرشف. ولو غلطت، الخادم بيرفض الاسترجاع برسالة
  // بتتعرض زي ما هي، فمفيش ضرر صامت.
  const load = useCallback(async () => {
    const qs = `limit=${PAGE_SIZE}&page=${page}`;
    const active = await api<OfficesPage>(`/experts/offices?${qs}`);
    const activeIds = new Set((active.items ?? []).map((o) => o.id));
    const res = showArchived ? await api<OfficesPage>(`/experts/offices?${qs}&includeArchived=true`) : active;
    return {
      items: res.items ?? [],
      page: res.page ?? page,
      limit: res.limit ?? PAGE_SIZE,
      total: res.total ?? 0,
      truncated: res.truncated === true,
      archivedIds: showArchived ? (res.items ?? []).filter((o) => !activeIds.has(o.id)).map((o) => o.id) : [],
    } as OfficesView;
  }, [page, showArchived]);
  const { data, error, loading, reload } = useResource(load, [page, showArchived]);

  const offices = data?.items ?? [];
  const isArchived = (o: Office) => o.archived === true || (data?.archivedIds ?? []).includes(o.id);
  // مفتاح ناقص ≠ صفر مكتب. «٠ مكتب مسجّل» ادعاء عن المكتب كله.
  const total = data?.total ?? null;
  const hasNext = data?.truncated === true;

  async function restore(office: Office) {
    try {
      await api(`/experts/offices/${office.id}/restore`, { body: {} });
      setFlash(`اتسترجع مكتب الخبراء «${office.name}».`);
      reload();
    } catch (e) {
      setFlash(null);
      setRestoreError(errorText(e));
    }
  }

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
            : `${total === null ? '—' : num(total)} مكتب مسجّل على المكتب. الإحالة بتتم من صفحة القضية عشان المأمورية تتفتح على القضية نفسها.`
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
            <Button
              variant="ghost"
              onClick={() => {
                setShowArchived((v) => !v);
                setPage(1);
              }}
            >
              {showArchived ? 'اخفي المؤرشف' : 'اعرض المؤرشف'}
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

      {restoreError ? (
        <Alert tone="danger" onClose={() => setRestoreError(null)}>
          {restoreError}
        </Alert>
      ) : null}

      {error ? <ErrorState hint={error} onRetry={reload} /> : null}

      <AddOfficeModal open={adding} onClose={() => setAdding(false)} onDone={added} />

      {addingExpertTo ? (
        <AddExpertModal
          open
          officeId={addingExpertTo.id}
          officeName={addingExpertTo.name}
          onClose={() => setAddingExpertTo(null)}
          onDone={(expertName) => {
            setFlash(`اتضاف الخبير «${expertName}» على «${addingExpertTo.name}».`);
            setAddingExpertTo(null);
            reload();
          }}
        />
      ) : null}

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
      ) : offices.length === 0 && !error ? (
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
                      {isArchived(office) ? (
                        <>
                          <Badge tone="neutral">مؤرشف</Badge>
                          <Button variant="ghost" onClick={() => restore(office)}>
                            استرجاع
                          </Button>
                        </>
                      ) : (
                        <Button variant="ghost" onClick={() => setArchiving(office)}>
                          أرشف
                        </Button>
                      )}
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
                  {isArchived(office) ? null : (
                    <div className="mt-1">
                      <Button variant="ghost" onClick={() => setAddingExpertTo(office)}>
                        إضافة خبير
                      </Button>
                    </div>
                  )}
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
                صفحة {num(page)} — {num(offices.length)} من {total === null ? '—' : num(total)} مكتب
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
