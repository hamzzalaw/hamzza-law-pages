'use client';

// /login/2fa كان مسار مستقل لخطوة التحقق. الخطوة بقت جوه شاشة الدخول نفسها،
// فالمسار ده بقى تحويلة عشان أي لينك قديم ما يفتحش صفحة فاضية.

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function TwoFactorRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/login'); }, [router]);
  return (
    <main dir="rtl" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#05070D', color: '#EDE6D3', fontFamily: 'Cairo, system-ui, sans-serif', fontSize: 14 }}>
      جارٍ التحويل إلى شاشة الدخول…
    </main>
  );
}
