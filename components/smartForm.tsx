'use client';

// فورمات ذكية: تحقق لحظي برسائل عربية بتسمّي الحقل، حفظ مسودة تلقائي في
// المتصفح، وتحذير قبل الخروج من فورم فيه تعديلات مش محفوظة.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { LETTER_FORMS, NUMBER_FORMS, counted } from '@/lib/ar';

type Values = Record<string, string>;

export const rules = {
  required: (label: string) => (v: string) => (v.trim() ? null : `${label} مطلوب`),
  minLen: (label: string, n: number) => (v: string) => (!v.trim() || v.trim().length >= n ? null : `${label} لازم ${counted(n, LETTER_FORMS)} على الأقل`),
  digits: (label: string, n?: number) => (v: string) => {
    const t = v.trim();
    if (!t) return null;
    if (!/^\d+$/.test(t)) return `${label} أرقام فقط`;
    if (n && t.length !== n) return `${label} لازم ${counted(n, NUMBER_FORMS)}`;
    return null;
  },
  year: (label: string) => (v: string) => {
    const t = v.trim();
    if (!t) return null;
    if (!/^\d{4}$/.test(t)) return `${label} سنة من أربعة أرقام`;
    const y = Number(t);
    if (y < 1900 || y > 2100) return `${label} خارج المدى المتوقع`;
    return null;
  },
  email: (label: string) => (v: string) =>
    !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? null : `${label} مش بالشكل الصحيح (name@example.com)`,
  phone: (label: string) => (v: string) => {
    const t = v.replace(/[\s-]/g, '');
    if (!t) return null;
    if (!/^\+?\d{8,15}$/.test(t)) return `${label} من ٨ إلى ١٥ رقم، ويقبل + في الأول`;
    return null;
  },
  amount: (label: string) => (v: string) => {
    const t = v.trim();
    if (!t) return null;
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return `${label} رقم، وبعد العلامة العشرية خانتين على الأكثر`;
    return null;
  },
};

type Rule = (v: string) => string | null;
type Schema<T extends Values> = Partial<Record<keyof T, Rule[]>>;

const DRAFT_TTL = 7 * 24 * 60 * 60 * 1000;

export function useSmartForm<T extends Values>(key: string, initial: T, schema?: Schema<T>) {
  const draftKey = `hl:draft:${key}`;
  const [values, setValues] = useState<T>(initial);
  const [touched, setTouched] = useState<Partial<Record<keyof T, boolean>>>({});
  const [restored, setRestored] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const dirty = useMemo(() => JSON.stringify(values) !== JSON.stringify(initial), [values, initial]);

  // استرجاع المسودة مرة واحدة عند الفتح.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const draft = JSON.parse(raw) as { at: number; values: T };
      if (!draft?.values || Date.now() - draft.at > DRAFT_TTL) {
        window.localStorage.removeItem(draftKey);
        return;
      }
      if (JSON.stringify(draft.values) !== JSON.stringify(initial)) {
        setValues({ ...initial, ...draft.values });
        setRestored(true);
        setSavedAt(draft.at);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // حفظ تلقائي بعد نصف ثانية من آخر تعديل.
  useEffect(() => {
    if (!dirty || submitted) return;
    const t = setTimeout(() => {
      try {
        window.localStorage.setItem(draftKey, JSON.stringify({ at: Date.now(), values }));
        setSavedAt(Date.now());
      } catch {}
    }, 500);
    return () => clearTimeout(t);
  }, [values, dirty, draftKey, submitted]);

  const errors = useMemo(() => {
    const out: Partial<Record<keyof T, string>> = {};
    if (schema) {
      for (const k of Object.keys(schema) as (keyof T)[]) {
        for (const rule of schema[k] ?? []) {
          const msg = rule(values[k] ?? '');
          if (msg) {
            out[k] = msg;
            break;
          }
        }
      }
    }
    return out;
  }, [values, schema]);

  const bind = (k: keyof T) => ({
    value: values[k] ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setValues((v) => ({ ...v, [k]: e.target.value })),
    onBlur: () => setTouched((t) => ({ ...t, [k]: true })),
    'aria-invalid': (touched[k] || submitted) && !!errors[k] ? true : undefined,
    'aria-describedby': errors[k] ? `err-${String(k)}` : undefined,
  });

  const errorFor = (k: keyof T) => (touched[k] || submitted ? errors[k] ?? null : null);
  const valid = Object.keys(errors).length === 0;

  const clearDraft = useCallback(() => {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {}
    setSavedAt(null);
    setRestored(false);
    setSubmitted(true);
  }, [draftKey]);

  const discardDraft = useCallback(() => {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {}
    setValues(initial);
    setTouched({});
    setRestored(false);
    setSavedAt(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  return { values, setValues, bind, errors, errorFor, valid, dirty, restored, savedAt, submitted, setSubmitted, clearDraft, discardDraft };
}

// تحذير الخروج: يقفل تاب/ريفريش، ويقفل أي لينك جوه الموقع، ويسأل الأول.
export function useLeaveGuard(dirty: boolean) {
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    function beforeUnload(e: BeforeUnloadEvent) {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;
    function onClick(e: MouseEvent) {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a) return;
      const href = a.getAttribute('href') ?? '';
      if (!href || href.startsWith('#') || a.target === '_blank') return;
      e.preventDefault();
      e.stopPropagation();
      setPending(a.href);
    }
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [dirty]);

  const dialog = pending ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="تغييرات غير محفوظة">
      <div className="w-full max-w-sm rounded-[var(--radius-lg)] border bg-[var(--surface)] p-4 shadow-[var(--shadow)]" style={{ borderColor: 'var(--border)' }}>
        <h2 className="text-[15px] font-bold text-[var(--text)]">فيه تعديلات مش محفوظة</h2>
        <p className="mt-1 text-[12.5px] leading-6 text-[var(--text-muted)]">
          المسودة محفوظة في المتصفح، لكن اللي كتبته لسه ما اتحفظش في المكتب. تسيب الصفحة؟
        </p>
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn-ghost flex-1" onClick={() => setPending(null)}>أكمل التعديل</button>
          <button
            type="button"
            className="btn-primary flex-1"
            onClick={() => {
              const to = pending;
              setPending(null);
              window.location.href = to;
            }}
          >
            اخرج من الصفحة
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return { dialog };
}

// شريط حالة المسودة: بيتعرض تحت الفورم.
export function DraftNote({ savedAt, restored, onDiscard }: { savedAt: number | null; restored: boolean; onDiscard?: () => void }) {
  if (!savedAt) return null;
  const time = new Date(savedAt).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--surface-sunken)] px-3 py-1.5 text-[11.5px] text-[var(--text-muted)]">
      <span>{restored ? `استرجعنا مسودة محفوظة من ${time}.` : `المسودة محفوظة تلقائيًا ${time}.`}</span>
      {onDiscard ? (
        <button type="button" className="font-semibold text-[var(--accent-ink)] hover:underline" onClick={onDiscard}>
          ابدأ فورم فاضي
        </button>
      ) : null}
    </div>
  );
}
