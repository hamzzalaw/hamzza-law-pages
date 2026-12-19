'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { AdminNav } from '@/features/ui/admin-nav';
import { Card, EmptyState, LoadingRows, Notice, PageHeader, Pill, StatCard, styles as s } from '@/features/ui/kit';
import { dateYMD, longDate, monthLabel, num } from '@/features/ui/format';
import { listOf, useResource } from '@/features/ui/use-resource';

type Holiday = {
  id?: string;
  date: string;
  nameAr?: string | null;
  name?: string | null;
  title?: string | null;
  status?: string | null;
  confidence?: string | null;
};

const CONFIDENCE: Record<string, { label: string; tone: 'ok' | 'warn' | 'muted' }> = {
  DECREE: { label: 'بمرسوم رسمي', tone: 'ok' },
  ESTIMATED: { label: 'تقديري', tone: 'warn' },
  NOT_ANNOUNCED: { label: 'لسه مش معلن', tone: 'muted' },
};

function holidayName(h: Holiday): string {
  return h.nameAr ?? h.name ?? h.title ?? 'عطلة رسمية';
}

export function HolidaysScreen() {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [autoMoved, setAutoMoved] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api<unknown>(`/holidays?year=${year}`);
    const rows = listOf<Holiday>(res);
    if (rows.length > 0) return rows;
    // The office calendar also exposes the days still waiting for a decision.
    const proposed = await api<unknown>(`/holidays/proposed?year=${year}`).catch(() => null);
    return listOf<Holiday>(proposed);
  }, [year]);

  const { data, error, loading, reload } = useResource(load, [year]);
  const rows = data ?? [];

  // A fresh office has next year's list before this year's; if this year is
  // empty, show the year that actually has data instead of an empty page.
  useEffect(() => {
    if (loading || autoMoved) return;
    if (rows.length === 0) {
      setAutoMoved(true);
      setYear(thisYear + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, rows.length]);

  const byMonth = useMemo(() => {
    const map = new Map<number, Holiday[]>();
    for (const h of rows.slice().sort((a, b) => (a.date < b.date ? -1 : 1))) {
      const month = Number(String(h.date).slice(5, 7));
      const bucket = map.get(month) ?? [];
      bucket.push(h);
      map.set(month, bucket);
    }
    return Array.from(map.entries());
  }, [rows]);

  const counts = useMemo(
    () => ({
      confirmed: rows.filter((h) => h.status === 'CONFIRMED').length,
      proposed: rows.filter((h) => h.status !== 'CONFIRMED').length,
      estimated: rows.filter((h) => h.confidence && h.confidence !== 'DECREE').length,
    }),
    [rows],
  );

  async function confirmDay(h: Holiday) {
    setBusy(h.date);
    setActionError(null);
    setOk(null);
    try {
      const res = await api<{ confirmed?: string[]; notFound?: string[] }>('/holidays/confirm', {
        method: 'POST',
        body: { dates: [h.date] },
      });
      if (res?.confirmed?.length) setOk(`اتأكدت ${holidayName(h)} — ${dateYMD(h.date)}.`);
      else setOk('الخادم مقبلش التأكيد. حدّث الصفحة وشوف الحالة.');
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={s.page}>
      <PageHeader
        kicker="الإدارة"
        title="العطلات الرسمية"
        subtitle="الأيام اللي بتوقف حساب المواعيد القانونية. اليوم اللي لسه متأكدش مش بيأثر على أي ميعاد."
      />
      <AdminNav />

      {error ? (
        <Notice tone="error" action={<button type="button" className={s.btnGhost} onClick={() => reload()}>إعادة المحاولة</button>}>
          {error}
        </Notice>
      ) : null}
      {actionError ? <Notice tone="error">{actionError}</Notice> : null}
      {ok ? <Notice tone="ok">{ok}</Notice> : null}

      <div className={s.row}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--muted)' }}>السنة</span>
        {[thisYear, thisYear + 1, thisYear + 2].map((y) => (
          <button key={y} type="button" className={year === y ? s.chipOn : s.chip} aria-pressed={year === y} onClick={() => setYear(y)}>
            {y}
          </button>
        ))}
      </div>

      <div className={s.statGrid}>
        <StatCard label="أيام مسجلة" value={loading ? '…' : num(rows.length)} hint={`في سنة ${year}`} tone="navy" icon="▤" />
        <StatCard label="مؤكدة" value={loading ? '…' : num(counts.confirmed)} hint="بتوقف المواعيد" tone="ok" icon="✓" />
        <StatCard label="مقترحة" value={loading ? '…' : num(counts.proposed)} hint="مستنية تأكيد المكتب" tone="gold" icon="◔" />
        <StatCard label="تقديرية" value={loading ? '…' : num(counts.estimated)} hint="مبنية على توقّع، مش مرسوم" tone="warn" icon="!" />
      </div>

      <Card title={`عطلات ${year}`} bodyless aside={<span className={s.statHint}>{loading ? 'جارٍ التحميل…' : `${num(rows.length)} يوم`}</span>}>
        {loading ? (
          <LoadingRows rows={3} />
        ) : rows.length === 0 ? (
          <EmptyState icon="▤" title={`مفيش عطلات مسجلة لسنة ${year}`} body="جرّب سنة تانية من فوق. العطلات بتيجي من قايمة رسمية معتمدة على المكتب." />
        ) : (
          <div>
            {byMonth.map(([month, list]) => (
              <div key={month}>
                <div style={{ padding: '10px 18px', background: 'var(--soft)', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>
                  {monthLabel(year, month)}
                </div>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {list.map((h) => {
                    const conf = CONFIDENCE[h.confidence ?? ''] ?? null;
                    const confirmed = h.status === 'CONFIRMED';
                    return (
                      <li key={h.id ?? h.date} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '12px 18px', borderBottom: '1px solid var(--line)' }}>
                        <span className={s.num} style={{ flex: '0 0 auto', fontSize: 13, fontWeight: 700, minWidth: 92 }}>
                          {dateYMD(h.date)}
                        </span>
                        <span style={{ flex: 1, minWidth: 140, fontSize: 13.5, fontWeight: 600 }}>{holidayName(h)}</span>
                        <div className={s.row} style={{ gap: 6 }}>
                          <Pill tone={confirmed ? 'ok' : 'gold'} dot>
                            {confirmed ? 'مؤكد' : 'مقترح'}
                          </Pill>
                          {conf ? <Pill tone={conf.tone}>{conf.label}</Pill> : null}
                        </div>
                        {confirmed ? (
                          <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{longDate(h.date)}</span>
                        ) : (
                          <button type="button" className={s.btnGhost} style={{ minHeight: 38, padding: '0 12px', fontSize: 12.5 }} disabled={busy === h.date} onClick={() => confirmDay(h)}>
                            {busy === h.date ? '…' : 'تأكيد اليوم'}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Notice tone="info">
        التأكيد يوم بيوم مقصود: القايمة فيها أيام تقديرية، والتأكيد الجماعي بيحوّل التقدير ليقين من غير مراجعة. اليوم المؤكد بس هو اللي بيأثر على حساب الميعاد.
      </Notice>
    </div>
  );
}
