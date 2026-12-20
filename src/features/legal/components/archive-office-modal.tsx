'use client';

import { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { Alert, Button, Modal, Textarea } from '@/components';

// أرشفة مكتب خبراء: المسار `POST /experts/offices/:id/archive` وبياخد `reason` بس.
// الأرشفة بتشيل المكتب من القايمة، ومش بتمسحه — فالشاشة بتقول ده قبل التنفيذ،
// وبتعرض رسالة الخادم زي ما هي لو رفض (٤٠٩ بيسّمّي الإحالات القائمة).
export function ArchiveOfficeModal({
  open,
  officeName,
  officeId,
  onClose,
  onDone,
}: {
  open: boolean;
  officeName: string;
  officeId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setReason('');
    setError(null);
    setBusy(false);
  }

  async function submit() {
    if (!reason.trim()) {
      setError('السبب مطلوب — الأرشفة بتتسجل في سجل المكتب بسببها.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/experts/offices/${officeId}/archive`, { body: { reason: reason.trim() } });
      reset();
      onDone();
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
        reset();
        onClose();
      }}
      title="أرشفة مكتب خبراء"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              reset();
              onClose();
            }}
            disabled={busy}
          >
            إلغاء
          </Button>
          <Button variant="danger" onClick={submit} loading={busy}>
            أرشف المكتب
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <Alert tone="warning" title={`هتأرشف «${officeName}»`}>
          المكتب هيختفي من قايمة الخبراء ومش هينفع تحيل عليه قضية جديدة. البيانات بتفضل محفوظة — الأرشفة مش مسح. لو فيه إحالات قائمة على
          المكتب، الخادم بيرفض ويسمّيها.
        </Alert>
        <Textarea label="سبب الأرشفة" hint="إلزامي — بيتسجل مع الأرشفة." value={reason} onChange={(e) => setReason(e.target.value)} />
        {error ? (
          <div className="text-[12px] font-semibold" style={{ color: 'var(--danger)' }}>
            {error}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
