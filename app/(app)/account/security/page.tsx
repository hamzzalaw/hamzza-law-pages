'use client';

// أمان الحساب: المستخدم بيدير حسابه بنفسه — كلمة السر، مفاتيح الدخول بالبصمة،
// والتحقق بخطوتين. مفيش حاجة هنا محتاجة أدمن.
import Link from 'next/link';
import { TwoFactor } from '@/components/TwoFactor';
import { WebAuthnKeys } from '@/components/WebAuthnKeys';

export default function AccountSecurityPage() {
  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الحساب</div>
        <h1 className="display mt-2 text-[26px] sm:text-[30px]">أمان الحساب</h1>
        <p className="muted mt-1">كلمة المرور، ومفاتيح الدخول بالبصمة، والتحقق بخطوتين — كلها بتتدار من هنا.</p>
        <div className="mt-3">
          <Link href="/change-password" className="btn-ghost">تغيير كلمة المرور</Link>
        </div>
      </header>

      {/* الحماية بتقف فين — مكتوبة صريح مش مخفية. */}
      <section className="card card-pad text-sm" style={{ borderColor: 'var(--border)' }}>
        <h2 className="h-title mb-2">الكود بيتطلب فين؟</h2>
        <p className="muted">
          الكود بيتطلب على أي جهاز جديد. الجهاز اللي دخلت عليه قبل كده بيدخل بكلمة المرور لوحدها لمدة ٣٠ يوم —
          وتقدر تلغي كل الأجهزة من شاشة الجلسات.
        </p>
        <div className="mt-2">
          <Link href="/admin/devices" className="btn-ghost">شاشة الجلسات والأجهزة</Link>
        </div>
      </section>

      <WebAuthnKeys />
      <TwoFactor />
    </div>
  );
}
