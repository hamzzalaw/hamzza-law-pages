'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { api, ApiError, errorText } from '@/lib/api';
import { Alert, Button, Input, Modal, Select } from '@/components';
import { DateField } from '@/features/ui/date-field';

type CaseHit = {
  id: string;
  caseNumber?: string | number | null;
  caseYear?: number | null;
  subject?: string | null;
  clientName?: string | null;
};
type Office = { id: string; name: string; experts: Array<{ id: string; name: string }> };

// Referring a case to an expert: the case comes from the server's own search, the
// expert from the office list, and the assignment is opened on the case itself.
export function ReferralModal({
  open,
  onClose,
  offices,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  offices: Office[];
  onDone: () => void;
}) {
  const [term, setTerm] = useState('');
  const [hits, setHits] = useState<CaseHit[] | null>(null);
  const [chosen, setChosen] = useState<CaseHit | null>(null);
  const [expertId, setExpertId] = useState('');
  const [appointmentAt, setAppointmentAt] = useState('');
  const [appointmentTime, setAppointmentTime] = useState('');
  const [deposit, setDeposit] = useState('');
  const [depositStatus, setDepositStatus] = useState('');
  const [notes, setNotes] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  // The contract takes an expertId or a whole officeId; offices with no expert on file
  // can still be assigned as an office.
  const experts = offices.flatMap((o) =>
    o.experts.length > 0
      ? o.experts.map((e) => ({ value: `expert:${e.id}`, label: `${e.name} — ${o.name}` }))
      : [{ value: `office:${o.id}`, label: `${o.name} — المكتب كله` }],
  );
  const picked = expertId.includes(':') ? expertId.split(':') : ['', ''];

  async function search() {
    if (!term.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const res = await api<{ cases?: CaseHit[] }>(`/search?q=${encodeURIComponent(term.trim())}`);
      setHits(res.cases ?? []);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSearching(false);
    }
  }

  async function submit() {
    if (!chosen || !picked[1]) {
      setError('اختار القضية والخبير الأول.');
      return;
    }
    if (deposit.trim() && !depositStatus) {
      setError('اختار حالة التأمين — المبلغ لوحده بيخلي الخادم يسجّل «مش مطلوب».');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { referredAt: new Date().toISOString().slice(0, 10) };
      if (picked[0] === 'expert') body.expertId = picked[1];
      else body.officeId = picked[1];
      // The office writes an assignment date, and a time when the expert named one; the API
      // wants a full instant. With no time the day starts at 00:00Z.
      if (appointmentAt) body.appointmentAt = `${appointmentAt}T${appointmentTime || '00:00'}:00Z`;
      if (deposit.trim()) {
        body.depositAmount = Number(deposit);
        body.depositStatus = depositStatus;
      } else {
        body.depositStatus = 'NOT_REQUIRED';
      }
      if (notes.trim()) body.notes = notes.trim();
      await api(`/cases/${chosen.id}/experts`, { body });
      setDone(true);
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? errorText(e) : 'تعذّرت الإحالة.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;
  const sheet = (
    <Modal
      open={open}
      onClose={onClose}
      title="إحالة قضية لخبير"
      width={560}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button variant="gold" onClick={done ? onClose : submit} loading={busy}>
            {done ? 'تمام' : 'افتح المأمورية'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Input label="ابحث عن القضية" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="رقم القضية أو اسم الموكل" />
          </div>
          <Button variant="ghost" onClick={search} loading={searching}>
            بحث
          </Button>
        </div>

        {hits && hits.length === 0 ? (
          <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            مفيش قضية بالاسم ده.
          </span>
        ) : null}

        {hits && hits.length > 0 ? (
          <ul className="m-0 flex max-h-44 list-none flex-col gap-1 overflow-y-auto p-0">
            {hits.map((hit) => (
              <li key={hit.id}>
                <button
                  type="button"
                  onClick={() => setChosen(hit)}
                  className="w-full rounded-lg px-3 py-2 text-start text-[12.5px] transition-colors"
                  style={{
                    border: `1px solid ${chosen?.id === hit.id ? 'var(--accent)' : 'var(--border)'}`,
                    background: chosen?.id === hit.id ? 'rgba(200,162,74,.12)' : 'transparent',
                  }}
                >
                  <span className="font-semibold">
                    {hit.caseNumber ?? ''} / {hit.caseYear ?? ''}
                  </span>
                  {hit.subject ? <span style={{ color: 'var(--text-muted)' }}> — {hit.subject}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {chosen ? (
          <span className="text-[12px] font-semibold" style={{ color: 'var(--accent-ink)' }}>
            القضية المختارة: {chosen.caseNumber} / {chosen.caseYear}
          </span>
        ) : null}

        <Select
          label="الخبير"
          value={expertId}
          onChange={(e) => setExpertId(e.target.value)}
          options={[{ value: '', label: 'اختار الخبير' }, ...experts]}
        />
        <div className="flex items-start gap-2">
          <div className="flex-1">
            <DateField
              id="referral-date"
              label="تاريخ التكليف"
              value={appointmentAt}
              onChange={(iso) => setAppointmentAt(iso ?? '')}
              hint="اختياري"
            />
          </div>
          <div className="w-[132px]">
            <Input
              label="الوقت"
              type="time"
              dir="ltr"
              value={appointmentTime}
              onChange={(e) => setAppointmentTime(e.target.value)}
              hint="اختياري"
            />
          </div>
        </div>
        <Input
          label="التأمين المطلوب"
          value={deposit}
          onChange={(e) => setDeposit(e.target.value.replace(/[^\d.]/g, ''))}
          inputMode="decimal"
          dir="ltr"
          hint="اختياري — لو المأمورية بتحتاج تأمين"
        />
        {deposit.trim() ? (
          <Select
            label="حالة التأمين"
            value={depositStatus}
            onChange={(e) => setDepositStatus(e.target.value)}
            options={[
              { value: '', label: 'اختار الحالة' },
              { value: 'UNPAID', label: 'غير مدفوع' },
              { value: 'PARTIALLY_PAID', label: 'مدفوع جزئيًا' },
              { value: 'PAID', label: 'مدفوع' },
            ]}
          />
        ) : null}
        <Input label="ملاحظات" value={notes} onChange={(e) => setNotes(e.target.value)} hint="اختياري" />

        {error ? <Alert tone="danger">{error}</Alert> : null}
        {done ? (
          <Alert tone="success">
            اتسجلت الإحالة. لو عايزها تظهر في علامة «قضايا الخبراء»، غيّر حالة القضية لـ«عند الخبراء» — العلامة بتشترط الحالة دي.
          </Alert>
        ) : null}
      </div>
    </Modal>
  );
  // Mounted on the document so the sheet is centred on the window, not inside the
  // scrolling content column.
  return typeof document === 'undefined' ? null : createPortal(sheet, document.body);
}
