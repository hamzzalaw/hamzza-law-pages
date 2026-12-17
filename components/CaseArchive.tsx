'use client';

import { useState } from 'react';
import { api, ApiError, errorText } from '@/lib/api';

// Archive and restore. The API refuses an unfinished case (400), refuses open
// work (409 with the blockers that stopped it), and then needs force + reason.
export function CaseArchive({ caseId, status, onDone }: { caseId: string; status: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [force, setForce] = useState(false);
  const [reason, setReason] = useState('');
  const [ok, setOk] = useState<string | null>(null);
  const archived = status === 'ARCHIVED';

  async function archive(withForce: boolean) {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const body: any = {};
      if (withForce) {
        body.force = true;
        body.reason = reason.trim();
      } else if (reason.trim()) {
        body.reason = reason.trim();
      }
      const res = await api<{ ok: boolean; archived?: boolean; blockers?: string[] }>(`/cases/${caseId}/archive`, { method: 'POST', body });
      setOk('تمت أرشفة القضية.');
      setBlockers([]);
      setForce(false);
      setReason('');
      if (res?.blockers?.length) setBlockers(res.blockers);
      onDone();
    } catch (e) {
      if (e instanceof ApiError) {
        const list = (e.body?.blockers ?? []) as string[];
        setBlockers(Array.isArray(list) ? list : []);
        setError(errorText(e));
      } else {
        setError(errorText(e));
      }
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      await api(`/cases/${caseId}/restore`, { method: 'POST', body: reason.trim() ? { reason: reason.trim() } : {} });
      setOk('تم استرجاع القضية إلى «منتهية».');
      setReason('');
      onDone();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="border-b border-slate-100 px-4 py-3">
        <h2 className="h-title">{archived ? 'استرجاع القضية' : 'أرشفة القضية'}</h2>
      </div>
      <div className="card-pad space-y-3">
        {ok ? <div className="rounded-lg border border-ok/30 bg-emerald-50 px-3 py-2 text-sm text-ok">{ok}</div> : null}
        {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-3 py-2 text-sm text-danger">{error}</div> : null}

        {blockers.length > 0 ? (
          <div className="rounded-lg border border-amber/40 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <div className="font-semibold">فيه شغل مفتوح مانع الأرشفة:</div>
            <ul className="mt-1 list-inside list-disc text-xs">
              {blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className="muted text-xs">
          {archived
            ? 'القضية مؤرشفة. الاسترجاع بيرجّعها «منتهية».'
            : 'الأرشفة متاحة للقضايا المنتهية أو الصادر فيها حكم. لو فيه جلسات قادمة أو مهام مفتوحة لازم تأكّد مع ذكر السبب.'}
        </p>

        <label className="block text-xs">
          <span className="muted">السبب (مطلوب عند التأكيد رغم الموانع)</span>
          <input className="input mt-1" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: تمت التسوية مع الخصم" />
        </label>

        {archived ? (
          <button type="button" className="btn-gold" disabled={busy} onClick={restore}>
            {busy ? 'جارٍ الاسترجاع…' : 'استرجاع القضية'}
          </button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => archive(false)}>
              {busy && !force ? 'جارٍ…' : 'أرشفة'}
            </button>
            {blockers.length > 0 || force ? (
              <>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />
                  أرشف رغم الموانع
                </label>
                <button type="button" className="btn-gold" disabled={busy || !force || !reason.trim()} onClick={() => archive(true)}>
                  {busy && force ? 'جارٍ…' : 'تأكيد الأرشفة بالسبب'}
                </button>
              </>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
