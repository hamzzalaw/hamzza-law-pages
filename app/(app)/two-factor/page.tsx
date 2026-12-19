'use client';

// مسار /two-factor اللي التدقيق بيطلبه (A07). نفس شاشة التحقق بخطوتين الموجودة
// على /account/security — مصدر واحد للمكوّن، ومسارين للوصول.

import { TwoFactor } from '@/components/TwoFactor';

export default function TwoFactorPage() {
  return <TwoFactor />;
}
