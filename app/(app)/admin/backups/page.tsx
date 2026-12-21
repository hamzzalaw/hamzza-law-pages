'use client';

// شاشة النسخ الاحتياطي (A72). الخادم بيملك الحقيقة كلها: الحالة والنص العربي
// والمكان والتحقق والخطأ. الشاشة بتعرضها زي ما هي، واللي مينفعش تعمله الشاشة
// هو إنها تقول «تم» على نسخة مطلوبة — الطلب مش نسخة، والفرق بينهم هو اللي
// بيقول للمحامي إذا كان فيه حاجة بتشتغل ولا لأ.

import { useCallback, useEffect, useState } from 'react';
import { DatabaseBackup, RefreshCw, ShieldCheck, AlertTriangle, Clock } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { COPY_FORMS, arNum, counted } from '@/lib/ar';
import { dt } from '@/lib/format';
import { Card, CardHeader, Table, Button } from '@/components/ds';
import { Spinner } from '@/components/ui';
import { toast } from '@/components/Toast';
import { useAuth } from '@/components/auth';

type Backup = {
  id: string;
  fileName?: string | null;
  byteSize?: number | null;
  sizeLabel?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  status: 'REQUESTED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | string;
  statusLabel?: string | null;
  location?: string | null;
  checksum?: string | null;
  verifiedAt?: string | null;
  verifyResult?: string | null;
  error?: string | null;
  requestedByName?: string | null;
};

type Response = {
  items: Backup[];
  count: number;
  total: number;
  neverRan: boolean;
  // الخادم بيرفض النسخة الكاملة لو القاعدة فيها أكتر من مكتب (النسخة بتاخد القاعدة كلها، مش
  // مكتب واحد). الشاشة لازم تقول ده بدل ما تعرض «آخر نسخة ناجحة» وتطمّن على نسخة مش هتتعمل.
  archiveBlocked?: { reason: string; firms: number } | null;
  lastSuccessAt?: string | null;
  lastFailureAt?: string | null;
  policy?: { keep?: number; note?: string | null } | null;
};

// الحالة هي اللي بتحكم اللون والنص، مش وجود اسم ملف.
function tone(status: string): { border: string; bg: string; color: string } {
  if (status === 'SUCCEEDED') return { border: 'var(--success-border)', bg: 'var(--success-bg)', color: 'var(--success)' };
  if (status === 'FAILED') return { border: 'var(--danger-border)', bg: 'var(--danger-bg)', color: 'var(--danger)' };
  return { border: 'var(--border)', bg: 'var(--bg-subtle)', color: 'var(--text-muted)' };
}

function waitedMoreThanHour(row: Backup): boolean {
  if (row.status !== 'REQUESTED' || !row.startedAt) return false;
  return Date.now() - new Date(row.startedAt).getTime() > 60 * 60 * 1000;
}

