'use client';

import { useState } from 'react';
import { api, ApiError, errorText } from '@/lib/api';
import { STATUS_LABEL } from '@/lib/format';

// Archive and restore. The API refuses an unfinished case (400), and refuses open
// work (409) with `blockers` and a single `forceable` flag for the whole refusal:
// a hard blocker (an upcoming hearing, an open deadline) is never overridden, so
// the force control must not appear at all — a button that promises something the
// server refuses is worse than no button. Only a forceable refusal (open tasks)
// shows the override with a written reason.
export function CaseArchive({ caseId, status, onDone }: { caseId: string; status: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<string[]>([]);
  // Absent means the server did not say it can be overridden, so it cannot be.
  const [forceable, setForceable] = useState(false);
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
      const res = await api<{ ok: boolean; archived?: boolean; blockers?: string[]; forceable?: boolean }>(`/cases/${caseId}/archive`, { method: 'POST', body });
      setOk('تمت أرشفة القضية.');
      setBlockers([]);
      setForce(false);
      setReason('');
      if (res?.blockers?.length) setBlockers(res.blockers);
      setForceable(res?.forceable === true);
      onDone();
    } catch (e) {
      if (e instanceof ApiError) {
        const list = (e.body?.blockers ?? []) as string[];
        setBlockers(Array.isArray(list) ? list : []);
        setForceable(e.body?.forceable === true);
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
      // Restore takes no body: it puts back the status the case had before it was
      // archived, and the server clears `archiveReason` on the way back.
      const res = await api<{ ok?: boolean; status?: string | null }>(`/cases/${caseId}/restore`, { method: 'POST', body: {} });
      // Restore puts back the status the case had before it was archived; the
      // server says which one, and a fixed word here would be a guess.
      const restored = res?.status ? STATUS_LABEL[res.status] ?? null : null;
      setOk(restored ? `تم استرجاع القضية إلى «${restored}».` : 'تم استرجاع القضية.');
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
      <div className="border-b border-[var(--border)] px-4 py-3">
        <h2 className="h-title">{archived ? 'استرجاع القضية' : 'أرشفة القضية'}</h2>
      </div>
      <div className="card-pad space-y-3">
        {ok ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-3 py-2 text-sm text-ok">{ok}</div> : null}
        {/* رفض الأرشفة (409) جاي بموانعه: سطر 409 العام في ar.errors بيقول
            «تعارض مع بيانات مسجلة — راجع وأعد المحاولة»، وده مش اللي حصل. الصندوق
            الكهرماني تحت بيقول السبب الحقيقي، فالسطر العام بيتشال عشان الرسالتين
            ما يتناقضوش على نفس الكارت. */}
        {error && blockers.length === 0 ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}

        {blockers.length > 0 ? (
          <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-sm text-[var(--warning-ink)]">
            <div className="font-semibold">فيه شغل مفتوح مانع الأرشفة:</div>
            <ul className="mt-1 list-inside list-disc text-xs">
              {blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
            <p className="mt-2 text-xs">
              {forceable
                ? 'الموانع دي بتتجاوز بأرشفة قسرية مع سبب مكتوب.'
                : 'الموانع دي مش بتتجاوز — لازم تتقفل الأول، وبعدها الأرشفة تبقى عادية.'}
            </p>
          </div>
        ) : null}

        <p className="muted text-xs">
          {archived
            ? 'القضية مؤرشفة. يُعيد الاسترجاع حالتها السابقة للأرشفة.'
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
            {forceable || force ? (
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
