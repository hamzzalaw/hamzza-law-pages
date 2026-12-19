'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type Loader<T> = {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => Promise<void>;
  setData: (v: T | null) => void;
};

// One loading contract for every screen here: a screen never shows a spinner
// forever, and a failed read keeps the Arabic message the server sent.
export function useResource<T>(load: () => Promise<T>, deps: React.DependencyList): Loader<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);
  const loadRef = useRef(load);
  loadRef.current = load;

  const run = useCallback(async () => {
    setLoading(true);
    try {
      const value = await loadRef.current();
      if (!alive.current) return;
      setData(value);
      setError(null);
    } catch (e) {
      if (!alive.current) return;
      setError(errorMessage(e));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    run();
    return () => {
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading, reload: run, setData };
}

// The API answers with either a bare array or { items: [...] }; screens read
// both so a shape change on one route cannot blank a whole page.
export function listOf<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  const items = (value as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? (items as T[]) : [];
}

export function errorMessage(e: unknown): string {
  if (typeof e === 'string') return e;
  const err = e as { message?: unknown; status?: unknown };
  if (err && typeof err.message === 'string' && err.message.trim()) return err.message;
  if (err && typeof err.status === 'number') return `مش قادر أكمل الطلب دلوقتي (${err.status}). جرّب تاني.`;
  return 'تعذّر إكمال الطلب. جرّب تاني.';
}
