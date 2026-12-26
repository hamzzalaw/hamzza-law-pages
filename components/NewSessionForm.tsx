'use client';

// «جلسة جديدة». الزرار مش بيتطفّي على نقص بيانات: زرار مطفّي من غير سبب =
// المستخدم بيدوس ومفيش أي حاجة بتحصل ومش عارف ليه. التحقق في submit ورسالته ظاهرة.
// POST /api/sessions writes the calendar event and the session in
// one transaction, takes `date` and `time` (not `startsAt`), and defaults the
// court, circuit and lawyer from the case. A clash is a 409 that writes nothing,
// so the retry after an override leaves exactly one hearing.
import { useCallback, useEffect, useRef, useState } from 'react';
import { dt } from '@/lib/format';
import { api, ApiError, errorText } from '@/lib/api';
import { DateField, TimeField } from '@/components/DateField';
import { LoadFailed } from '@/features/ui/kit';

type CaseChoice = { type: string; id: string; label: string; secondary?: string | null };

export function NewSessionForm({ onDone }: { onDone?: () => void }) {
  const [q, setQ] = useState('');
  const [options, setOptions] = useState<CaseChoice[]>([]);
  // فشل البحث كان بيبان «مفيش قضايا مطابقة».
  const [optionsFailed, setOptionsFailed] = useState(false);
  const [picked, setPicked] = useState<CaseChoice | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clash, setClash] = useState<string[] | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [ok, setOk] = useState<string | null>(null);
  const seq = useRef(0);

  const search = useCallback(async (term: string) => {
    const mySeq = ++seq.current;
    if (term.trim().length < 2) {
      setOptions([]);
      return;
    }
    try {
      const res = await api<{ choices?: CaseChoice[] }>(`/search?q=${encodeURIComponent(term.trim())}`);
      if (mySeq !== seq.current) return;
      setOptions((res.choices ?? []).filter((c) => c.type === 'case').slice(0, 6));
      setOptionsFailed(false);
    } catch {
      if (mySeq === seq.current) {
        setOptions([]);
        setOptionsFailed(true);
      }
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void search(q), 250);
    return () => clearTimeout(t);
  }, [q, search]);

  async function submit(e: React.FormEvent, withOverride = false) {
    e.preventDefault();
    setError(null);
    setOk(null);
    if (!picked) {
      setError('اختار القضية الأول.');
      return;
    }
    if (!date) {
      setError('اختار تاريخ الجلسة — من التقويم أو اكتبه زي 21/12/2026.');
      return;
    }
    if (!time) {
      setError('اختار وقت الجلسة.');
      return;
    }
    setBusy(true);
    try {
      const body: Record<string, unknown> = { caseId: picked.id, date, time };
      if (withOverride) {
        body.overrideConflict = true;
        body.overrideReason = overrideReason.trim();
      }
      const res = await api<{ sessionId: string; startsAt: string }>('/sessions', { method: 'POST', body });
      setOk(`اتسجلت الجلسة على القضية ${picked.label}.`);
      setPicked(null);
      setQ('');
      setOptions([]);
      setDate('');
      setClash(null);
      setOverrideReason('');
      onDone?.();
      return res;
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // The server's own sentence, plus the events it clashed with.
        const conflicts = (err.body?.conflicts ?? []) as Array<{ title?: string; startsAt?: string }>;
        setClash(conflicts.map((c) => [c.title, c.startsAt ? dt(c.startsAt) : null].filter(Boolean).join(' — ')));
        setError(errorText(err));
      } else {
        setError(errorText(err));
        setClash(null);
      }
    } finally {
      setBusy(false);
    }
  }

  // noValidate: التحقق بتاع المتصفح كان بيوقف الإرسال ويعرض فقاعته على حقل
  // مش في الشاشة، فالمستخدم بيدوس «تسجيل الجلسة» ومفيش أي حاجة بتحصل.
  return (
    <form noValidate onSubmit={(e) => submit(e)} className="card card-pad space-y-3">
      <h2 className="h-title">جلسة جديدة</h2>
      {ok ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-3 py-2 text-sm text-ok">{ok}</div> : null}
      {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}

      <div className="grid gap-3 md:grid-cols-3">
        <label className="block md:col-span-2">
          <span className="label">القضية *</span>
          {picked ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[color-mix(in_srgb,var(--brand-gold)_40%,transparent)] bg-[var(--warning-bg)] px-3 py-2 text-sm text-[var(--warning-ink)]">
              <span>
                <span className="font-semibold">قضية {picked.label}</span>
                {picked.secondary ? <span className="block text-xs">{picked.secondary}</span> : null}
              </span>
              <button type="button" className="text-xs text-gold hover:underline" onClick={() => setPicked(null)}>
                تغيير
              </button>
            </div>
          ) : (
            <>
              <input value={q} onChange={(e) => setQ(e.target.value)} className="input" placeholder="رقم القضية أو اسم الموكل…" />
              {error === 'اختار القضية الأول.' ? (
                <span role="alert" className="mt-1 block text-[11px] font-semibold text-danger">
                  كتبت «{q}» بس لسه مختارتش — دوس على القضية من القايمة تحت.
                </span>
              ) : null}
              {optionsFailed ? (
                <LoadFailed what="نتايج البحث عن القضايا" onRetry={() => void search(q)} />
              ) : options.length > 0 ? (
                <ul className="mt-1 space-y-1">
                  {options.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setPicked(c);
                          // رسالة «اختار القضية» بتتشال أول ما يختار فعلًا.
                          setError(null);
                          setOptions([]);
                        }}
                        className="block w-full rounded-lg border border-[var(--border)] px-2 py-1 text-start text-sm hover:bg-white/10"
                      >
                        <span className="font-semibold">قضية {c.label}</span>
                        {c.secondary ? <span className="muted block text-xs">{c.secondary}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </label>
        <label className="block">
          <span className="label">تاريخ الجلسة *</span>
          <DateField
            value={date}
            onChange={(v) => {
              setDate(v);
              setError(null);
            }}
            required
            label="تاريخ الجلسة"
          />
        </label>
        <label className="block">
          <span className="label">الوقت</span>
          <TimeField value={time} onChange={setTime} label="الوقت" />
        </label>
      </div>

      {clash ? (
        <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-sm text-[var(--warning-ink)]">
          <div className="font-semibold">فيه تعارض مع المواعيد دي:</div>
          <ul className="mt-1 list-inside list-disc text-xs">
            {clash.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
          <label className="mt-2 block">
            <span className="label">سبب تجاوز التعارض *</span>
            <input value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} className="input" />
          </label>
          <button
            type="button"
            className="btn-gold mt-2 text-xs"
            disabled={busy || !overrideReason.trim()}
            onClick={(e) => submit(e as unknown as React.FormEvent, true)}
          >
            {busy ? 'جارٍ التسجيل…' : 'سجّل رغم التعارض'}
          </button>
        </div>
      ) : (
                <button type="submit" className="btn-gold" disabled={busy}>
          {busy ? 'جارٍ التسجيل…' : 'تسجيل الجلسة'}
        </button>
      )}
    </form>
  );
}
