'use client';

// رسائل الموكل: المحادثة مع المكتب.
//
// قراءة الخيط بتعلّم رسايل المكتب مقروءة عند الموكل (الـAPI بيعمل ده في GET).
// الشاشة بتقرا من `GET /api/portal/messages` وبتبعت بـPOST. لو المكتب مقفّل
// الرسائل، الـAPI بيرد 403 برسالته — والشاشة بتعرضها كحالة، مش كعطل.

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Card, EmptyState, LoadingRows, Notice } from '@/features/ui/kit';
import { dateYMD, timeHM } from '@/features/ui/format';
import { getPortalToken, portalApi, portalErrorText, portalStatus } from '@/lib/portal-api';
import s from '../portal.module.css';

type Msg = { id: string; authorType: 'CLIENT' | 'OFFICE'; body: string; createdAt: string };

export default function PortalMessagesPage() {
  const [messages, setMessages] = useState<Msg[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gated, setGated] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    if (!getPortalToken()) {
      setError('الجلسة مش مفتوحة. افتح الرابط اللي المكتب بعتهولك.');
      setMessages([]);
      return;
    }
    try {
      const res = await portalApi<{ messages?: Msg[] }>('/portal/messages');
      setMessages(Array.isArray(res.messages) ? res.messages : []);
      setGated(false);
      setError(null);
    } catch (e) {
      if (portalStatus(e) === 403) {
        setGated(true);
        setMessages([]);
        setError(null);
        return;
      }
      setError(portalErrorText(e));
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    setSendError(null);
    try {
      const row = await portalApi<Msg>('/portal/messages', { method: 'POST', body: { body } });
      setMessages((prev) => [...(prev ?? []), row]);
      setText('');
    } catch (e) {
      // الرسالة اللي مابعتتش لازم تتقال: النص اللي كتبه المستخدم لسه في الخانة.
      setSendError(portalErrorText(e));
    } finally {
      setSending(false);
    }
  };

  if (messages === null) {
    return (
      <Card title="الرسائل">
        <LoadingRows rows={3} />
      </Card>
    );
  }

  if (gated) {
    return (
      <Card title="الرسائل لسه مش متاحة">
        <p className={s.lead}>المكتب لسه ما فعّلش الرسائل معاك. ده اختيار المكتب مش عطل — لما يفعّلها هتلاقي المحادثة هنا.</p>
        <p className={s.lead}>
          <Link href="/portal/cases">العودة لقضاياك</Link>
        </p>
      </Card>
    );
  }

  return (
    <>
      <div>
        <div className={s.hello}>المحادثة</div>
        <h1 className={s.h1}>رسائلي</h1>
        <p className={s.lead}>أي رسالة بتكتبها هنا بتوصل المكتب. المكتب بيرد في نفس المكان.</p>
      </div>

      {error ? (
        <Notice tone="error" action={<button type="button" className={s.docBtn} onClick={() => void load()}>إعادة المحاولة</button>}>
          {error}
        </Notice>
      ) : null}

      {!error && messages.length === 0 ? (
        <EmptyState title="مفيش رسائل لسه" body="اكتب أول رسالة للمكتب من الخانة تحت. المحادثة كلها بتتحفظ هنا بترتيبها." />
      ) : null}

      {messages.length > 0 ? (
        <Card title="المحادثة">
          <div className={s.thread}>
            {messages.map((m) => (
              <div key={m.id} className={m.authorType === 'CLIENT' ? s.bubbleMe : s.bubbleOffice}>
                <div className={s.bubbleHead}>{m.authorType === 'CLIENT' ? 'أنا' : 'المكتب'}</div>
                <div className={s.bubbleBody}>{m.body}</div>
                <div className={s.bubbleTime}>
                  {dateYMD(m.createdAt)} — {timeHM(m.createdAt)}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
        </Card>
      ) : null}

      <Card title="اكتب رسالة">
        {sendError ? <Notice tone="error">{sendError}</Notice> : null}
        <label className={s.srOnly} htmlFor="portal-msg">
          نص الرسالة
        </label>
        <textarea
          id="portal-msg"
          className={s.composer}
          rows={3}
          maxLength={4000}
          value={text}
          placeholder="اكتب رسالتك للمكتب…"
          onChange={(e) => setText(e.target.value)}
        />
        <div className={s.composerRow}>
          <button type="button" className={s.sendBtn} disabled={sending || !text.trim()} onClick={() => void send()}>
            {sending ? 'بنبعت…' : 'إرسال'}
          </button>
          <span className={s.docMeta}>{text.trim().length} من ٤٠٠٠ حرف</span>
        </div>
      </Card>
    </>
  );
}
