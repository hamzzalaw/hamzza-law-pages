'use client';

// مفاتيح الدخول بالبصمة/الوجه (WebAuthn) — للمستخدم نفسه، مش للأدمن.
//   POST /auth/webauthn/register/options {password} -> {challengeId, options}
//   POST /auth/webauthn/register/verify  {challengeId, credential, label} -> 201 {id, credentialId, label, keys}
//   GET  /auth/webauthn/keys -> {keys:[{id,label,transports,registeredAt,lastUsedAt,active,revokedAt,revokedReason,tag}], active}
//   POST /auth/webauthn/keys/:id/revoke {reason} -> {id, revoked, active}
// الخادم بيقبل ES256 (-7) بس، والاسم المعروض هو اللي راجع من الخادم مش اسم مخترع هنا.

import { useCallback, useEffect, useState } from 'react';
import { Fingerprint, Trash2, ShieldCheck } from 'lucide-react';
import { api, ApiError, errorText } from '@/lib/api';
import { d, dt } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { Spinner } from '@/components/ui';
import { deviceInfo } from '@/lib/device';

type Key = {
  id: string;
  label?: string | null;
  transports?: string[] | null;
  registeredAt?: string | null;
  lastUsedAt?: string | null;
  active?: boolean;
  revokedAt?: string | null;
  revokedReason?: string | null;
  tag?: string | null;
};

