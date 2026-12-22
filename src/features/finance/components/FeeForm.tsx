'use client';

import { useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { Field, Notice, styles as s } from '@/features/ui/kit';
import { DateField } from '@/features/ui/date-field';

type CaseOption = { id: string; caseNumber: string; caseYear: number; subject?: string | null };

const EMPTY = { kind: 'FEE', title: '', amount: '', dueDate: '', caseId: '', general: false };

export function FeeForm({ onDone }: { onDone: () => void }) {
  const [draft, setDraft] = useState({ ...EMPTY });
  const [cases, setCases] = useState<CaseOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  // القايمة الفاضية كانت بتتقري «مفيش قضايا» حتى لما الطلب نفسه يفشل، فالبند
  // بيتحفظ على المكتب والمستخدم فاكر إنه ربطه بقضية. الفشل بقى حالة صريحة.
  const [casesFailed, setCasesFailed] = useState(false);
  // تاريخ استحقاق مكتوب ومش صحيح = الحفظ ممنوع، مش تحذير وبس.
  const [dueInvalid, setDueInvalid] = useState(false);

  useEffect(() => {
    api<{ items: CaseOption[] }>('/cases?limit=200')
      .then((res) => setCases(res?.items ?? []))
      .catch(() => {
        setCases([]);
        setCasesFailed(true);
      });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(draft.amount);
    if (!draft.title.trim()) return setError('اكتب بيان البند — كلمة واحدة تكفي.');
    if (!Number.isFinite(amount) || amount <= 0) return setError('المبلغ لازم يكون رقم أكبر من صفر.');
    if (dueInvalid) return setError('تاريخ الاستحقاق مش صحيح — صحّحه أو امسحه، وبعدها احفظ.');
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      // **البند العام مش بند «فاضي»:** الخادم بيقبل بند بلا قضية ولا موكل بقرار
      // (إيجار، كهربا، اشتراكات)، فالحقلين بيتشالوا من الجسم خالص — مش يتبعتوا
      // فاضي. الفاضي معناه «امسح/استخدم الافتراضي»، والغياب معناه «مالوش علاقة».
      const body: Record<string, unknown> = {
        kind: draft.kind,
        title: draft.title.trim(),
        amount,
        dueDate: draft.dueDate || null,
      };
      if (!draft.general && draft.caseId) body.caseId = draft.caseId;
      await api('/fees', { body });
      setDraft({ ...EMPTY });
      setOk('تم إضافة البند.');
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className={s.formGrid6}>
        <Field label="نوع البند" id="fee-kind">
          <select id="fee-kind" className={s.select} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>
            <option value="FEE">أتعاب</option>
            <option value="EXPENSE">مصروف</option>
          </select>
        </Field>
        <div className={s.span2}>
          <Field label="البيان" id="fee-title" hint="مثال: أتعاب المرافعة — دفعة أولى">
            <input
              id="fee-title"
              className={s.input}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="البيان"
            />
          </Field>
        </div>
        <Field label="المبلغ (جنيه)" id="fee-amount">
          <input
            id="fee-amount"
            className={s.input}
            type="number"
            min={1}
            step="0.01"
            inputMode="decimal"
            dir="ltr"
            value={draft.amount}
            onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
            placeholder="0"
          />
        </Field>
        <DateField
          id="fee-due"
          label="تاريخ الاستحقاق"
          value={draft.dueDate}
          onChange={(iso) => setDraft({ ...draft, dueDate: iso ?? '' })}
          hint="اختياري — اكتب السنة الأول: 2026/12/22"
          onInvalidChange={setDueInvalid}
        />
        <Field label="البند على إيه؟" id="fee-general" hint="البند العام = مصاريف المكتب اللي مالهاش قضية">
          <select
            id="fee-general"
            className={s.select}
            value={draft.general ? 'OFFICE' : 'CASE'}
            onChange={(e) =>
              setDraft({ ...draft, general: e.target.value === 'OFFICE', caseId: e.target.value === 'OFFICE' ? '' : draft.caseId })
            }
          >
            <option value="CASE">على قضية</option>
            <option value="OFFICE">بند عام على المكتب (إيجار، كهربا، اشتراكات)</option>
          </select>
        </Field>
        <Field label="القضية" id="fee-case" hint={draft.general ? 'البند العام مالوش قضية — الحقل مش بيتبعت للخادم' : 'اختار القضية'}>
          <select
            id="fee-case"
            className={s.select}
            value={draft.caseId}
            disabled={draft.general}
            onChange={(e) => setDraft({ ...draft, caseId: e.target.value })}
          >
            <option value="">بدون قضية</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.caseNumber} / {c.caseYear}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {casesFailed ? (
        <Notice tone="warn">تعذّر تحميل قضايا المكتب — مش هينفع تربط البند بقضية دلوقتي. البند هيتحفظ على المكتب، أو اقفل وجرّب تاني.</Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {ok ? <Notice tone="ok">{ok}</Notice> : null}

      <div className={s.row} style={{ justifyContent: 'flex-end' }}>
        <button type="submit" className={s.btnGold} disabled={busy || dueInvalid}>
          {busy ? 'جارٍ الحفظ…' : 'إضافة البند'}
        </button>
      </div>
    </form>
  );
}