export default function BackupsPage() {
  const { me } = useAuth();
  const [data, setData] = useState<Response | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api<Response>('/admin/backups'));
      setError(null);
    } catch (e) {
      setError(errorText(e));
      setData(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function request() {
    setBusy(true);
    try {
      await api('/admin/backups', { method: 'POST', body: note.trim() ? { note: note.trim() } : {} });
      setNote('');
      toast('اتسجل طلب نسخة — مستنية التنفيذ.');
      await load();
    } catch (e) {
      // رفض الخادم بيتعرض بكلامه هو (٤٠٩ لو فيه طلب شغال بالفعل).
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (me && Array.isArray(me.roles) && !me.roles.includes('ADMIN')) {
    return (
      <Card>
        <CardHeader title="النسخ الاحتياطي" subtitle="الشاشة دي لمدير المكتب بس." icon={DatabaseBackup} />
        <p className="text-sm text-[var(--text-muted)]">مالكش صلاحية تشوف النسخ الاحتياطي.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text)]">النسخ الاحتياطي</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            الطلب هنا بيسجل نسخة مطلوبة، والتنفيذ بيتم من عامل الخادم. الحالة اللي بتشوفها هي حالة الخادم، مش حالة الزرار.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void load()}>
          <RefreshCw size={15} aria-hidden /> تحديث
        </Button>
      </div>

      {error ? <div className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}>{error}</div> : null}

      {data === null && !error ? <Spinner label="جارٍ تحميل حالة النسخ…" /> : null}

      {data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <div className="text-[11.5px] font-semibold text-[var(--text-muted)]">آخر نسخة ناجحة</div>
              <div className="mt-1 flex items-center gap-2 text-[15px] font-bold text-[var(--text)]">
                <ShieldCheck size={16} aria-hidden />
                {data.lastSuccessAt ? dt(data.lastSuccessAt) : 'مفيش نسخة ناجحة لسه'}
              </div>
            </Card>
            <Card>
              <div className="text-[11.5px] font-semibold text-[var(--text-muted)]">آخر نسخة فشلت</div>
              <div className="mt-1 flex items-center gap-2 text-[15px] font-bold" style={{ color: data.lastFailureAt ? 'var(--danger)' : 'var(--text)' }}>
                <AlertTriangle size={16} aria-hidden />
                {data.lastFailureAt ? dt(data.lastFailureAt) : 'مفيش فشل مسجل'}
              </div>
            </Card>
            <Card>
              <div className="text-[11.5px] font-semibold text-[var(--text-muted)]">عدد النسخ المسجلة</div>
              <div className="mt-1 text-[15px] font-bold text-[var(--text)]">{arNum(data.count)}</div>
            </Card>
            <Card>
              <div className="text-[11.5px] font-semibold text-[var(--text-muted)]">السياسة</div>
              <div className="mt-1 text-[15px] font-bold text-[var(--text)]">آخر {counted(data.policy?.keep ?? 8, COPY_FORMS)}</div>
              {data.policy?.note ? <div className="mt-1 text-[11px] text-[var(--text-muted)]">{data.policy.note}</div> : null}
            </Card>
          </div>

          {data.archiveBlocked ? (
            <div className="rounded-lg border px-3 py-3 text-sm" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }} role="alert">
              <div className="font-semibold">النسخ الاحتياطي الكامل متوقف — فيه أكتر من مكتب في القاعدة ({arNum(data.archiveBlocked.firms)}).</div>
              <div className="mt-1">
                النسخة الكاملة بتاخد قاعدة البيانات كلها، والمنفّذ بيرفض يشتغل على أكتر من مكتب. النسخ اللي فوق اتعملت قبل كده، لكن مفيش نسخة جديدة هتتعمل غير لما يفضل مكتب واحد.
              </div>
            </div>
          ) : null}

          {data.neverRan ? (
            <div className="rounded-lg border px-3 py-3 text-sm" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}>
              <div className="font-semibold">مفيش نسخة اتعملت لسه.</div>
              <div className="mt-1">مفيش أي طلب نسخة على النظام. ده مش «قايمة فاضية» — ده معناه إن النسخ ما بدأش.</div>
            </div>
          ) : null}

          <Card>
            <CardHeader
              title="اطلب نسخة"
              subtitle="الطلب بيتسجل باسمك، والسبب اختياري. الصف بيظهر «مطلوبة» لحد ما العامل ينفّذها."
              icon={DatabaseBackup}
            />
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-[240px] flex-1 text-xs font-semibold text-[var(--text-muted)]">
                سبب الطلب (اختياري)
                <input className="input mt-1" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: قبل تعديل كبير" />
              </label>
              <Button onClick={() => void request()} disabled={busy}>
                {busy ? 'جارٍ الطلب…' : 'اطلب نسخة دلوقتي'}
              </Button>
            </div>
          </Card>

          <Card pad={false}>
            <div className="p-4 md:p-5">
              <CardHeader title="سجل النسخ" subtitle="الحالة والنص من الخادم. «ناجحة» بمعناها بس لما الحالة SUCCEEDED ومعاها اسم ملف." icon={Clock} />
            </div>
            <Table
              columns={[
                { key: 'status', label: 'الحالة' },
                { key: 'file', label: 'الملف' },
                { key: 'size', label: 'الحجم' },
                { key: 'when', label: 'التاريخ' },
                { key: 'place', label: 'المكان' },
                { key: 'verify', label: 'التحقق' },
                { key: 'who', label: 'مين طلب' },
                { key: 'note', label: 'ملاحظة / خطأ' },
              ]}
              empty={data.neverRan ? 'مفيش نسخة اتعملت لسه.' : 'مفيش صفوف في السجل.'}
            >
              {data.items.map((row) => {
                const c = tone(row.status);
                const late = waitedMoreThanHour(row);
                return (
                  <tr key={row.id} className="border-t border-[var(--border)]">
                    <td className="px-3 py-2">
                      <span className="inline-flex flex-col gap-1">
                        <span className="w-fit rounded border px-2 py-0.5 text-[11px] font-semibold" style={{ borderColor: c.border, background: c.bg, color: c.color }}>
                          {row.statusLabel ?? row.status}
                        </span>
                        {late ? <span className="text-[11px] font-semibold" style={{ color: 'var(--danger)' }}>مستنية التنفيذ من أكثر من ساعة</span> : null}
                      </span>
                    </td>
                    <td className="px-3 py-2">{row.status === 'SUCCEEDED' && row.fileName ? row.fileName : '—'}</td>
                    <td className="px-3 py-2">{row.sizeLabel ?? (row.byteSize ? `${arNum(row.byteSize)} بايت` : '—')}</td>
                    <td className="px-3 py-2">{row.startedAt ? dt(row.startedAt) : '—'}</td>
                    <td className="px-3 py-2">{row.location ?? '—'}</td>
                    <td className="px-3 py-2">{row.verifyResult ?? (row.verifiedAt ? dt(row.verifiedAt) : '—')}</td>
                    <td className="px-3 py-2">{row.requestedByName ?? '—'}</td>
                    <td className="px-3 py-2 text-[12px]" style={{ color: row.status === 'FAILED' ? 'var(--danger)' : 'var(--text-muted)' }}>
                      {row.error ?? '—'}
                    </td>
                  </tr>
                );
              })}
            </Table>
          </Card>
        </>
      ) : null}
    </div>
  );
}
