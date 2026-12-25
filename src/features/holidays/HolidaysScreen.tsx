'use client';

import { useCallback, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { AdminNav } from '@/features/ui/admin-nav';
import { Card, EmptyState, LoadingRows, Notice, PageHeader, Pill, StatCard, styles as s } from '@/features/ui/kit';
import { dateYMD, longDate, monthLabel, num } from '@/features/ui/format';
import { errorMessage, useResource } from '@/features/ui/use-resource';
import { DAY_FORMS, counted } from '@/lib/ar';

// Two routes, two envelopes, on purpose: the calendar answers with `days` and the
// proposal list with `items`. Both carry `nameAr` only.
type Holiday = {
  id?: string;
  date: string;
  nameAr?: string | null;
  recurring?: boolean;
  confidence?: string | null;
  status?: string | null;
  noteAr?: string | null;
  sourceRef?: string | null;
  proposedAt?: string | null;
  confirmedAt?: string | null;
};

type Envelope = { days?: Holiday[]; items?: Holiday[] };

const CONFIDENCE: Record<string, { label: string; tone: 'ok' | 'warn' | 'muted' }> = {
  DECREE: { label: 'بمرسوم', tone: 'ok' },
  COMPUTED: { label: 'محسوب فلكيًا', tone: 'warn' },
  ESTIMATED: { label: 'تقديري', tone: 'warn' },
  NOT_ANNOUNCED: { label: 'لسه مش معلن', tone: 'muted' },
};

// The server refuses more than five dates in one confirm request.
const CONFIRM_CHUNK = 5;

function unwrap(res: Envelope | Holiday[] | null): Holiday[] {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.days)) return res.days;
  if (Array.isArray(res.items)) return res.items;
  return [];
}

