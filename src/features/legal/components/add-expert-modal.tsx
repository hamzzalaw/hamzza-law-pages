'use client';

import { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { Button, Input, Modal } from '@/components';

// إضافة خبير على مكتب: `POST /experts/offices/:id/experts` بياخد
// `name` (إلزامي) — `phone` — `specialty` — الحقول دي من رد الخادم نفسه.
export function AddExpertModal({
  open,
  officeId,
  officeName,
  onClose,
  onDone,
}: {
  open: boolean;
  officeId: string;
  officeName: string;
  onClose: () => void;
  onDone: (expertName: string) => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setName('');
    setPhone('');
    setSpecialty('');
    setError(null);
    setBusy(false);
  }

  async function submit() {
    const expertName = name.trim();
    if (!expertName) {
      setError('اسم الخبير مطلوب.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { name: expertName };
      if (phone.trim()) body.phone = phone.trim();
      if (specialty.trim()) body.specialty = specialty.trim();
      await api(`/experts/offices/${officeId}/experts`, { body });
      reset();
      onDone(expertName);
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
      title={`إضافة خبير — ${officeName}`}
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
          <Button variant="gold" onClick={submit} loading={busy}>
            سجّل الخبير
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <Input label="اسم الخبير" required value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم الخبير" />
        <Input
          label="التليفون"
          hint="اختياري."
          dir="ltr"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="01xxxxxxxxx"
        />
        <Input
          label="التخصص"
          hint="اختياري — زي: هندسة، محاسبة، طب شرعي."
          value={specialty}
          onChange={(e) => setSpecialty(e.target.value)}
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
