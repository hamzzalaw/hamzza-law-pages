'use client';

// إعدادات الوصول: GET/PATCH /settings/access. الشاشة بتعرض اللي الخادم بيرجّعه
// وبتبعت اللي اتغيّر بس، وبعد الحفظ بتقرا الرد من الخادم وتقارن بيه — مفيش قيمة
// بتتكتب على الشاشة من غير ما ترجع من الخادم.

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { arNum } from '@/lib/ar';
import { Flash, Spinner } from '@/components/ui';
import { AdminTabs } from '@/components/AdminTabs';

type Access = {
  sessionIdleMinutes?: number;
  requireTwoFactorForAdmin?: boolean;
  requireTwoFactorAll?: boolean;
  // الباب المفتوح: أي حد معاه اللينك يدخل بالدور ده.
  openAccess?: boolean;
  openAccessRole?: string;
  loginUsername?: boolean;
  loginEmail?: boolean;
  loginPhoneOtp?: boolean;
  allowSelfRegistration?: boolean;
  forcePasswordChange?: boolean;
  poaExpiryWarningDays?: number;
  capabilities?: Record<string, boolean>;
};

const MIN_IDLE = 5;
// الخادم بيقبل لحد ٤٣٢٠٠ دقيقة (٣٠ يوم). الشاشة كانت بترفض فوق ١٤٤٠ وهي ساكتة.
const MAX_IDLE = 43200;

