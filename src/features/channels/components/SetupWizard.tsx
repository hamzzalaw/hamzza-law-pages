'use client';

import { useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { Field, Notice, Stepper, styles as s } from '@/features/ui/kit';
import { dateTime } from '@/features/ui/format';

export type Channel = 'EMAIL' | 'SMS' | 'WHATSAPP';

const COPY: Record<Channel, { name: string; sender: string; senderHint: string; where: string }> = {
  EMAIL: {
    name: 'البريد الإلكتروني',
    sender: 'بريد المُرسِل',
    senderHint: 'العنوان اللي التنبيهات هتظهر منه للموكلين والزملاء',
    where: 'التنبيهات هتوصل على بريد الموكل والزملاء.',
  },
  SMS: {
    name: 'رسائل SMS',
    sender: 'اسم المُرسِل',
    senderHint: 'الاسم اللي هيظهر على موبايل الموكل — 11 حرفًا على الأكثر',
    where: 'التنبيهات هتوصل رسالة قصيرة على موبايل الموكل.',
  },
  WHATSAPP: {
    name: 'واتساب',
    sender: 'رقم المُرسِل',
    senderHint: 'الرقم اللي المكتب بيبعت منه، بصيغة دولية',
    where: 'التنبيهات هتوصل رسالة واتساب على رقم الموكل.',
  },
};

export function SetupWizard({
  channel,
  existing,
  onClose,
  onDone,
}: {
  channel: Channel;
  existing?: { endpointHost?: string | null; updatedAt?: string | null; updatedByName?: string | null };
  onClose: () => void;
  onDone: () => void;
}) {
  const copy = COPY[channel];
  const [step, setStep] = useState(existing ? 1 : 0);
  const [endpoint, setEndpoint] = useState('');
  const [token, setToken] = useState('');
  const [sender, setSender] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const endpointLooksReal = useMemo(() => /^https:\/\/[^\s.]+\.[^\s]{2,}/i.test(endpoint.trim()), [endpoint]);
  const ready = endpointLooksReal && token.trim().length >= 8 && sender.trim().length > 0;

  const steps = ['القناة', 'بيانات الإرسال', 'المراجعة'];

  async function activate() {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/channels/${channel}`, {
        method: 'PUT',
        body: { config: { endpoint: endpoint.trim(), token: token.trim(), sender: sender.trim() } },
      });
      onDone();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Stepper steps={steps} current={step} />

      {step === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Notice tone="info">
            هتضبط قناة واحدة في كل مرة. بعد التفعيل، المكتب يقدر يبعت تنبيهات على {copy.name}.
          </Notice>
          <ol style={{ margin: 0, paddingInlineStart: 18, fontSize: 13, lineHeight: 2, color: 'var(--muted)' }}>
            <li>تختار القناة اللي المكتب متعاقد عليها.</li>
            <li>تكتب بيانات الحساب اللي مزوّد الخدمة بعتهالك.</li>
            <li>تراجع وتفعّل — وبعدها التنبيهات تبدأ تخرج.</li>
          </ol>
        </div>
      ) : null}

      {step === 1 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Field label="عنوان خدمة الإرسال" id="ch-endpoint" hint="الرابط اللي مزوّد الخدمة بعته لك — بيبدأ بـ https">
            <input
              id="ch-endpoint"
              className={s.input}
              dir="ltr"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              placeholder="https://"
              autoComplete="off"
            />
          </Field>
          {endpoint && !endpointLooksReal ? (
            <span style={{ fontSize: 11.5, color: '#a8372f' }}>العنوان لازم يبدأ بـ https ويكون رابط كامل.</span>
          ) : null}
          <Field label="مفتاح الربط" id="ch-token" hint="المفتاح السري اللي مزوّد الخدمة بعته لك — بيتخزن مشفّر ومش بيظهر تاني">
            <input
              id="ch-token"
              className={s.input}
              dir="ltr"
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <Field label={copy.sender} id="ch-sender" hint={copy.senderHint}>
            <input
              id="ch-sender"
              className={s.input}
              dir={channel === 'EMAIL' ? 'ltr' : 'rtl'}
              value={sender}
              onChange={(e) => setSender(e.target.value)}
            />
          </Field>
          {error ? <Notice tone="error">{error}</Notice> : null}
        </div>
      ) : null}

      {step === 2 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Notice tone="info">{copy.where}</Notice>
          <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 14px', margin: 0, fontSize: 13 }}>
            <dt style={{ color: 'var(--muted)' }}>القناة</dt>
            <dd style={{ margin: 0, fontWeight: 700 }}>{copy.name}</dd>
            <dt style={{ color: 'var(--muted)' }}>{copy.sender}</dt>
            <dd style={{ margin: 0, fontWeight: 700 }}>{sender || '—'}</dd>
            <dt style={{ color: 'var(--muted)' }}>الوجهة</dt>
            <dd style={{ margin: 0 }} dir="ltr" className={s.mono}>
              {safeHost(endpoint) ?? '—'}
            </dd>
            <dt style={{ color: 'var(--muted)' }}>مفتاح الربط</dt>
            <dd style={{ margin: 0 }}>محفوظ ومش بيظهر</dd>
          </dl>
          {existing?.updatedAt ? (
            <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              في إعداد قديم من {dateTime(existing.updatedAt)}
              {existing.updatedByName ? ` — عمله ${existing.updatedByName}` : ''}. التفعيل بيستبدله.
            </span>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </div>
      ) : null}

      <div className={s.row} style={{ justifyContent: 'space-between', borderTop: '1px solid var(--line)', paddingTop: 14 }}>
        <button type="button" className={s.btnQuiet} onClick={onClose} disabled={busy}>
          إلغاء
        </button>
        <div className={s.row}>
          {step > 0 ? (
            <button type="button" className={s.btnGhost} onClick={() => setStep(step - 1)} disabled={busy}>
              السابق
            </button>
          ) : null}
          {step < 2 ? (
            <button type="button" className={s.btnGold} onClick={() => setStep(step + 1)} disabled={step === 1 && !ready}>
              التالي
            </button>
          ) : (
            <button type="button" className={s.btnGold} onClick={activate} disabled={busy || !ready}>
              {busy ? 'جارٍ التفعيل…' : 'تفعيل القناة'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function safeHost(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}
