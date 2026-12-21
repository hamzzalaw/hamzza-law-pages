'use client';

// دخول البوابة: الموكل مش بيدخل باسم ولا كلمة سر — بيستهلك الدعوة اللي المكتب
// بعتهاله. التوكن بيوصل في `?t=` (أو `#t=` بعد التحويل)، والـAPI بيحوّله لجلسة
// ساعتين. الـlayout بيشيله من العنوان قبل أي حاجة (app/portal/layout.tsx).

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { BASE_PATH } from '@/lib/base';
import { getPortalToken, portalApi, portalErrorText, portalStatus, setPortalToken } from '@/lib/portal-api';
import { Card, LoadingRows, Notice } from '@/features/ui/kit';
import s from './portal.module.css';

type Session = { token: string; expiresIn: number; nothingShared: boolean };

type Phase = 'opening' | 'no-link' | 'failed' | 'unavailable' | 'ready';

declare global {
  interface Window {
    __HL_PORTAL_INVITE__?: string;
  }
}

/** التوكن من الـlayout (اللي شاله من العنوان) أو من الـquery لو السكربت ماشتغلش. */
function inviteToken(params: URLSearchParams | null): string {
  if (typeof window !== 'undefined' && window.__HL_PORTAL_INVITE__) return window.__HL_PORTAL_INVITE__;
  const fromQuery = params?.get('t');
  if (fromQuery) return fromQuery;
  if (typeof window !== 'undefined') {
    const m = /[#&]t=([^&]+)/.exec(window.location.hash || '');
    if (m) return decodeURIComponent(m[1]);
  }
  return '';
}

function PortalEntry() {
  const params = useSearchParams();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('opening');
  const [message, setMessage] = useState('');

  useEffect(() => {
    // أول حاجة: نشيل التوكن من العنوان لو لسه موجود (السكربت في الـlayout
    // بيعملها عادةً قبل كده، وده احتياط لو الصفحة اتعرضت بطريقة تانية).
    const invite = inviteToken(params);
    if (typeof window !== 'undefined' && window.location.search.includes('t=')) {
      window.history.replaceState(null, '', `${BASE_PATH}/portal/`);
    }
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
        window.history.replaceState(null, '', `${BASE_PATH}/portal/`);
        setPhase('ready');
        router.replace('/portal/cases');
      })
      .catch((e) => {
        if (!alive) return;
        // 404 مش معناه إن الرابط غلط: معناه إن الخدمة نفسها مش موجودة على
        // الخادم (الـAPI لسه مش منشور). اتهام الرابط هنا بيكذّب المكتب.
        if (portalStatus(e) === 404) {
          setPhase('unavailable');
          return;
        }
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

  if (phase === 'unavailable') {
    return (
      <Card title="الخدمة مش متاحة دلوقتي">
        <Notice tone="warn">البوابة لسه مش مفعّلة على الخادم. الرابط اللي معاك سليم — المشكلة في الخدمة مش فيه.</Notice>
        <p className={s.lead}>جرّب تاني بعد شوية، ولو استمرت المشكلة كلّم المكتب وقوله «البوابة مش متاحة».</p>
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