export function HolidaysScreen() {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear + 1);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    // الرسمية أساس الشاشة: لو فشلت، الشاشة كلها خطأ. المقترحة إضافة: لو فشلت
    // وحدها، بنعرض الرسمية كاملة مع لافتة بتقول إيه الناقص بالظبط.
    const calendar = await api<Envelope>(`/holidays?year=${year}`);
    const days = unwrap(calendar);
    // رد ٢٠٠ من غير قايمة أيام مش «٠ يوم مسجّل» — ده «مش معروف».
    const daysKnown = Array.isArray(calendar) || Array.isArray((calendar as Envelope | null)?.days);
    let items: Holiday[] = [];
    let proposedFailed = false;
    try {
      items = unwrap(await api<Envelope>(`/holidays/proposed?year=${year}`));
    } catch {
      proposedFailed = true;
    }
    const seen = new Set(days.map((d) => d.date));
    return { rows: [...days, ...items.filter((i) => !seen.has(i.date))], proposedFailed, daysKnown };
  }, [year]);

  const { data, error, loading, reload } = useResource(load, [year]);
  const rows = data?.rows ?? [];
  const daysKnown = data?.daysKnown === true;
  const proposedFailed = data?.proposedFailed ?? false;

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
      estimated: rows.filter((h) => h.confidence === 'ESTIMATED' || h.confidence === 'COMPUTED' || h.confidence === 'NOT_ANNOUNCED').length,
    }),
    [rows],
  );

  async function confirmDates(dates: string[], label: string) {
    if (dates.length === 0) return;
    setBusy(label);
    setActionError(null);
    setOk(null);
    const confirmed: string[] = [];
    const notFound: string[] = [];
    try {
      for (let i = 0; i < dates.length; i += CONFIRM_CHUNK) {
        const chunk = dates.slice(i, i + CONFIRM_CHUNK);
        const res = await api<{ confirmed?: string[]; notFound?: string[] }>('/holidays/confirm', {
          method: 'POST',
          body: { dates: chunk },
        });
        confirmed.push(...(res?.confirmed ?? []));
        notFound.push(...(res?.notFound ?? []));
      }
      const parts = [`اتأكد ${counted(confirmed.length, DAY_FORMS)}`];
      if (notFound.length)
        parts.push(`${counted(notFound.length, DAY_FORMS)} الخادم مردش عليه: ${notFound.map((d) => dateYMD(d)).join('، ')}`);
      setOk(`${parts.join(' — ')}.`);
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const proposedDates = rows.filter((h) => h.status !== 'CONFIRMED').map((h) => h.date);

  return (
    <div className={s.page}>
      <PageHeader
        kicker="الإدارة"
        title="العطلات الرسمية"
        subtitle="الأيام اللي بتوقف حساب المواعيد القانونية. اليوم اللي لسه متأكدش مش بيأثر على أي ميعاد."
        actions={
          proposedDates.length > 0 ? (
            <button type="button" className={s.btnGold} disabled={busy !== null} onClick={() => confirmDates(proposedDates, 'all')}>
              {busy === 'all' ? 'جارٍ التأكيد…' : `تأكيد كل المقترح (${num(proposedDates.length)})`}
            </button>
          ) : null
        }
      />
      <AdminNav />

      {error ? (
        <Notice
          tone="error"
          action={
            <button type="button" className={s.btnGhost} onClick={() => reload()}>
              إعادة المحاولة
            </button>
          }
        >
          {error}
        </Notice>
      ) : null}
      {proposedFailed ? (
        <Notice tone="warn">العطلات المقترحة مش متاحة دلوقتي. الرسمية المعتمدة تحت كاملة — جرّب تحديث الصفحة بعد شوية.</Notice>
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

      <div className={s.statGrid} style={error ? { display: 'none' } : undefined}>
        <StatCard label="أيام مسجلة" value={loading ? '…' : !daysKnown ? '—' : num(rows.length)} hint={`في سنة ${year}`} tone="navy" />
        <StatCard label="مؤكدة" value={loading ? '…' : !daysKnown ? '—' : num(counts.confirmed)} hint="بتوقف المواعيد" tone="ok" />
        <StatCard label="مقترحة" value={loading ? '…' : !daysKnown ? '—' : num(counts.proposed)} hint="مستنية تأكيد المكتب" tone="gold" />
        <StatCard label="تقديرية أو محسوبة" value={loading ? '…' : num(counts.estimated)} hint="مش مرسوم — محتاجة تأكيد" tone="warn" />
      </div>

      <div style={error ? { display: 'none' } : undefined}>
        <Card
          title={`عطلات ${year}`}
          bodyless
          aside={<span className={s.statHint}>{loading ? 'جارٍ التحميل…' : `${counted(rows.length, DAY_FORMS)}`}</span>}
        >
          {loading ? (
            <LoadingRows rows={3} />
          ) : error ? null : rows.length === 0 ? (
            <EmptyState
              title={`مفيش عطلات مسجلة لسنة ${year}`}
              body="جرّب سنة تانية من فوق — القايمة بتتنزّل من المصدر الرسمي المعتمد على المكتب."
            />
          ) : (
            <div>
              {byMonth.map(([month, list]) => (
                <div key={month}>
                  <div
                    style={{
                      padding: '10px 18px',
                      background: 'var(--surface-sunken)',
                      borderTop: '1px solid var(--line)',
                      borderBottom: '1px solid var(--line)',
                      fontSize: 12,
                      fontWeight: 700,
                      color: 'var(--muted)',
                    }}
                  >
                    {monthLabel(year, month)}
                  </div>
                  <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                    {list.map((h) => {
                      const conf = CONFIDENCE[h.confidence ?? ''] ?? null;
                      const confirmed = h.status === 'CONFIRMED';
                      return (
                        <li
                          key={h.id ?? h.date}
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'flex-start',
                            gap: 12,
                            padding: '12px 18px',
                            borderBottom: '1px solid var(--line)',
                          }}
                        >
                          <span className={s.num} style={{ flex: '0 0 auto', fontSize: 13, fontWeight: 700, minWidth: 92 }}>
                            {dateYMD(h.date)}
                          </span>
                          <div style={{ flex: 1, minWidth: 160, display: 'flex', flexDirection: 'column', gap: 3 }}>
                            <span style={{ fontSize: 13.5, fontWeight: 600 }}>{h.nameAr ?? 'عطلة رسمية'}</span>
                            {h.noteAr ? <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{h.noteAr}</span> : null}
                            <div className={s.row} style={{ gap: 6 }}>
                              {h.sourceRef ? (
                                <span style={{ fontSize: 10.5, color: 'var(--muted)' }}>المصدر: {h.sourceRef}</span>
                              ) : (
                                <span style={{ fontSize: 10.5, color: 'var(--muted)' }}>{longDate(h.date)}</span>
                              )}
                              {h.recurring ? <Pill tone="muted">بتتكرر سنويًا</Pill> : null}
                            </div>
                          </div>
                          <div className={s.row} style={{ gap: 6 }}>
                            <Pill tone={confirmed ? 'ok' : 'gold'} dot>
                              {confirmed ? 'مؤكد' : 'مقترح'}
                            </Pill>
                            {conf ? <Pill tone={conf.tone}>{conf.label}</Pill> : null}
                          </div>
                          {confirmed ? (
                            <span style={{ fontSize: 11.5, color: 'var(--muted)', minWidth: 60 }}>
                              {h.confirmedAt ? dateYMD(h.confirmedAt) : ''}
                            </span>
                          ) : (
                            <button
                              type="button"
                              className={s.btnGhost}
                              style={{ padding: '0 12px', fontSize: 12.5 }}
                              disabled={busy !== null}
                              onClick={() => confirmDates([h.date], h.date)}
                            >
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
      </div>

      <Notice tone="info">
        التأكيد بيتم يوم بيوم، والخادم بيقبل 5 تواريخ في الطلب الواحد — لو أكدت أكتر، الشاشة بتقسّمهم لطلبات متتالية وبتقولك كام تاريخ اترفض.
      </Notice>
      {error ? <span className={s.srOnly}>{errorMessage(error)}</span> : null}
    </div>
  );
}
