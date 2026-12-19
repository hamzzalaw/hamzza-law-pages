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
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[120] flex flex-col items-center gap-2 px-3"
      role="status"
      aria-live="polite"
    >
      {items.map((item) => (
        <div
          key={item.id}
          className="toast-item pointer-events-auto max-w-md rounded-lg px-3 py-2 text-sm font-semibold shadow-lg"
          style={
            item.kind === 'error'
              ? { border: '1px solid var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }
              : { border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)' }
          }
        >
          {item.text}
        </div>
      ))}
    </div>
  );
}