export default function AdminAccessPage() {
  const [data, setData] = useState<Access | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [idle, setIdle] = useState('');
  const [twoFa, setTwoFa] = useState(false);
  const [twoFaAll, setTwoFaAll] = useState(false);
  const [openAccess, setOpenAccess] = useState(false);
  const [openRole, setOpenRole] = useState<'ADMIN' | 'LAWYER'>('LAWYER');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<Access>('/settings/access');
      setData(res ?? null);
      setIdle(String(res?.sessionIdleMinutes ?? ''));
      setTwoFa(Boolean(res?.requireTwoFactorForAdmin));
      setTwoFaAll(Boolean(res?.requireTwoFactorAll));
      setOpenAccess(Boolean(res?.openAccess));
      setOpenRole(res?.openAccessRole === 'ADMIN' ? 'ADMIN' : 'LAWYER');
    } catch (e) {
      setError(errorText(e));
      setData(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const n = Number(idle);
      if (!Number.isFinite(n) || n < MIN_IDLE || n > MAX_IDLE) {
        throw new Error(`مدة الخمول لازم تكون بين ${arNum(MIN_IDLE)} و${arNum(MAX_IDLE)} دقيقة.`);
      }
      const body: Record<string, unknown> = {};
      if (n !== data?.sessionIdleMinutes) body.sessionIdleMinutes = n;
      if (twoFa !== Boolean(data?.requireTwoFactorForAdmin)) body.requireTwoFactorForAdmin = twoFa;
      if (twoFaAll !== Boolean(data?.requireTwoFactorAll)) body.requireTwoFactorAll = twoFaAll;
      if (openAccess !== Boolean(data?.openAccess)) body.openAccess = openAccess;
      if (openRole !== (data?.openAccessRole === 'ADMIN' ? 'ADMIN' : 'LAWYER')) body.openAccessRole = openRole;
      if (Object.keys(body).length === 0) throw new Error('مفيش تغيير بيحفظ.');
      const res = await api<Access>('/settings/access', { method: 'PATCH', body });
      // الرد هو الحكم: بنعرض القيم اللي رجعت منه، مش اللي كتبناها.
      setData(res ?? null);
      setIdle(String(res?.sessionIdleMinutes ?? n));
      setTwoFa(Boolean(res?.requireTwoFactorForAdmin));
      setTwoFaAll(Boolean(res?.requireTwoFactorAll));
      const door = res?.openAccess
        ? `الباب المفتوح شغّال — أي حد معاه اللينك داخل كـ${res?.openAccessRole === 'ADMIN' ? 'أدمن' : 'محامي'} على المكتب.`
        : 'الباب المفتوح مقفول.';
      setOk(`اتحفظ. ${door} مدة الخمول ${arNum(Number(res?.sessionIdleMinutes ?? n))} دقيقة${res?.requireTwoFactorForAdmin ? '، والتحقق بخطوتين إجباري للمديرين' : '، والتحقق بخطوتين اختياري للمديرين'}.`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[26px]">إعدادات الوصول</h1>
        <p className="muted mt-1">مدة الخمول اللي بعدها الجلسة بتقفل، ومفتاح التحقق بخطوتين للمديرين.</p>
      </header>

      <AdminTabs />
      <Flash ok={ok} error={error} />

      {!data && !error ? <Spinner /> : null}

      {data ? (
        <section className="card card-pad space-y-4">
          <label className="block">
            <span className="text-sm font-semibold">مدة الخمول (بالدقايق) — من {arNum(MIN_IDLE)} لـ{arNum(MAX_IDLE)}</span>
            <input
              className="input mt-1 w-40"
              inputMode="numeric"
              value={idle}
              onChange={(e) => setIdle(e.target.value.replace(/[^\d]/g, ''))}
            />
            <span className="muted mt-1 block text-xs">الجلسة بتقفل بعد المدة دي من غير نشاط. المحفوظ حاليًا: {arNum(Number(data.sessionIdleMinutes ?? 0))} دقيقة.</span>
          </label>

          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={twoFa} onChange={(e) => setTwoFa(e.target.checked)} />
            <span className="text-sm">
              التحقق بخطوتين إجباري للمديرين
              <span className="muted mt-1 block text-xs">
                {data.capabilities?.loginPhoneOtp ? 'الخادم بيدعم التحقق بالهاتف كمان.' : 'الخادم مش مفعّل عليه التحقق بالهاتف على الحساب ده.'}
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={twoFaAll} onChange={(e) => setTwoFaAll(e.target.checked)} />
            <span className="text-sm">
              التحقق بخطوتين إجباري على كل المستخدمين
              <span className="muted mt-1 block text-xs">بيطبّق على كل الحسابات في المكتب، مش المديرين بس.</span>
            </span>
          </label>

          <div className="space-y-2 rounded-lg border p-3" style={{ borderColor: openAccess ? 'var(--warning-border)' : 'var(--border)', background: openAccess ? 'var(--warning-bg)' : 'transparent' }}>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={openAccess} onChange={(e) => setOpenAccess(e.target.checked)} />
              <span className="text-sm font-semibold">
                الباب المفتوح (دخول من غير كلمة سر)
                <span className="muted mt-1 block text-xs font-normal">أي حد معاه لينك الموقع بيدخل على المكتب بالدور اللي تحت، من غير حساب.</span>
              </span>
            </label>
            <label className="block text-sm">
              <span className="muted">الدور اللي بيدخل بيه</span>
              <select className="input mt-1 w-56" value={openRole} onChange={(e) => setOpenRole(e.target.value === 'ADMIN' ? 'ADMIN' : 'LAWYER')} disabled={!openAccess}>
                <option value="LAWYER">محامي</option>
                <option value="ADMIN">أدمن</option>
              </select>
            </label>
            {openAccess ? (
              <p className="text-xs font-semibold" style={{ color: 'var(--warning)' }}>
                تحذير قبل الحفظ: أي حد معاه اللينك هيبقى داخل بالدور ده ({openRole === 'ADMIN' ? 'أدمن' : 'محامي'}) على مكتبك.
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-gold" disabled={busy} onClick={save}>
              {busy ? '…' : 'حفظ'}
            </button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={load}>
              إعادة القراءة من الخادم
            </button>
          </div>

          <div className="border-t pt-3 text-xs" style={{ borderColor: 'var(--line)' }}>
            <div className="muted mb-1">باقي الإعدادات (من الخادم، للعرض):</div>
            <ul className="space-y-1">
              <li>الدخول باسم المستخدم: {data.loginUsername ? 'مفعّل' : 'مقفول'}</li>
              <li>الدخول بالبريد: {data.loginEmail ? 'مفعّل' : 'مقفول'}</li>
              <li>الدخول بكود الهاتف: {data.loginPhoneOtp ? 'مفعّل' : 'مقفول'}</li>
              <li>تسجيل حساب بنفسه: {data.allowSelfRegistration ? 'مسموح' : 'ممنوع'}</li>
              <li>إجبار تغيير كلمة السر: {data.forcePasswordChange ? 'مفعّل' : 'مقفول'}</li>
              <li>تنبيه انتهاء التوكيل: قبل {arNum(Number(data.poaExpiryWarningDays ?? 0))} يوم</li>
            </ul>
          </div>
        </section>
      ) : null}
    </div>
  );
}
