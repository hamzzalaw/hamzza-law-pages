'use client';

// A single place that answers «هل الفعل اتم؟». Any screen can call toast() after a
// save, a delete or an approval, and the answer appears once at the bottom of the
// window — the lawyer should never have to guess whether the click landed.
// Errors go through the same channel, in the danger colour, with the server's own
// words: the screen does not rewrite a refusal.

import { useEffect, useState } from 'react';

export type ToastKind = 'ok' | 'error';

type Item = { id: number; text: string; kind: ToastKind };

let seq = 0;
const listeners = new Set<(item: Item) => void>();

export function toast(text: string, kind: ToastKind = 'ok') {
  const item: Item = { id: ++seq, text, kind };
  for (const fn of listeners) fn(item);
}

export function toastError(text: string) {
  toast(text, 'error');
}

export function Toaster() {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    const onItem = (item: Item) => {
      setItems((list) => [...list.slice(-2), item]);
      // Four seconds is long enough to read a sentence and short enough that it
      // does not sit over the row the lawyer just changed.
      setTimeout(() => setItems((list) => list.filter((x) => x.id !== item.id)), 4000);
    };
    listeners.add(onItem);
    return () => {
      listeners.delete(onItem);
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-3 z-[120] flex flex-col items-center gap-2 px-3"
      role="status"
      aria-live="polite"
    >
      {items.map((item) => (
        <div
          key={item.id}
          className="toast-item pointer-events-auto relative w-full max-w-md overflow-hidden rounded-xl px-3.5 py-2.5 text-sm font-semibold"
          style={{
            // زجاج: الخلفية شبه شفافة واللي وراها بيتشوّش — التوست بيبان فوق الشاشة من غير ما يقطعها.
            background: item.kind === 'error' ? 'color-mix(in srgb, var(--danger-bg) 78%, transparent)' : 'color-mix(in srgb, var(--surface) 72%, transparent)',
            backdropFilter: 'blur(14px) saturate(1.2)',
            WebkitBackdropFilter: 'blur(14px) saturate(1.2)',
            border: `1px solid ${item.kind === 'error' ? 'var(--danger-border)' : 'var(--border)'}`,
            color: item.kind === 'error' ? 'var(--danger)' : 'var(--text)',
            boxShadow: '0 10px 30px rgba(0,0,0,0.28)',
          }}
        >
          {item.text}
          {/* خط التقدم: نفس مدة الإقامة (٤ ثواني) — بيقول إن التوست هيمشي لوحده. */}
          <span
            aria-hidden="true"
            className="toast-bar"
            style={{ background: item.kind === 'error' ? 'var(--danger)' : 'var(--accent)' }}
          />
        </div>
      ))}
    </div>
  );
}
