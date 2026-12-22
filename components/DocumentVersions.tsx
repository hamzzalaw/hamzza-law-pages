'use client';

// Version history. Restore never rewrites history: the API creates a new version
// that points at the chosen version's bytes, so the panel has to say «نسخة جديدة»
// rather than «رجعت لـ».
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, apiBlob, errorText } from '@/lib/api';
import { dt } from '@/lib/format';
import { Empty, Spinner } from '@/components/ui';

type Version = {
  id: string;
  version: number;
  fileName: string;
  mimeType?: string | null;
  byteSize: number;
  uploadedAt: string;
  uploadedBy?: string | null;
};

function size(bytes: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

export function DocumentVersions({ documentId, currentVersion, onDone }: { documentId: string; currentVersion: number; onDone?: () => void }) {
  const [rows, setRows] = useState<Version[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  // الاسترجاع بيتسجل باسم اللي عمله، فالسبب مطلوب من الشاشة — الخادم بيقبله
  // اختياري، والمكتب عايز يعرف ليه رجّع نسخة قديمة.
  const [reason, setReason] = useState('');
  const [uploading, setUploading] = useState(false);
  const [newFile, setNewFile] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<Version[] | { items: Version[] }>(`/documents/${documentId}/versions?limit=50`);
      const list = Array.isArray(res) ? res : res.items ?? [];
      setRows(list);
    } catch (e) {
      setError(errorText(e));
      setRows([]);
    }
  }, [documentId]);

  useEffect(() => {
    load();
  }, [load]);

  // A new version is how a corrected file replaces the old one: the API keeps the
  // previous version and moves the document's current version forward.
  async function uploadVersion(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    setError(null);
    setOk(null);
    if (!file) {
      setError('اختار الملف الجديد الأول.');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api<{ document?: { version?: number } }>(`/documents/${documentId}/version`, { form: fd });
      const v = res?.document?.version;
      setOk(`اترفع إصدار جديد${v ? ` رقم ${v}` : ''}. الإصدارات القديمة لسه موجودة ومتاحة للتحميل.`);
      if (fileRef.current) fileRef.current.value = '';
      setNewFile(null);
      await load();
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setUploading(false);
    }
  }

  async function download(v: Version) {
    setBusy(v.id);
    setError(null);
    try {
      const blob = await apiBlob(`/documents/${documentId}/versions/${v.id}/file`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = v.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function restore(v: Version) {
    if (reason.trim().length < 3) {
      setError('سبب الاسترجاع مطلوب — ٣ حروف على الأقل.');
      return;
    }
    setBusy(v.id);
    setError(null);
    setOk(null);
    try {
      const res = await api<{ document: { version: number } }>(`/documents/${documentId}/versions/${v.id}/restore`, {
        method: 'POST',
        body: { reason: reason.trim() },
      });
      setOk(`اتعملت نسخة جديدة رقم ${res?.document?.version ?? '—'} من محتوى الإصدار ${v.version}. الإصدار القديم لسه موجود ومتاح للتحميل.`);
      setConfirmId(null);
      setReason('');
      await load();
      onDone?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
      <div className="text-xs font-semibold text-[var(--text)]">الإصدارات</div>
      <form onSubmit={uploadVersion} className="flex flex-wrap items-center gap-2">
        {/* زرار حقيقي بدل لابل: اللابل مش قابل للفوكس، فاللي على الكيبورد مكانش
            يقدر يرفع إصدار. */}
        <button type="button" className="btn-ghost text-xs" onClick={() => fileRef.current?.click()}>
          ارفع إصدار جديد
        </button>
        <input
          ref={fileRef}
          id={`new-version-${documentId}`}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
          className="hidden"
          onChange={(e) => setNewFile(e.target.files?.[0]?.name ?? null)}
        />
        <span className="text-[11px] text-[var(--text-muted)]">{newFile ?? 'لم يُختر ملف'}</span>
        <button type="submit" className="btn-ghost text-xs" disabled={uploading}>
          {uploading ? 'جارٍ الرفع…' : 'رفع الإصدار'}
        </button>
      </form>
      {ok ? <div className="rounded border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-2 py-1 text-xs text-ok">{ok}</div> : null}
      {error ? <div role="alert" className="rounded border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-2 py-1 text-xs text-danger">{error}</div> : null}
      {!rows && !error ? <Spinner label="جارٍ تحميل الإصدارات…" /> : null}
      {rows && rows.length === 0 ? <Empty>مفيش إصدارات مسجلة.</Empty> : null}
      {rows && rows.length > 0 ? (
        <ul className="space-y-1">
          {rows.map((v) => {
            const current = v.version === currentVersion;
            return (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border)] px-2 py-1 text-xs">
                <span>
                  <span className="font-semibold">إصدار {v.version}</span>
                  {current ? <span className="ms-2 text-ok">الحالي</span> : null}
                  <span className="ms-2 text-[var(--text-muted)]">
                    {v.fileName} — {size(v.byteSize)} — {dt(v.uploadedAt)}
                    {v.uploadedBy ? ` — ${v.uploadedBy}` : ''}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <button type="button" className="text-gold hover:underline disabled:opacity-50" disabled={busy === v.id} onClick={() => download(v)}>
                    {busy === v.id ? '…' : 'تحميل'}
                  </button>
                  {!current ? (
                    confirmId === v.id ? (
                      <>
                        <input
                          className="input text-[11px]"
                          placeholder="سبب الاسترجاع (٣ حروف على الأقل)"
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        />
                        <button type="button" className="text-danger" disabled={busy === v.id} onClick={() => restore(v)}>
                          {busy === v.id ? '…' : 'تأكيد الاسترجاع'}
                        </button>
                        <button type="button" className="text-[var(--text-muted)]" onClick={() => { setConfirmId(null); setReason(''); }}>
                          إلغاء
                        </button>
                      </>
                    ) : (
                      <button type="button" className="text-[var(--text-muted)] hover:text-[var(--text)]" onClick={() => setConfirmId(v.id)}>
                        استرجاع
                      </button>
                    )
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="text-[11px] text-[var(--text-subtle)]">الاسترجاع بيعمل نسخة جديدة من محتوى الإصدار المختار، والتاريخ ما بيتمسحش.</p>
    </div>
  );
}