// base64url ↔ ArrayBuffer، وده الشكل اللي WebAuthn بياخده ويطلعه.
function b64urlToBuf(v: string): ArrayBuffer {
  const s = v.replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
function bufToB64url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

type PublicKeyOptions = {
  challenge: string;
  rp?: { id?: string; name?: string };
  user?: { id: string; name?: string; displayName?: string };
  pubKeyCredParams?: Array<{ type: 'public-key'; alg: number }>;
  timeout?: number;
  authenticatorSelection?: AuthenticatorSelectionCriteria;
  attestation?: AttestationConveyancePreference;
  excludeCredentials?: Array<{ id: string; type?: 'public-key'; transports?: AuthenticatorTransport[] }>;
};

export function WebAuthnKeys() {
  const [keys, setKeys] = useState<Key[] | null>(null);
  const [active, setActive] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [askPassword, setAskPassword] = useState(false);
  const [reasonFor, setReasonFor] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [supported, setSupported] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await api<{ keys: Key[]; active: boolean }>('/auth/webauthn/keys');
      setKeys(Array.isArray(res?.keys) ? res.keys : []);
      setActive(Boolean(res?.active));
      setError(null);
    } catch (e) {
      setError(errorText(e));
      setKeys([]);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && !window.PublicKeyCredential) setSupported(false);
    void load();
  }, [load]);

  async function register() {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const opts = await api<{ challengeId: string; options: PublicKeyOptions }>('/auth/webauthn/register/options', { body: { password } });
      setPassword('');
      setAskPassword(false);
      const pk = opts.options;
      // rp.id بيتبعت بس لو الخادم بعته: تمرير undefined مع exactOptionalPropertyTypes مرفوض.
      const exclude: PublicKeyCredentialDescriptor[] = (pk.excludeCredentials ?? []).map((c) => {
        const desc: PublicKeyCredentialDescriptor = { id: b64urlToBuf(c.id), type: 'public-key' };
        if (c.transports && c.transports.length) desc.transports = c.transports;
        return desc;
      });
      const rpEntity: PublicKeyCredentialRpEntity | undefined = pk.rp && pk.rp.name
        ? (pk.rp.id ? { id: pk.rp.id, name: pk.rp.name } : { name: pk.rp.name })
        : undefined;
      const created = (await navigator.credentials.create({
        publicKey: ({
          challenge: b64urlToBuf(pk.challenge),
          ...(rpEntity ? { rp: rpEntity } : {}),
          ...(pk.user && pk.user.id ? { user: { id: b64urlToBuf(pk.user.id), name: pk.user.name ?? '', displayName: pk.user.displayName ?? pk.user.name ?? '' } } : {}),
          pubKeyCredParams: pk.pubKeyCredParams?.length ? pk.pubKeyCredParams : [{ type: 'public-key', alg: -7 }],
          ...(pk.timeout ? { timeout: pk.timeout } : {}),
          ...(pk.authenticatorSelection ? { authenticatorSelection: pk.authenticatorSelection } : {}),
          ...(pk.attestation ? { attestation: pk.attestation } : {}),
          ...(exclude.length ? { excludeCredentials: exclude } : {}),
        } as PublicKeyCredentialCreationOptions),
      })) as PublicKeyCredential | null;
      if (!created) throw new Error('المتصفح مرجّعش مفتاح. جرّب تاني.');
      const r = created.response as AuthenticatorAttestationResponse;
      const info = deviceInfo();
      const label = info.deviceLabel || 'جهاز';
      const res = await api<{ id: string; label?: string; keys?: Key[] }>('/auth/webauthn/register/verify', {
        body: {
          challengeId: opts.challengeId,
          credential: {
            id: created.id,
            rawId: bufToB64url(created.rawId),
            type: created.type,
            response: {
              clientDataJSON: bufToB64url(r.clientDataJSON),
              attestationObject: bufToB64url(r.attestationObject),
              transports: typeof r.getTransports === 'function' ? r.getTransports() : undefined,
            },
            clientExtensionResults: created.getClientExtensionResults(),
          },
          label,
        },
      });
      setOk(`اتسجل مفتاح باسم «${res?.label || label}».`);
      await load();
    } catch (e) {
      if (e instanceof ApiError) setError(errorText(e));
      else if ((e as Error)?.name === 'NotAllowedError') setError('اتلغى تسجيل المفتاح من المتصفح.');
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const res = await api<{ id: string; revoked: boolean; active: boolean }>(`/auth/webauthn/keys/${id}/revoke`, { body: { reason } });
      setReasonFor(null);
      setReason('');
      setOk(res?.active ? 'اتلغى المفتاح.' : 'اتلغى المفتاح. مفيش مفتاح شغال تاني — الدخول بكلمة المرور بس.');
      await load();
    } catch (e) {
      // 409 معناها إن ده آخر مفتاح وآخر طريقة تحقق — بنعرض نص الخادم زي ما هو.
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card card-pad space-y-3">
      <div className="flex items-center gap-2">
        <Fingerprint size={18} aria-hidden />
        <h2 className="h-title">مفاتيح الدخول (بصمة / وجه)</h2>
      </div>
      <p className="muted text-sm">تسجيل مفتاح بيخليك تدخل من الجهاز ده ببصمتك بدل ما تكتب كود.</p>

      {!supported ? <p className="text-sm text-danger">المتصفح ده مش بيدعم مفاتيح الدخول.</p> : null}
      {error ? <div className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}>{error}</div> : null}
      {ok ? <div className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: 'var(--success-border)', background: 'var(--success-bg)', color: 'var(--success)' }}>{ok}</div> : null}

      {askPassword ? (
        <div className="space-y-2 rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
          <p className="text-sm">أكّد كلمة المرور الأول، وبعدها المتصفح هيطلب البصمة.</p>
          <input type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="كلمة المرور" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-gold" disabled={busy || password.length === 0} onClick={register}>
              {busy ? '…' : 'سجّل المفتاح'}
            </button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => { setAskPassword(false); setPassword(''); }}>
              إلغاء
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn-gold" disabled={busy || !supported} onClick={() => setAskPassword(true)}>
          <Fingerprint size={16} aria-hidden /> سجّل مفتاح
        </button>
      )}

      {keys === null ? <Spinner label="جارٍ تحميل المفاتيح…" /> : null}
      {keys && keys.length === 0 ? <p className="muted text-sm">مفيش مفاتيح مسجلة.</p> : null}
      {keys && keys.length > 0 ? (
        <ul className="space-y-2">
          {keys.map((k) => (
            <li key={k.id} className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 font-semibold">
                    <ShieldCheck size={15} aria-hidden />
                    {k.label || 'مفتاح بدون اسم'}
                    {k.active === false ? <span className="badge" style={{ background: 'var(--surface-sunken)', color: 'var(--text-muted)' }}>ملغي</span> : null}
                  </div>
                  <div className="muted mt-1 text-xs">
                    اتسجل: {k.registeredAt ? d(k.registeredAt) : '—'}
                    {' · آخر استخدام: '}
                    {k.lastUsedAt ? dt(k.lastUsedAt) : 'لسه ما استخدمش'}
                    {k.transports?.length ? ` · ${k.transports.join(' / ')}` : ''}
                  </div>
                </div>
                {k.active !== false ? (
                  reasonFor === k.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input className="input h-9 w-48" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="سبب الإلغاء (٣ أحرف على الأقل)" />
                      <button type="button" className="btn-err" disabled={busy || reason.trim().length < 3} onClick={() => revoke(k.id)}>
                        {busy ? '…' : 'تأكيد الإلغاء'}
                      </button>
                      <button type="button" className="btn-ghost" onClick={() => { setReasonFor(null); setReason(''); }}>إلغاء</button>
                    </div>
                  ) : (
                    <button type="button" className="btn-err" onClick={() => { setReasonFor(k.id); setReason(''); }}>
                      <Trash2 size={15} aria-hidden /> إلغاء المفتاح
                    </button>
                  )
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {active === false && keys && keys.length > 0 ? (
        <p className="muted text-xs">مفيش مفتاح شغال دلوقتي — الدخول بكلمة المرور{active === false ? '' : ''} بس.</p>
      ) : null}
    </section>
  );
}
