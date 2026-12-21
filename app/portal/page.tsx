'use client';

// دخول البوابة: الموكل مش بيدخل باسم ولا كلمة سر — بيستهلك الدعوة اللي المكتب
// بعتهاله. الرابط فيه `?t=`، والـAPI بيحوّله لجلسة ساعتين.

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { BASE_PATH } from '@/lib/base';
import { getPortalToken, portalApi, portalErrorText, setPortalToken } from '@/lib/portal-api';
import { Card, LoadingRows, Notice } from '@/features/ui/kit';
import s from './portal.module.css';

type Session = { token: string; expiresIn: number; nothingShared: boolean };

type Phase = 'opening' | 'no-link' | 'failed' | 'ready';

function PortalEntry() {
  const params = useSearchParams();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('opening');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const invite = params.get('t');
    // جلسة شغّالة بالفعل في نفس التاب: مش محتاج رابط تاني.
    if (getPortalToken()) {
      router.replace('/portal/cases');
      return;
    }
    if (!invite) {
      setPhase('no-link');
      return;
    }
    let alive = true;
    setPhase('opening');
    portalApi<Session>('/portal/session', { method: 'POST', body: { token: invite } })
      .then((res) => {
        if (!alive) return;
        setPortalToken(res.token);
        // شيل التوكن من العنوان فورًا: الرابط استعمال واحد، والـquery بتدخل
        // تاريخ المتصفح والـReferer لأي طلب خارجي من الصفحة.
        window.history.replaceState(null, '', `${BASE_PATH}/portal/`);
        setPhase('ready');
        router.replace('/portal/cases');
      })
      .catch((e) => {
        if (!alive) return;
        setMessage(portalErrorText(e));
        setPhase('failed');
      });
    return () => {
      alive = false;
    };
  }, [params, router]);

  if (phase === 'opening' || phase === 'ready') {
    return (
      <Card title="بنجهّز بوابتك">
        <LoadingRows rows={2} />
        <p className={s.lead}>ثانية واحدة، بنفتح الملف اللي المكتب شاركه معاك.</p>
      </Card>
    );
  }

  if (phase === 'no-link') {
    return (
      <Card title="الرابط ناقص">
        <p className={s.lead}>
          افتح الرابط اللي المكتب بعتهولك بالكامل — هو اللي فيه مفتاح الدخول. لو مفيش عندك رابط، اطلب من المكتب يبعتلك واحد.
        </p>
      </Card>
    );
  }

  return (
    <Card title="الرابط مش شغّال">
      <Notice tone="error">{message}</Notice>
      <p className={s.lead}>
        كل رابط بيشتغل مرة واحدة وبينتهي بعد فترة. اطلب من المكتب رابط جديد، وهيوصلّك على نفس الطريقة اللي وصلك بيها ده.
      </p>
    </Card>
  );
}

export default function PortalPage() {
  return (
    <Suspense
      fallback={
        <Card title="بنجهّز بوابتك">
          <LoadingRows rows={2} />
        </Card>
      }
    >
      <PortalEntry />
    </Suspense>
  );
}
