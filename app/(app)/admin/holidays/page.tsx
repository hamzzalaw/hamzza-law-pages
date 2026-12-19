'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { d } from '@/lib/format';
import { Empty, Flash, Spinner } from '@/components/ui';
import { AdminTabs } from '@/components/AdminTabs';

// The office's working calendar. The rule the screen has to make obvious is
// asymmetric: a confirmed holiday moves a deadline, an estimated one never does.
// A deadline that rolled on a guess would give a lawyer a day that does not
// exist, so the screen warns about guesses and only ever confirms real ones.
type Holiday = {
  date: string;
  nameAr: string;
  confidence: 'DECREE' | 'COMPUTED' | 'ESTIMATED' | 'NOT_ANNOUNCED';
  status: 'CONFIRMED' | 'PROPOSED' | string;
  sourceRef?: string | null;
  proposedAt?: string | null;
  confirmedAt?: string | null;
  noteAr?: string | null;
};

type Year = {
  days?: Holiday[];
  total?: number;
  confirmed?: number;
  proposed?: number;
  byConfidence?: Record<string, number>;
};

const CONFIDENCE: Record<string, { label: string; className: string }> = {
  DECREE: { label: 'بقرار جمهوري', className: 'bg-emerald-50 text-ok border-emerald-200' },
  COMPUTED: { label: 'محسوب (عيد القيامة)', className: 'bg-sky-50 text-sky-800 border-sky-200' },
  ESTIMATED: { label: 'تقديري — محتاج تأكيد', className: 'bg-amber-50 text-amber-900 border-amber-300' },
  NOT_ANNOUNCED: { label: 'لسه ما اتعلنش', className: 'bg-[var(--surface-sunken)] text-[var(--text)] border-[var(--border)]' },
};

export default function HolidaysPage() {
  const [year, setYear] = useState(new Date().getFullYear() + 1);
  const [data, setData] = useState<Year | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDate, setConfirmDate] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<Year>(`/holidays?year=${year}`);
      setData(res);
    } catch (e) {
      setError(errorText(e));
      setData(null);
    }
  }, [year]);

  useEffect(() => {
    load();
  }, [load]);

  async function confirm(day: Holiday) {
    setBusy(day.date);
    setError(null);
    setOk(null);
    try {
      const res = await api<{ confirmed?: string[]; notFound?: string[] }>('/holidays/confirm', {
        body: { dates: [day.date] },
      });
      const n = res?.confirmed?.length ?? 0;
      setOk(
        n > 0
          ? `اتأكد «${day.nameAr}» في ${d(`${day.date}T12:00:00`)}. المواعيد اللي بتقع عليه هتتأجل بعد كده.`
          : 'هذا اليوم غير موجود في القائمة، فلم يُؤكَّد.',
      );
      setConfirmDate(null);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function clearProposals() {
    setBusy('clear');
    setError(null);
    setOk(null);
    try {
      await api(`/holidays/proposed?year=${year}`, { method: 'DELETE' });
      setOk('اتمسحت المقترحات. الأيام المؤكدة ما اتلمستش.');
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const items = data?.days ?? [];
  const proposed = items.filter((h) => h.status !== 'CONFIRMED');
  const _confirmed = items.filter((h) => h.status === 'CONFIRMED');

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">العطلات الرسمية</h1>
        <p className="muted mt-1">
          العطلة المؤكدة بتحرّك المواعيد القانونية. العطلة التقديرية بتنبه بس، ومش بتحرّك أي ميعاد — لأن الميعاد اللي بيتحرك على تقدير ممكن يدّي
          المحامي يوم مش موجود.
        </p>
      </header>

      <AdminTabs />
      <Flash ok={ok} error={error} />

      <div className="card card-pad flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="label">السنة</span>
          <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[year - 1, year, year + 1, year + 2].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full border border-[var(--border)] px-3 py-1 font-semibold text-[var(--text)]">الإجمالي {data?.total ?? '—'}</span>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-semibold text-ok">مؤكد {data?.confirmed ?? '—'}</span>
          <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 font-semibold text-amber-900">محتاج تأكيد {data?.proposed ?? '—'}</span>
        </div>
        {proposed.length > 0 ? (
          <button type="button" className="btn-err" disabled={busy === 'clear'} onClick={clearProposals}>
            {busy === 'clear' ? '…' : 'امسح المقترحات'}
          </button>
        ) : null}
      </div>

      {!data && !error ? <Spinner label="جارٍ تحميل أيام السنة…" /> : null}
      {data && items.length === 0 ? <Empty>لا توجد أيام مسجلة لهذه السنة.</Empty> : null}

      {items.length > 0 ? (
        <div className="card table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>اليوم</th>
                <th>المناسبة</th>
                <th>المصدر</th>
                <th>الحالة</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((h) => {
                const c = CONFIDENCE[h.confidence] ?? { label: h.confidence, className: 'bg-[var(--surface-sunken)] text-[var(--text)] border-[var(--border)]' };
                const isConfirmed = h.status === 'CONFIRMED';
                return (
                  <tr key={h.date} className={isConfirmed ? '' : 'bg-amber-50/30'}>
                    <td className="whitespace-nowrap font-semibold text-[var(--text)]">{d(`${h.date}T12:00:00`)}</td>
                    <td>
                      <div className="font-semibold">{h.nameAr}</div>
                      {h.noteAr ? <div className="text-xs text-[var(--text-muted)]">{h.noteAr}</div> : null}
                    </td>
                    <td className="text-xs text-[var(--text-muted)]">{h.sourceRef ?? '—'}</td>
                    <td className="whitespace-nowrap">
                      <span className={`rounded border px-2 py-0.5 text-xs ${c.className}`}>{c.label}</span>
                      {isConfirmed ? <span className="ms-2 text-xs text-ok">مؤكد{h.confirmedAt ? ` — ${d(h.confirmedAt)}` : ''}</span> : null}
                    </td>
                    <td className="whitespace-nowrap text-end">
                      {isConfirmed ? (
                        <span className="text-xs text-[var(--text-subtle)]">—</span>
                      ) : confirmDate === h.date ? (
                        <span className="flex items-center justify-end gap-2">
                          <button type="button" className="btn-err" disabled={busy === h.date} onClick={() => confirm(h)}>
                            {busy === h.date ? '…' : 'أكّد اليوم'}
                          </button>
                          <button type="button" className="text-xs text-[var(--text-muted)]" onClick={() => setConfirmDate(null)}>
                            إلغاء
                          </button>
                        </span>
                      ) : (
                        <button type="button" className="btn-ghost" onClick={() => setConfirmDate(h.date)}>
                          تأكيد
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      <p className="text-xs text-[var(--text)]/50">
        التأكيد يوم واحد في المرة، وبحد أقصى خمسة أيام في الطلب — لا تأكيد للسنة كلها بضغطة، لأن كل يوم يُؤكَّد بعد إعلانه الرسمي.
      </p>
    </div>
  );
}
