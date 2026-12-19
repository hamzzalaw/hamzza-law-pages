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

      <WebAuthnKeys />
      <TwoFactor />
    </div>
  );
}
