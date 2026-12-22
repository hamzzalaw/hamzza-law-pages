'use client';

// سلة محذوفات المستندات. المستند الممسوح بيفضل في الخادم لحد تاريخ الحذف النهائي،
// والشاشة دي هي الطريق الوحيد لرجوعه: من غيرها المستند موجود في الـAPI ومحدش
// يقدر يرجّعه من الواجهة. الاسترجاع بيطلب سبب (٣ حروف على الأقل) لأن الخادم
// بيسجله، والسبب بيتكتب هنا مش بيتخمّن.

import { useCallback, useEffect, useState } from 'react';
import { Trash2, RotateCcw, RefreshCw } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { arNum } from '@/lib/ar';
import { dt } from '@/lib/format';
import { Card, CardHeader, Table, Button } from '@/components/ds';
import { Spinner } from '@/components/ui';
import { toast } from '@/components/Toast';
import { useAuth } from '@/components/auth';

type DeletedDoc = {
  id: string;
  title?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  byteSize?: number | null;
  caseNumber?: string | null;
  caseYear?: number | null;
  uploadedAt?: string | null;
  uploadedByName?: string | null;
  deletedAt?: string | null;
  purgeAfter?: string | null;
};

function size(bytes?: number | null): string {
  if (!bytes) return '—';
  if (bytes >= 1024 * 1024) return `${arNum(Math.round(bytes / (1024 * 1024)))} م.ب`;
  return `${arNum(Math.round(bytes / 1024))} ك.ب`;
}

export default function DocumentsBinPage() {
  const { me } = useAuth();
  const [items, setItems] = useState<DeletedDoc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<{ items?: DeletedDoc[] }>('/documents?includeDeleted=1');
      setItems(res.items ?? []);
      setError(null);
    } catch (e) {
      setError(errorText(e));
      setItems(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function restore(id: string) {
    if (reason.trim().length < 3) {
      setError('سبب الاسترجاع مطلوب — ٣ حروف على الأقل.');
      return;
    }
    setBusy(true);
    try {
      await api(`/documents/${id}/restore`, { method: 'POST', body: { reason: reason.trim() } });
      toast('اترجّع المستند.');
      setOpenId(null);
      setReason('');
      setError(null);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  // includeDeleted=1 بيرجّع الممسوح والمرجّع كمان؛ السلة بتعرض اللي لسه ممسوح بس.
  const deleted = (items ?? []).filter((d) => !!d.deletedAt);

  if (me && Array.isArray(me.roles) && !me.roles.includes('ADMIN')) {
    return (
      <Card>
        <CardHeader title="سلة محذوفات المستندات" subtitle="الشاشة دي لمدير المكتب بس." icon={Trash2} />
        <p className="text-sm text-[var(--text-muted)]">مالكش صلاحية تشوف المحذوفات.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text)]">سلة محذوفات المستندات</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            المستند الممسوح بيفضل هنا لحد تاريخ الحذف النهائي. الاسترجاع بيرجّعه بمكانه، والسبب بيتسجل باسمك.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void load()}>
          <RefreshCw size={15} aria-hidden /> تحديث
        </Button>
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}>{error}</div>
      ) : null}

      {items === null && !error ? <Spinner label="جارٍ تحميل المحذوفات…" /> : null}

      {items ? (
        <Card pad={false}>
          <div className="p-4 md:p-5">
            <CardHeader title={`المحذوف (${arNum(deleted.length)})`} subtitle="الأسماء والتواريخ من الخادم. الحذف النهائي بيتم من عامل الخادم بعد التاريخ ده." icon={Trash2} />
          </div>
          <Table
            columns={[
              { key: 'name', label: 'المستند' },
              { key: 'case', label: 'القضية' },
              { key: 'size', label: 'الحجم' },
              { key: 'by', label: 'رفعه' },
              { key: 'deleted', label: 'تاريخ المسح' },
              { key: 'purge', label: 'الحذف النهائي' },
              { key: 'act', label: 'استرجاع' },
            ]}
            empty="مفيش مستندات ممسوحة — السلة فاضية."
          >
            {deleted.map((row) => (
              <tr key={row.id} className="border-t border-[var(--border)]">
                <td className="px-3 py-2">
                  <div className="font-semibold text-[var(--text)]">{row.title ?? row.fileName ?? 'مستند'}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{row.fileName}</div>
                </td>
                <td className="px-3 py-2">{row.caseNumber ? `${row.caseNumber}${row.caseYear ? `/${row.caseYear}` : ''}` : '—'}</td>
                <td className="px-3 py-2">{size(row.byteSize)}</td>
                <td className="px-3 py-2">{row.uploadedByName ?? '—'}</td>
                <td className="px-3 py-2">{row.deletedAt ? dt(row.deletedAt) : '—'}</td>
                <td className="px-3 py-2">{row.purgeAfter ? dt(row.purgeAfter) : '—'}</td>
                <td className="px-3 py-2">
                  {openId === row.id ? (
                    <div className="space-y-1">
                      <input className="input text-xs" placeholder="سبب الاسترجاع (٣ حروف على الأقل)" value={reason} onChange={(e) => setReason(e.target.value)} />
                      <div className="flex gap-1">
                        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void restore(row.id)}>
                          {busy ? 'جارٍ الاسترجاع…' : 'أكّد الاسترجاع'}
                        </button>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => { setOpenId(null); setReason(''); }}>إلغاء</button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-ink)] hover:underline" onClick={() => { setOpenId(row.id); setReason(''); }}>
                      <RotateCcw size={13} aria-hidden /> استرجاع
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </Card>
      ) : null}
    </div>
  );
}
