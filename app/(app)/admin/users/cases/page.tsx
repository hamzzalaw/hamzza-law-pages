'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { Empty, Flash, Spinner } from '@/components/ui';
import { AdminNav } from '@/features/ui/admin-nav';
import { GRANT_FORMS, counted } from '@/lib/ar';

type Row = { caseId: string; caseNumber: string; caseYear: number; subject?: string | null; accessLevel: 'READ' | null };

export default function UserCaseAccessPage() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(
    async (needle: string) => {
      if (!id) return;
      setError(null);
      try {
        const res = await api<{ items: Row[] }>(`/users/${id}/case-access?limit=100${needle ? `&q=${encodeURIComponent(needle)}` : ''}`);
        setRows(res.items ?? []);
      } catch (e) {
        setError(errorText(e));
        setRows([]);
      }
    },
    [id],
  );

  useEffect(() => {
    load('');
  }, [load]);

  async function toggle(row: Row) {
    const allowed = row.accessLevel !== 'READ';
    setBusy(row.caseId);
    setError(null);
    setOk(null);
    try {
      await api(`/users/${id}/case-access`, { method: 'PATCH', body: { caseId: row.caseId, allowed } });
      setOk(allowed ? `تم منح الوصول لقضية ${row.caseNumber}/${row.caseYear}.` : `تم سحب الوصول من قضية ${row.caseNumber}/${row.caseYear}.`);
      await load(q);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const granted = (rows ?? []).filter((r) => r.accessLevel === 'READ').length;

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">القضايا المسموحة</h1>
        <p className="muted mt-1">
          {rows ? `${counted(granted, GRANT_FORMS)} في النتائج الحالية` : 'جارٍ التحميل…'} — المنحة تجعل المستخدم يرى القضية في القوائم والبحث والعدادات، زي ما لو كان محاميًا عليها.
        </p>
      </header>

      <AdminNav />
      <Flash ok={ok} error={error} />

      <div className="flex flex-wrap gap-2 text-xs">
        <Link href="/admin/users" className="btn-ghost">
          ← رجوع للمستخدمين
        </Link>
        {id ? (
          <Link href={`/admin/users/permissions?id=${id}`} className="btn-ghost">
            الصلاحيات
          </Link>
        ) : null}
      </div>

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          load(q.trim());
        }}
      >
        <input className="input max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder="رقم القضية أو جزء من الموضوع…" />
        <button type="submit" className="btn-ghost">
          بحث
        </button>
      </form>

      {!rows && !error ? <Spinner label="جارٍ تحميل القضايا…" /> : null}
      {rows && rows.length === 0 ? <Empty>لا قضايا مطابقة.</Empty> : null}

      {rows && rows.length > 0 ? (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-right text-xs text-[var(--text-subtle)]">
                <th className="px-3 py-2">القضية</th>
                <th className="px-3 py-2">الموضوع</th>
                <th className="px-3 py-2">الوصول</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.caseId} className="border-t border-[var(--border)]">
                  <td className="px-3 py-2 font-semibold text-[var(--text)]">
                    {r.caseNumber}/{r.caseYear}
                  </td>
                  <td className="px-3 py-2 text-[var(--text-muted)]">{r.subject ?? '—'}</td>
                  <td className="px-3 py-2">
                    {r.accessLevel === 'READ' ? <span className="badge bg-[var(--success-bg)] text-ok">مسموح</span> : <span className="badge bg-[var(--surface-sunken)] text-[var(--text-muted)]">بالدور</span>}
                  </td>
                  <td className="px-3 py-2 text-left">
                    <button type="button" className="text-xs font-semibold text-gold disabled:opacity-50" disabled={busy === r.caseId} onClick={() => toggle(r)}>
                      {busy === r.caseId ? '…' : r.accessLevel === 'READ' ? 'سحب الوصول' : 'منح الوصول'}
                    </button>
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
