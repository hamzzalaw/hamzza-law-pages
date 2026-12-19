'use client';

// إعدادات الإرسال: القنوات الثلاث وحالة كل واحدة. القناة غير المضبوطة بتتعرض
// «مش جاهزة» قبل ما حد يحاول يبعت — الإرسال عليها بيرجع ٤٠٩، والرسالة اللي
// بتفشل بعد المحاولة أسوأ من رسالة بتقول «لسه ما اتضبطتش». التوكن مابيرجعش من
// الخادم، والشاشة مابتعرضش غير اسم المضيف.

import { useCallback, useEffect, useState } from 'react';
import { Mail, MessageSquare, Phone, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { arNum } from '@/lib/ar';
import { dt } from '@/lib/format';
import { Card, CardHeader, Table, Button } from '@/components/ds';
import { Spinner } from '@/components/ui';
import { toast } from '@/components/Toast';
import { useAuth } from '@/components/auth';
import { CHANNEL, OUTBOUND_STATUS, label } from '@/lib/enums';

type ChannelRow = {
  channel: 'EMAIL' | 'SMS' | 'WHATSAPP' | string;
  label?: string | null;
  configured: boolean;
  endpointHost?: string | null;
  updatedAt?: string | null;
  updatedByName?: string | null;
  note?: string | null;
};

type Outbound = {
  id: string;
  channel?: string | null;
  status?: string | null;
  statusLabel?: string | null;
  attempts?: number | null;
  maxAttempts?: number | null;
  lastError?: string | null;
  recipient?: string | null;
  subject?: string | null;
  createdAt?: string | null;
  sentAt?: string | null;
};

const ICON: Record<string, React.ElementType> = { EMAIL: Mail, SMS: MessageSquare, WHATSAPP: Phone };

export default function ChannelsPage() {
  const { me } = useAuth();
  const [tab, setTab] = useState<'channels' | 'outbound'>('channels');
  const [rows, setRows] = useState<ChannelRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [cfg, setCfg] = useState({ endpoint: '', token: '', sender: '' });
  const [cancelFor, setCancelFor] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const [out, setOut] = useState<{ items: Outbound[]; count: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ items: ChannelRow[] }>('/admin/channels');
      setRows(res.items ?? []);
      setError(null);
    } catch (e) {
      setError(errorText(e));
      setRows(null);
    }
  }, []);

  const loadOut = useCallback(async () => {
    try {
      const res = await api<{ items: Outbound[]; count: number }>('/outbound?limit=50');
      setOut({ items: res.items ?? [], count: res.count ?? (res.items ?? []).length });
    } catch (e) {
      setError(errorText(e));
      setOut({ items: [], count: 0 });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (tab === 'outbound') void loadOut();
  }, [tab, loadOut]);

  async function save(channel: string) {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/channels/${channel}`, {
        method: 'PUT',
        body: { config: { endpoint: cfg.endpoint, ...(cfg.token ? { token: cfg.token } : {}), ...(cfg.sender ? { sender: cfg.sender } : {}) } },
      });
      toast('اتضبطت القناة.');
      setOpenFor(null);
      setCfg({ endpoint: '', token: '', sender: '' });
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function cancel(channel: string) {
    if (reason.trim().length < 3) {
      setError('سبب الإلغاء مطلوب — ٣ حروف على الأقل.');
      return;
    }
    setBusy(true);
    try {
      await api(`/admin/channels/${channel}`, { method: 'DELETE', body: { reason: reason.trim() } });
      toast('اتلغت إعدادات القناة.');
      setCancelFor(null);
      setReason('');
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function retry(id: string) {
    setBusy(true);
    try {
      await api(`/outbound/${id}/retry`, { method: 'POST', body: {} });
      toast('اتجدولت إعادة المحاولة.');
      await loadOut();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (me && Array.isArray(me.roles) && !me.roles.includes('ADMIN')) {
    return (
      <Card>
        <CardHeader title="إعدادات الإرسال" subtitle="الشاشة دي لمدير المكتب بس." icon={Mail} />
        <p className="text-sm text-[var(--text-muted)]">مالكش صلاحية تشوف إعدادات الإرسال.</p>
      </Card>
    );
  }

  const notReady = (rows ?? []).filter((r) => !r.configured).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text)]">إعدادات الإرسال</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            القنوات اللي بيتبعت منها إيميل وواتساب ورسائل. القناة اللي مش مضبوطة مش بتوصل — الإرسال عليها بيرجع ٤٠٩.
          </p>
        </div>
        <Button variant="secondary" onClick={() => (tab === 'channels' ? void load() : void loadOut())}>
          <RefreshCw size={15} aria-hidden /> تحديث
        </Button>
      </div>

      <div className="flex gap-2">
        <button type="button" className={tab === 'channels' ? 'btn btn-sm' : 'btn-ghost btn-sm'} onClick={() => setTab('channels')}>القنوات</button>
        <button type="button" className={tab === 'outbound' ? 'btn btn-sm' : 'btn-ghost btn-sm'} onClick={() => setTab('outbound')}>سجل الإرسال</button>
      </div>

      {error ? (
        <div className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}>{error}</div>
      ) : null}

      {tab === 'channels' ? (
        <>
          {rows === null ? <Spinner label="جارٍ تحميل القنوات…" /> : null}
          {rows && notReady > 0 ? (
            <div className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}>
              <span className="font-semibold">{arNum(notReady)} قناة مش جاهزة.</span> أي محاولة إرسال عليها هترجع ٤٠٩ — اضبطها الأول.
            </div>
          ) : null}
          <div className="grid gap-3 lg:grid-cols-3">
            {(rows ?? []).map((row) => {
              const Icon = ICON[row.channel] ?? Mail;
              return (
                <Card key={row.channel}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)]">
                        <Icon size={16} aria-hidden />
                      </span>
                      <div>
                        <div className="text-[14px] font-bold text-[var(--text)]">{row.label ?? label(CHANNEL, row.channel)}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{label(CHANNEL, row.channel)}</div>
                      </div>
                    </div>
                    <span
                      className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold"
                      style={
                        row.configured
                          ? { borderColor: 'var(--ok-border, #A7D8B4)', background: 'var(--ok-bg, #EAF7EE)', color: 'var(--ok, #1D6B36)' }
                          : { borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }
                      }
                    >
                      {row.configured ? <CheckCircle2 size={12} aria-hidden /> : <AlertTriangle size={12} aria-hidden />}
                      {row.configured ? 'مضبوطة' : 'مش جاهزة'}
                    </span>
                  </div>

                  <div className="mt-2 space-y-1 text-[12px] text-[var(--text-muted)]">
                    <div>المضيف: <span className="font-semibold text-[var(--text)]">{row.endpointHost ?? '—'}</span></div>
                    {row.updatedAt ? <div>آخر ضبط: {dt(row.updatedAt)}{row.updatedByName ? ` — ${row.updatedByName}` : ''}</div> : <div>ما اتضبطتش قبل كده.</div>}
                    {row.note ? <div className="text-[11px]">{row.note}</div> : null}
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className="btn btn-sm" onClick={() => { setOpenFor(row.channel); setCfg({ endpoint: '', token: '', sender: '' }); }}>
                      {row.configured ? 'عدّل الإعداد' : 'اضبط'}
                    </button>
                    {row.configured ? (
                      <button type="button" className="btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => { setCancelFor(row.channel); setReason(''); }}>
                        ألغِ
                      </button>
                    ) : null}
                  </div>

                  {openFor === row.channel ? (
                    <div className="mt-2 space-y-1">
                      <input className="input text-xs" placeholder="endpoint (https://…)" value={cfg.endpoint} onChange={(e) => setCfg({ ...cfg, endpoint: e.target.value })} />
                      <input className="input text-xs" placeholder="token (اختياري)" value={cfg.token} onChange={(e) => setCfg({ ...cfg, token: e.target.value })} />
                      <input className="input text-xs" placeholder="sender (اختياري)" value={cfg.sender} onChange={(e) => setCfg({ ...cfg, sender: e.target.value })} />
                      <div className="flex gap-1">
                        <button type="button" className="btn btn-sm" disabled={busy || !cfg.endpoint} onClick={() => void save(row.channel)}>احفظ</button>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => setOpenFor(null)}>إلغاء</button>
                      </div>
                    </div>
                  ) : null}

                  {cancelFor === row.channel ? (
                    <div className="mt-2 space-y-1">
                      <input className="input text-xs" placeholder="سبب الإلغاء (٣ حروف على الأقل)" value={reason} onChange={(e) => setReason(e.target.value)} />
                      <div className="flex gap-1">
                        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void cancel(row.channel)}>أكّد الإلغاء</button>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => setCancelFor(null)}>رجوع</button>
                      </div>
                    </div>
                  ) : null}
                </Card>
              );
            })}
          </div>
        </>
      ) : (
        <Card pad={false}>
          <div className="p-4 md:p-5">
            <CardHeader title="سجل الإرسال" subtitle="كل رسالة خرجت أو حاولت تخرج: القناة والحالة والمحاولات وآخر خطأ." icon={Mail} />
          </div>
          {out === null ? <div className="p-4"><Spinner label="جارٍ تحميل السجل…" /></div> : (
            <Table
              columns={[
                { key: 'channel', label: 'القناة' },
                { key: 'to', label: 'المستلم' },
                { key: 'status', label: 'الحالة' },
                { key: 'attempts', label: 'المحاولات' },
                { key: 'err', label: 'آخر خطأ' },
                { key: 'when', label: 'التاريخ' },
                { key: 'act', label: 'إجراء' },
              ]}
              empty="مفيش رسائل خرجت لسه."
            >
              {out.items.map((row) => (
                <tr key={row.id} className="border-t border-[var(--border)]">
                  <td className="px-3 py-2">{label(CHANNEL, row.channel)}</td>
                  <td className="px-3 py-2">{row.recipient ?? '—'}</td>
                  <td className="px-3 py-2">
                    <span className="rounded border px-2 py-0.5 text-[11px] font-semibold" style={row.status === 'FAILED' ? { borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' } : { borderColor: 'var(--border)', background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                      {row.statusLabel ?? label(OUTBOUND_STATUS, row.status)}
                    </span>
                  </td>
                  <td className="px-3 py-2">{arNum(row.attempts ?? 0)}{row.maxAttempts ? ` / ${arNum(row.maxAttempts)}` : ''}</td>
                  <td className="px-3 py-2 text-[12px]" style={{ color: row.lastError ? 'var(--danger)' : 'var(--text-muted)' }}>{row.lastError ?? '—'}</td>
                  <td className="px-3 py-2">{row.createdAt ? dt(row.createdAt) : '—'}</td>
                  <td className="px-3 py-2">
                    {row.status === 'FAILED' ? (
                      <button type="button" className="text-xs font-semibold text-[var(--accent-ink)] hover:underline" disabled={busy} onClick={() => void retry(row.id)}>إعادة محاولة</button>
                    ) : '—'}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}
    </div>
  );
}
