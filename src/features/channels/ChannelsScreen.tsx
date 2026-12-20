'use client';

import { useCallback, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { AdminNav } from '@/features/ui/admin-nav';
import { Card, ConfirmSheet, Notice, PageHeader, Sheet, StatCard, styles as s } from '@/features/ui/kit';
import { num } from '@/features/ui/format';
import { listOf, useResource } from '@/features/ui/use-resource';
import { ChannelCard, type ChannelRow } from './components/ChannelCard';
import { SetupWizard, type Channel } from './components/SetupWizard';

const ORDER: Channel[] = ['EMAIL', 'SMS', 'WHATSAPP'];

export function ChannelsScreen() {
  const load = useCallback(async () => {
    const res = await api<unknown>('/admin/channels');
    const rows = listOf<ChannelRow>(res);
    const configured = Number((res as { configuredCount?: number } | null)?.configuredCount ?? rows.filter((r) => r.configured).length);
    return { rows, configured };
  }, []);

  const { data, error, loading, reload } = useResource(load, []);

  const [setup, setSetup] = useState<Channel | null>(null);
  const [revoke, setRevoke] = useState<ChannelRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const rows = data?.rows ?? [];
  const byChannel = (ch: Channel): ChannelRow =>
    rows.find((r) => r.channel === ch) ?? { channel: ch, configured: false, endpointHost: null, updatedAt: null };

  async function doRevoke() {
    if (!revoke) return;
    if (reason.trim().length < 3) {
      setActionError('اكتب سبب الإلغاء — 3 حروف على الأقل. السبب بيتسجل في سجل النشاط.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await api(`/admin/channels/${revoke.channel}`, { method: 'DELETE', body: { reason: reason.trim() } });
      setRevoke(null);
      setReason('');
      setOk('اتلغى إعداد القناة. الإرسال عليها بقى مرفوض لحد ما تحط إعداد جديد.');
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.page}>
      <PageHeader
        kicker="الإدارة"
        title="الإرسال والتنبيهات"
        subtitle="من هنا تحدد القنوات اللي المكتب بيبعت منها التنبيهات. أي قناة من غير إعداد، التنبيهات مش هتخرج منها."
      />
      <AdminNav />

      {error ? (
        <Notice
          tone="error"
          action={
            <button type="button" className={s.btnGhost} onClick={() => reload()}>
              إعادة المحاولة
            </button>
          }
        >
          {error}
        </Notice>
      ) : null}
      {ok ? <Notice tone="ok">{ok}</Notice> : null}

      <div className={s.statGrid} style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))', display: error ? 'none' : undefined }}>
        <StatCard
          label="قنوات مضبوطة"
          value={loading ? '…' : `${num(data?.configured ?? 0)} من 3`}
          hint="قناة واحدة على الأقل كافية لبدء الإرسال"
          tone={(data?.configured ?? 0) > 0 ? 'ok' : 'warn'}
          icon="✉"
        />
        <StatCard
          label="حالة الإرسال"
          value={loading ? '…' : (data?.configured ?? 0) > 0 ? 'شغّال' : 'واقف'}
          hint={(data?.configured ?? 0) > 0 ? 'التنبيهات بتخرج من القنوات المضبوطة' : 'مفيش قناة جاهزة — التنبيهات مش هتخرج'}
          tone={(data?.configured ?? 0) > 0 ? 'ok' : 'red'}
          icon="◔"
        />
      </div>

      <Card title="القنوات" aside={<span className={s.statHint}>الحالة من الخادم</span>}>
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className={s.skel} style={{ height: 64 }} />
            <div className={s.skel} style={{ height: 64 }} />
            <div className={s.skel} style={{ height: 64 }} />
          </div>
        ) : error ? (
          <Notice tone="error">تعذّر تحميل حالة القنوات — الحالة تحت مش معروفة، مش «غير مهيّأة».</Notice>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {ORDER.map((ch) => (
              <ChannelCard
                key={ch}
                row={byChannel(ch)}
                onSetup={() => {
                  setOk(null);
                  setSetup(ch);
                }}
                onRevoke={() => {
                  setOk(null);
                  setActionError(null);
                  setReason('');
                  setRevoke(byChannel(ch));
                }}
              />
            ))}
          </div>
        )}
      </Card>

      <Card title="إزاي التنبيه بيخرج">
        <ol
          style={{ margin: 0, paddingInlineStart: 18, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5, lineHeight: 1.8 }}
        >
          <li>
            <strong>الميعاد بيقرب.</strong> النظام بيراجع مواعيد الجلسات والمهام المتأخرة كل يوم.
          </li>
          <li>
            <strong>التنبيه بيتكتب.</strong> بيظهر في مركز التنبيهات جوه النظام، وبيتبعت على القناة المضبوطة.
          </li>
          <li>
            <strong>الموظف بيشوف اللي خرج.</strong> لو قناة اتلغت أو الإرسال اتوقف، الإعداد هنا بيوضّح كده قبل ما حد يعتمد على التنبيه.
          </li>
        </ol>
        <div style={{ marginTop: 12 }}>
          <Notice tone="warn">
            مفتاح الربط بيُخزَّن مشفّر ومش بيظهر تاني بعد الحفظ. لو المفتاح اتسرّب، الغي الإعداد من المنيو ثم اضبطه من جديد بمفتاح جديد.
          </Notice>
        </div>
      </Card>

      <Sheet
        open={setup !== null}
        onClose={() => setSetup(null)}
        title={setup ? `إعداد ${setup === 'EMAIL' ? 'البريد الإلكتروني' : setup === 'SMS' ? 'رسائل SMS' : 'واتساب'}` : ''}
        description="ثلاث خطوات، وبعدها القناة جاهزة."
      >
        {setup ? (
          <SetupWizard
            channel={setup}
            existing={byChannel(setup)}
            onClose={() => setSetup(null)}
            onDone={async () => {
              setSetup(null);
              setOk('تم تفعيل القناة. التنبيهات هتخرج منها من دلوقتي.');
              await reload();
            }}
          />
        ) : null}
      </Sheet>

      <ConfirmSheet
        open={revoke !== null}
        onClose={() => {
          setRevoke(null);
          setActionError(null);
        }}
        onConfirm={doRevoke}
        title="إلغاء إعداد القناة"
        body="الإعداد هيتشال، والتوكن المخزّن هيتلغى، والإرسال على القناة دي هيبقى مرفوض لحد ما تحط إعداد جديد. السبب بيتسجل في سجل النشاط."
        confirmWord="إلغاء"
        confirmLabel="إلغاء الإعداد"
        busy={busy}
        error={actionError}
      >
        <div className={s.field}>
          <label className={s.label} htmlFor="revoke-reason">
            سبب الإلغاء
          </label>
          <input
            id="revoke-reason"
            className={s.input}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="مثال: المزوّد اتغيّر"
          />
        </div>
      </ConfirmSheet>
    </div>
  );
}
