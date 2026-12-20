'use client';

import { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { Button, Input, Modal } from '@/components';

// تسجيل مكتب خبراء: المسار بياخد تلات حقول بس (name, address, phone) —
// قايمة الحقول دي من رد الخادم نفسه لما بعتنا حقل غلط، مش من تخمين.
// الخبراء بيتسجلوا على المكتب من مسار تاني (`POST /experts/offices/:id/experts`)،
// فمفيش هنا حقل للخبراء.
export function AddOfficeModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (name: string) => void }) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setName('');
    setAddress('');
    setPhone('');
    setError(null);
    setBusy(false);
  }

  async function submit() {
    const officeName = name.trim();
    if (!officeName) {
      setError('اسم مكتب الخبراء مطلوب.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { name: officeName };
      if (address.trim()) body.address = address.trim();
      if (phone.trim()) body.phone = phone.trim();
      await api('/experts/offices', { body });
      reset();
      onDone(officeName);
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
      title="إضافة مكتب خبراء"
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
            سجّل المكتب
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <Input label="اسم المكتب" required value={name} onChange={(e) => setName(e.target.value)} placeholder="مكتب خبراء …" />
        <Input
          label="العنوان"
          hint="اختياري — بيظهر في كارت المكتب."
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="المدينة أو العنوان"
        />
        <Input
          label="التليفون"
          hint="اختياري."
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="01xxxxxxxxx"
          dir="ltr"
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
