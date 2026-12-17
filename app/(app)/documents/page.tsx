'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { d } from '@/lib/format';
import { DownloadButton } from '@/components/DownloadButton';
import { Empty, Flash, Spinner } from '@/components/ui';

type Doc = {
  id: string;
  title: string;
  fileName: string;
  mimeType?: string | null;
  byteSize: number;
  uploadedAt: string;
  version: number;
  caseId?: string | null;
  caseNumber?: string | null;
  scanStatus?: string | null;
  ocrStatus?: string | null;
  visibleToClient?: boolean;
  uploadedByName?: string | null;
};

function size(bytes: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

export default function DocumentsPage() {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [ok, setOk] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ items: Doc[]; storage?: string }>('/documents');
      setDocs(res.items ?? []);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Soft delete on the server (permission document:delete). Two taps, because a
  // document in a law office is evidence and a wrong delete is not visible later.
  async function remove(doc: Doc) {
    setBusyId(doc.id);
    setError(null);
    setOk(null);
    try {
      await api(`/documents/${doc.id}`, { method: 'DELETE' });
      setOk(`تم حذف «${doc.title}» من الأرشيف.`);
      setConfirmId(null);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusyId(null);
    }
  }

  const rows = useMemo(() => {
    const list = docs ?? [];
    const needle = q.trim();
    if (!needle) return list;
    return list.filter((doc) => [doc.title, doc.fileName, doc.caseNumber, doc.uploadedByName].filter(Boolean).some((v) => String(v).includes(needle)));
  }, [docs, q]);

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">المستندات</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">أرشيف المكتب</h1>
        <p className="muted mt-1">كل مستند مربوط بقضية، والتحميل بيمر على الخادم بعد التحقق من الصلاحية.</p>
      </header>

      <Flash ok={ok} error={error} />

      <div className="card card-pad">
        <input value={q} onChange={(e) => setQ(e.target.value)} className="input" placeholder="ابحث في اسم المستند أو رقم القضية…" />
      </div>

      {docs === null && !error ? <div className="card"><Spinner /></div> : null}
      {docs && rows.length === 0 ? <Empty>مفيش مستندات مطابقة.</Empty> : null}

      {rows.length > 0 ? (
        <div className="card table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>المستند</th>
                <th>القضية</th>
                <th>الحجم</th>
                <th>رفعه</th>
                <th>التاريخ</th>
                <th>الظهور للموكل</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((doc) => (
                <tr key={doc.id}>
                  <td>
                    <div className="font-semibold">{doc.title}</div>
                    <div className="text-xs text-slate-400">{doc.fileName}{doc.version > 1 ? ` · إصدار ${doc.version}` : ''}</div>
                  </td>
                  <td className="whitespace-nowrap">
                    {doc.caseId && doc.caseNumber ? (
                      <Link href={`/cases/view?id=${doc.caseId}`} className="text-navy hover:text-gold">{doc.caseNumber}</Link>
                    ) : '—'}
                  </td>
                  <td className="whitespace-nowrap text-xs">{size(doc.byteSize)}</td>
                  <td className="text-xs">{doc.uploadedByName ?? '—'}</td>
                  <td className="whitespace-nowrap text-xs">{d(doc.uploadedAt)}</td>
                  <td className="whitespace-nowrap text-xs">{doc.visibleToClient ? 'ظاهر ✓' : 'داخلي'}</td>
                  <td className="whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <DownloadButton documentId={doc.id} fileName={doc.fileName} />
                      <Link
                        href={`/documents/sign/?id=${doc.id}&name=${encodeURIComponent(doc.fileName)}`}
                        className="text-xs font-semibold text-gold hover:underline"
                      >
                        توقيع
                      </Link>
                      {confirmId === doc.id ? (
                        <>
                          <button type="button" className="text-xs font-semibold text-danger disabled:opacity-50" disabled={busyId === doc.id} onClick={() => remove(doc)}>
                            {busyId === doc.id ? '…' : 'تأكيد الحذف'}
                          </button>
                          <button type="button" className="text-xs text-slate-500" onClick={() => setConfirmId(null)}>
                            إلغاء
                          </button>
                        </>
                      ) : (
                        <button type="button" className="text-xs text-slate-500 hover:text-danger" onClick={() => setConfirmId(doc.id)}>
                          حذف
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
