'use client';

// Every deploy replaces the built files, and a browser that kept an older page
// open asks for a script that no longer exists: the screen goes blank and the
// office reads it as "the site is down". This catches exactly that failure and
// reloads once, so the person lands on the current build instead of a white page.

import { useEffect } from 'react';

const KEY = 'hl_chunk_reload_at';
const PATTERN = /Loading chunk|ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|Loading CSS chunk/i;

export function ChunkGuard() {
  useEffect(() => {
    function reloadOnce() {
      const last = Number(sessionStorage.getItem(KEY) ?? '0');
      // One automatic reload per minute: a real outage must not turn into a loop.
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
      window.location.reload();
    }

    function onError(event: ErrorEvent) {
      const message = `${event?.message ?? ''} ${(event?.error && (event.error as Error).message) || ''}`;
      if (PATTERN.test(message)) reloadOnce();
    }

    function onRejection(event: PromiseRejectionEvent) {
      const reason = event?.reason;
      const message = typeof reason === 'string' ? reason : `${reason?.message ?? ''} ${reason?.name ?? ''}`;
      if (PATTERN.test(message)) reloadOnce();
    }

    window.addEventListener('error', onError, true);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError, true);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  return null;
}
