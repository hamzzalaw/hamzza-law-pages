'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { Alert, Button, Modal, Select, Textarea } from '@/components';
import { DateField } from '@/features/ui/date-field';
import { dateYMD, todayYMD } from '@/features/ui/format';

// طرق الإعلان اللي الخادم بيقبلها. التسميات دي هي نفسها اللي بيرجعها في
// `methodLabelAr` بعد التسجيل — والسجل بيعرض النص اللي رجع من الخادم، مش نص الواجهة.
const METHODS = [
  { value: 'BAILIFF', label: 'إعلان على يد محضر' },
  { value: 'PUBLICATION', label: 'إعلان بالنشر' },
  { value: 'ELECTRONIC', label: 'إعلان إلكتروني' },
  { value: 'OTHER', label: 'طريقة تانية' },
] as const;

type SessionOption = {
  id: string;
  startsAt?: string | null;
  statusLabel?: string | null;
  courtName?: string | null;
  courtroom?: string | null;
};

// تسجيل إعلان التجديد بعد الشطب.
//
// الخادم بيرفض التجديد من غير جلسة على القضية نفسها (رسالته بتقول المسار)،
// فالشاشة بتعرض المسار ده كزرار بدل ما تعرض رسالة خطأ: «احجز الجلسة» بيوّدي
// على شاشة الجلسات متفلترة على القضية.
//
// والخادم بيقول `caseStatusUnchanged` — يعني تسجيل الإعلان مش بيغيّر حالة القضية.
// عشان كده نص التأكيد هنا بيقول إن الإعلان والجلسة اتسجلوا، ومش بيقول إن القضية اتجددت.
export function RenewalModal({
  open,
  onClose,
  deadlineId,
  caseId,
  caseLabel,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  deadlineId: string;
  caseId: string;
  caseLabel: string;
  onDone: (result: { outsideWindow: boolean; methodLabelAr: string | null }) => void;
}) {
  const [sessions, setSessions] = useState<SessionOption[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState('');
  const [notifiedAt, setNotifiedAt] = useState(todayYMD());
  const [method, setMethod] = useState<string>('BAILIFF');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setLoadError(null);
    setSessions(null);
    try {
      const res = await api<{ items: SessionOption[] }>(`/sessions?caseId=${encodeURIComponent(caseId)}&limit=50`);
      const items = res.items ?? [];
      setSessions(items);
      setSessionId((current) => current || items[0]?.id || '');
    } catch (e) {
      setLoadError(errorText(e));
    }
  }, [caseId]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotes('');
    setNotifiedAt(todayYMD());
    setSessionId('');
    setMethod('BAILIFF');
    loadSessions();
  }, [open, loadSessions]);

  const noSessions = sessions !== null && sessions.length === 0;

  async function submit() {
    if (!sessionId) {
      setError('اختار الجلسة اللي اتسجل عليها الإعلان.');
      return;
    }
    if (!notifiedAt) {
      setError('اكتب تاريخ الإعلان.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ outsideWindow?: boolean; methodLabelAr?: string | null }>(`/deadlines/${deadlineId}/renewal`, {
        body: {
          sessionId,
          notifiedAt,
          method,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      });
      onDone({
        outsideWindow: res?.outsideWindow === true,
        methodLabelAr: typeof res?.methodLabelAr === 'string' ? res.methodLabelAr : null,
      });
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (busy) return;
        onClose();
      }}
      title="تسجيل إعلان التجديد"
      width={560}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button variant="gold" onClick={submit} loading={busy} disabled={noSessions || sessions === null}>
            سجّل الإعلان
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
          قضية {caseLabel} — الإعلان بيتسجل على جلسة موجودة على القضية.
        </div>

        {loadError ? <Alert tone="danger">{loadError}</Alert> : null}

        {noSessions ? (
          <Alert tone="info" title="مفيش جلسة على القضية دي">
            التجديد بيتسجل على جلسة، والخادم بيرفض من غيرها. احجز الجلسة الأول من شاشة الجلسات وبعدين ارجع سجّل الإعلان.
            <div className="mt-2">
              <Link href={`/sessions?caseId=${encodeURIComponent(caseId)}`} className="no-underline">
                <Button variant="gold">احجز الجلسة</Button>
              </Link>
            </div>
          </Alert>
        ) : null}

        {sessions && sessions.length > 0 ? (
          <Select
            label="الجلسة"
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            options={sessions.map((s) => ({
              value: s.id,
              label: [s.startsAt ? dateYMD(s.startsAt) : 'جلسة', s.courtName, s.courtroom, s.statusLabel].filter(Boolean).join(' · '),
            }))}
          />
        ) : null}

        <Select
          label="طريقة الإعلان"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          options={METHODS.map((m) => ({ value: m.value, label: m.label }))}
        />

        <DateField id="renewal-notified" label="تاريخ الإعلان" value={notifiedAt} onChange={(v) => setNotifiedAt(v ?? '')} />

        <Textarea
          label="ملاحظات"
          hint="اختياري — طريقة الإعلان أو رقمه أو أي تفصيل."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {error ? (
          <div className="text-[12px] font-semibold" style={{ color: 'var(--danger)' }}>
            {error}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
