'use client';

// تسجيل مكتب جديد بكود دعوة. الشاشة دي بتفتح لزائر مش داخل، فمفيش جلسة ومفيش
// صلاحيات: الطلب بيروح لـ`POST /api/platform/register` ومش بيحتاج توكن.
//
// `firmCode` بيرجع **مرة واحدة بس** في رد النجاح — الموظفين بيدخلوا بيه، فلو
// المكتب ساب الشاشة من غير ما يسجّله، الرمز مش هيتعرض تاني. عشان كده النجاح
// مش رسالة صغيرة: صفحة كاملة فيها الرمز وكلام صريح إنه يتسجّل قبل ما يمشي.
import { useState } from 'react';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';

type Created = { firmId: string; firmNameAr: string; userId: string; username: string; firmCode: string };

const FIELD: React.CSSProperties = { width: '100%' };

export default function RegisterPage() {
  const [firmNameAr, setFirmNameAr] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [governorate, setGovernorate] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);

  const problems: Record<string, string> = {};
  if (firmNameAr.trim().length > 0 && firmNameAr.trim().length < 3) problems.firmNameAr = 'اسم المكتب ٣ حروف على الأقل.';
  if (ownerName.trim().length > 0 && ownerName.trim().length < 3) problems.ownerName = 'اسم صاحب المكتب ٣ حروف على الأقل.';
  if (email.trim().length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) problems.email = 'اكتب إيميل صحيح — هو نفسه اسم الدخول.';
  if (password.length > 0 && password.length < 10) problems.password = 'كلمة السر ١٠ حروف على الأقل.';
  const ready =
    firmNameAr.trim().length >= 3 &&
    ownerName.trim().length >= 3 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
    password.length >= 10 &&
    inviteCode.trim().length > 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!ready) {
      setError('راجع الحقول الناقصة تحت — كلها مطلوبة ما عدا المحافظة.');
      return;
    }
    setBusy(true);
    try {
      const res = await api<Created>('/platform/register', {
        method: 'POST',
        body: {
          firmNameAr: firmNameAr.trim(),
          ownerName: ownerName.trim(),
          email: email.trim(),
          password,
          governorate: governorate.trim() || undefined,
          inviteCode: inviteCode.trim(),
        },
      });
      setCreated(res);
      setPassword('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403) setError('التسجيل مقفول — النظام بيفتح المكاتب بكود دعوة من إدارة المنصة. راجع الكود.');
        else if (err.status === 409) setError('الإيميل ده مستخدم بالفعل — جرّب إيميل تاني أو ادخل بحسابك.');
        else if (err.status === 400) setError(err.body?.message ? String(err.body.message) : 'فيه حقل ناقص أو غير صالح — راجع البيانات.');
        else setError('حصلت مشكلة عند التسجيل. البيانات اللي كتبتها لسه هنا — جرّب تاني.');
      } else {
        setError('مش قادر أوصل للخادم. اتأكد من الاتصال وجرّب تاني.');
      }
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <div className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 p-5" dir="rtl">
        <div className="card card-pad space-y-3">
          <h1 className="h-title">المكتب اتسجل — سجّل رمز المكتب دلوقتي</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            مكتب «{created.firmNameAr}» جاهز. اسم الدخول بتاعك هو إيميلك: <span dir="ltr">{created.username}</span>
          </p>
          <div className="rounded-xl border border-[var(--border)] p-4 text-center" style={{ background: 'var(--surface-sunken)' }}>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              رمز المكتب
            </div>
            <div className="my-2 text-2xl font-extrabold tracking-[0.2em]" dir="ltr">
              {created.firmCode}
            </div>
            <button
              type="button"
              className="btn-ghost text-xs"
              onClick={() => {
                void navigator.clipboard?.writeText(created.firmCode).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                });
              }}
            >
              {copied ? 'اتنسخ' : 'انسخ الرمز'}
            </button>
          </div>
          <p className="text-sm font-semibold text-danger">
            الرمز ده بيتعرض مرة واحدة بس. الموظفين بيدخلوا بيه — سجّله أو اطبعه قبل ما تسيب الصفحة، ومش هتقدر تشوفه تاني.
          </p>
          <Link className="btn-gold inline-flex justify-center" href="/login">
            الدخول للنظام
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 p-5" dir="rtl">
      <form className="card card-pad space-y-3" onSubmit={submit} noValidate>
        <h1 className="h-title">تسجيل مكتب جديد</h1>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          محتاج كود دعوة من إدارة المنصة. بعد التسجيل هتاخد رمز المكتب — بيه الموظفين بيدخلوا.
        </p>

        {error ? (
          <div role="alert" className="rounded-lg border px-3 py-2 text-sm text-danger" style={{ borderColor: 'var(--danger)', background: 'var(--danger-bg)' }}>
            {error}
          </div>
        ) : null}

        <label className="block">
          <span className="label">اسم المكتب *</span>
          <input className="input" style={FIELD} value={firmNameAr} onChange={(e) => setFirmNameAr(e.target.value)} aria-invalid={!!problems.firmNameAr || undefined} />
          {problems.firmNameAr ? <span className="mt-1 block text-[11px] font-semibold text-danger">{problems.firmNameAr}</span> : null}
        </label>

        <label className="block">
          <span className="label">اسم صاحب المكتب *</span>
          <input className="input" style={FIELD} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} aria-invalid={!!problems.ownerName || undefined} />
          {problems.ownerName ? <span className="mt-1 block text-[11px] font-semibold text-danger">{problems.ownerName}</span> : null}
        </label>

        <label className="block">
          <span className="label">الإيميل (اسم الدخول) *</span>
          <input className="input" style={FIELD} dir="ltr" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!problems.email || undefined} />
          {problems.email ? <span className="mt-1 block text-[11px] font-semibold text-danger">{problems.email}</span> : null}
        </label>

        <label className="block">
          <span className="label">كلمة السر *</span>
          <input className="input" style={FIELD} dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!problems.password || undefined} />
          {problems.password ? (
            <span className="mt-1 block text-[11px] font-semibold text-danger">{problems.password}</span>
          ) : (
            <span className="mt-1 block text-[11px]" style={{ color: 'var(--text-subtle)' }}>
              ١٠ حروف على الأقل.
            </span>
          )}
        </label>

        <label className="block">
          <span className="label">المحافظة</span>
          <input className="input" style={FIELD} value={governorate} onChange={(e) => setGovernorate(e.target.value)} />
          <span className="mt-1 block text-[11px]" style={{ color: 'var(--text-subtle)' }}>
            اختياري.
          </span>
        </label>

        <label className="block">
          <span className="label">كود الدعوة *</span>
          <input className="input" style={FIELD} dir="ltr" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} />
          <span className="mt-1 block text-[11px]" style={{ color: 'var(--text-subtle)' }}>
            من إدارة المنصة. مفيش طريقة تتأكد إنه صح غير إن التسجيل يعدي.
          </span>
        </label>

        <button className="btn-gold w-full justify-center" type="submit" disabled={busy}>
          {busy ? 'جارٍ التسجيل…' : 'سجّل المكتب'}
        </button>

        <p className="text-center text-sm">
          عندك حساب؟{' '}
          <Link className="font-semibold text-gold" href="/login">
            ادخل من هنا
          </Link>
        </p>
      </form>
    </div>
  );
}
