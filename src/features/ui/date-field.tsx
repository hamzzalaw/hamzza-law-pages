'use client';

import { useEffect, useState } from 'react';
import s from './ui.module.css';

// A date field that speaks the office's language: it shows YYYY/MM/DD and hands
// the API an ISO date. A native <input type="date"> renders mm/dd/yyyy in the
// browser's locale, which reads as a different date to an Egyptian clerk.
function toDisplay(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return y && m && d ? `${y}/${m}/${d}` : '';
}

function toIso(display: string): string | null {
  const digits = display.replace(/[^\d]/g, '');
  if (digits.length !== 8) return null;
  const y = digits.slice(0, 4);
  const m = digits.slice(4, 6);
  const d = digits.slice(6, 8);
  const probe = new Date(`${y}-${m}-${d}T00:00:00Z`);
  if (Number.isNaN(probe.getTime()) || probe.getUTCMonth() + 1 !== Number(m) || probe.getUTCDate() !== Number(d)) return null;
  return `${y}-${m}-${d}`;
}

function mask(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}/${digits.slice(4)}`;
  return `${digits.slice(0, 4)}/${digits.slice(4, 6)}/${digits.slice(6)}`;
}

export function DateField({
  id,
  label,
  value,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (iso: string | null) => void;
  hint?: string;
}) {
  const [text, setText] = useState(toDisplay(value));
  const [bad, setBad] = useState(false);

  useEffect(() => {
    setText(toDisplay(value));
    setBad(false);
  }, [value]);

  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={s.input}
        dir="ltr"
        inputMode="numeric"
        autoComplete="off"
        placeholder="2026/12/19"
        value={text}
        aria-invalid={bad || undefined}
        onChange={(e) => {
          const next = mask(e.target.value);
          setText(next);
          const iso = toIso(next);
          setBad(next.length === 10 && iso === null);
          onChange(iso);
        }}
        onBlur={() => setBad(text.length > 0 && toIso(text) === null)}
      />
      <span style={{ fontSize: 11.5, color: bad ? 'var(--danger-ink)' : 'var(--muted)' }}>
        {bad ? 'التاريخ مش صحيح — الصيغة سنة/شهر/يوم، مثال 2026/12/19' : (hint ?? 'سنة/شهر/يوم')}
      </span>
    </div>
  );
}
