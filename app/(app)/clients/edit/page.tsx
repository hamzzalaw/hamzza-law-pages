'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { DraftNote, rules, useLeaveGuard, useSmartForm } from '@/components/smartForm';
import { Err } from '@/components/CreateForms';
import { Spinner } from '@/components/ui';
import { useAuth } from '@/components/auth';
import { can } from '@/lib/permissions';

// تعديل الموكل — PATCH /api/clients/:id.
//
// الحقول اللي الخادم بيقراها في التعديل (apps/api/src/clients/clients.service.ts → update):
// fullName · primaryPhone · secondaryPhone · email · address · governorate · nationalId · notes.
// **`fileNumber` مش منهم**: الخادم بيرفضه بـ400 «حقل غير معروف» (مقصود — بيتولد وقت التسجيل)،
// فبيتعرض قراءة بس. **`clientType` منهم**: الخادم بيقبله وبيحفظه (مقاس على البيلد المنشور)،
// فبقى حقل بيتكتب مش سطر قراءة.
//
// `fullName` فاضي في الخادم = 400 «اسم الموكل غير صالح»، عشان كده إلزامي هنا.
// باقي الحقول `!== undefined` فالقيمة الفاضية بتمسحها فعلًا.

type ClientRecord = {
  id: string;
  fileNumber?: string | null;
  fullName?: string | null;
  clientType?: string | null;
  clientTypeLabel?: string | null;
  nationalId?: string | null;
  primaryPhone?: string | null;
  secondaryPhone?: string | null;
  email?: string | null;
  address?: string | null;
  governorate?: string | null;
  notes?: string | null;
};

// الخادم بيقبل ORGANIZATION في الإنشاء كمان، والفورم بيعرض اتنين بس.
// أي قيمة تالتة بتتعرض زي ما هي من غير ترجمة مخترعة.
const CLIENT_TYPE_LABEL: Record<string, string> = {
  INDIVIDUAL: 'فرد',
  COMPANY: 'شركة',
  ORGANIZATION: 'مؤسسة',
};

function ClientEditForm({ record }: { record: ClientRecord }) {
  const router = useRouter();

  const initial = useMemo(
    () => ({
      fullName: record.fullName ?? '',
      clientType: record.clientType ?? 'INDIVIDUAL',
      primaryPhone: record.primaryPhone ?? '',
      secondaryPhone: record.secondaryPhone ?? '',
      email: record.email ?? '',
      nationalId: record.nationalId ?? '',
      governorate: record.governorate ?? '',
      address: record.address ?? '',
      notes: record.notes ?? '',
    }),
    [record]
  );

  const f = useSmartForm(`client-edit-${record.id}`, initial, {
    fullName: [rules.required('الاسم بالكامل'), rules.minLen('الاسم بالكامل', 3)],
    primaryPhone: [rules.required('التليفون'), rules.phone('التليفون')],
    secondaryPhone: [rules.phone('تليفون آخر')],
    email: [rules.email('البريد')],
    nationalId: [rules.digits('الرقم القومي', 14)],
  });
  const { dialog } = useLeaveGuard(f.dirty);

  // **الفاضي في PATCH معناه «امسح» مش «سيبها»** — مقاس على الخادم: `address: ""` بيمسح
  // العنوان فعلًا، و`responsibleLawyerId: ""` بيشيل المحامي المسؤول. فبنبعت اللي اتغيّر بس:
  // الحقل اللي المستخدم مالمسوش مايتشالش أصلاً، ومستحيل يتمسح بالغلط.
  const changes = useMemo(() => {
    const out: Record<string, unknown> = {};
    const norm = (v?: string | null) => (v ?? '').trim();
    if (norm(f.values.fullName) !== norm(record.fullName)) out.fullName = f.values.fullName.trim();
    if ((f.values.clientType || 'INDIVIDUAL') !== (record.clientType || 'INDIVIDUAL')) out.clientType = f.values.clientType;
    if (norm(f.values.primaryPhone) !== norm(record.primaryPhone)) out.primaryPhone = f.values.primaryPhone.trim();
    if (norm(f.values.secondaryPhone) !== norm(record.secondaryPhone)) out.secondaryPhone = f.values.secondaryPhone.trim() || null;
    if (norm(f.values.email) !== norm(record.email)) out.email = f.values.email.trim() || null;
    if (norm(f.values.nationalId) !== norm(record.nationalId)) out.nationalId = f.values.nationalId.trim() || null;
    if (norm(f.values.governorate) !== norm(record.governorate)) out.governorate = f.values.governorate.trim() || null;
    if (norm(f.values.address) !== norm(record.address)) out.address = f.values.address.trim() || null;
    if (norm(f.values.notes) !== norm(record.notes)) out.notes = f.values.notes.trim() || null;
    return out;
  }, [f.values, record]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    f.setSubmitted(true);
    if (!f.valid) {
      setError('راجع الحقول المعلَّمة بالأحمر قبل الحفظ.');
      return;
    }
    if (Object.keys(changes).length === 0) {
      setError('مفيش تغيير — عدّل حقل الأول.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/clients/${record.id}`, { method: 'PATCH', body: changes });
      f.clearDraft();
      router.push(`/clients/view?id=${record.id}&saved=1`);
    } catch (err) {
      // رفض الخادم بيتعرض بنصه (نفس نمط باقي الشاشات) — مفيش رسالة بديلة من الواجهة.
      setError(errorText(err));
      setBusy(false);
    }
  }

  // خيارات النوع: القيمتين المعروفتين + القيمة الحالية لو مختلفة عنهم.
  const typeOptions = useMemo(() => {
    // القيم من ملحق enums في api-contracts.md (ClientType: INDIVIDUAL · COMPANY · ORGANIZATION).
    const base = ['INDIVIDUAL', 'COMPANY', 'ORGANIZATION'];
    const current = record.clientType;
    return current && !base.includes(current) ? [...base, current] : base;
  }, [record.clientType]);

  return (
    <>
      <form onSubmit={submit} noValidate className="grid gap-3 md:grid-cols-3">
        <label className="block md:col-span-2">
          <span className="label">الاسم بالكامل *</span>
          <input {...f.bind('fullName')} className="input" />
          <Err id="err-fullName" msg={f.errorFor('fullName')} />
        </label>
        <label className="block">
          <span className="label">النوع</span>
          <select {...f.bind('clientType')} className="input">
            {/* القيمتين اللي شاشة التسجيل بتعرضهم. لو الموكل متسجل بقيمة تالتة (زي ORGANIZATION)
                بنعرضها هي كمان بدل ما نحوّله لغصب على أول حفظ. */}
            {typeOptions.map((v) => (
              <option key={v} value={v}>
                {CLIENT_TYPE_LABEL[v] ?? v}
              </option>
            ))}
          </select>
        </label>
        <div className="block md:col-span-3">
          <span className="label">رقم الملف</span>
          <div className="input flex items-center gap-2 bg-[var(--surface-sunken)]">
            <span className="font-semibold" dir="ltr">{record.fileNumber ?? '—'}</span>
            <span className="text-[11px] text-[var(--text-subtle)]">مش من حقول التعديل — بيتولد وقت التسجيل</span>
          </div>
        </div>
        <label className="block">
          <span className="label">التليفون *</span>
          <input {...f.bind('primaryPhone')} className="input" dir="ltr" inputMode="tel" />
          <Err id="err-primaryPhone" msg={f.errorFor('primaryPhone')} />
        </label>
        <label className="block">
          <span className="label">تليفون آخر</span>
          <input {...f.bind('secondaryPhone')} className="input" dir="ltr" inputMode="tel" />
          <Err id="err-secondaryPhone" msg={f.errorFor('secondaryPhone')} />
        </label>
        <label className="block">
          <span className="label">البريد</span>
          <input {...f.bind('email')} className="input" dir="ltr" inputMode="email" />
          <Err id="err-email" msg={f.errorFor('email')} />
        </label>
        <label className="block">
          <span className="label">الرقم القومي</span>
          <input {...f.bind('nationalId')} className="input" dir="ltr" inputMode="numeric" />
          <Err id="err-nationalId" msg={f.errorFor('nationalId')} />
        </label>
        <label className="block">
          <span className="label">المحافظة</span>
          <input {...f.bind('governorate')} className="input" />
        </label>
        <label className="block">
          <span className="label">العنوان</span>
          <input {...f.bind('address')} className="input" />
        </label>
        <label className="block md:col-span-3">
          <span className="label">ملاحظات</span>
          <textarea {...f.bind('notes')} rows={2} className="input" />
        </label>
        {error ? (
          <div className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger md:col-span-3" role="alert">
            {error}
          </div>
        ) : null}
        <div className="md:col-span-3">
          <DraftNote savedAt={f.savedAt} restored={f.restored} onDiscard={f.discardDraft} />
        </div>
        <div className="flex flex-wrap items-center gap-2 md:col-span-3">
          <button className="btn-primary" type="submit" disabled={busy || !f.dirty}>
            {busy ? 'بيتحفظ…' : 'حفظ التعديلات'}
          </button>
          <Link href={`/clients/view?id=${record.id}`} className="btn-ghost">
            إلغاء
          </Link>
          {!f.dirty ? <span className="text-xs text-[var(--text-subtle)]">مفيش تعديلات لسه.</span> : null}
        </div>
      </form>
      {dialog}
    </>
  );
}

function EditInner() {
  const sp = useSearchParams();
  const id = sp.get('id') ?? '';
  const { me } = useAuth();
  // نفس مفتاح الخادم: PATCH /clients/:id محروس بـclient:update.
  const canEdit = can(me?.permissions, 'client:update');
  const [record, setRecord] = useState<ClientRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) {
      setError('الموكل غير محدد.');
      setLoading(false);
      return;
    }
    let alive = true;
    // مفاتيح رد الخادم: client · cases · notes (مقاس على البيلد المنشور) — مفيش قراءة متسامحة.
    api<{ client: ClientRecord }>(`/clients/${id}`)
      .then((res) => {
        if (alive) setRecord(res.client);
      })
      .catch((e) => {
        if (alive) setError(errorText(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/clients" className="btn-ghost">← كل الموكلين</Link>
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </div>
      </div>
    );
  }
  if (loading || !record) {
    return (
      <div className="card">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="kicker">تعديل بيانات موكل</div>
          <h1 className="display mt-2 text-[28px] sm:text-[34px]">{record.fullName ?? '—'}</h1>
          <p className="muted mt-1">رقم الملف {record.fileNumber ?? '—'} — التعديل بيتحفظ على الخادم فورًا.</p>
        </div>
        <Link href={`/clients/view?id=${record.id}`} className="btn-ghost">
          صفحة الموكل
        </Link>
      </div>
      <div className="card card-pad">
        {canEdit ? (
          <ClientEditForm record={record} />
        ) : (
          <p className="text-sm text-[var(--text)]">
            حسابك مش عليه صلاحية <span dir="ltr" className="font-semibold">client:update</span>، فمش هينفع تحفظ تعديل.
            البيانات معروضة من غير تعديل.
          </p>
        )}
        {!canEdit ? (
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
            {[
              ['التليفون', record.primaryPhone ?? '—'],
              ['تليفون آخر', record.secondaryPhone ?? '—'],
              ['البريد', record.email ?? '—'],
              ['المحافظة', record.governorate ?? '—'],
              ['الرقم القومي', record.nationalId ?? '—'],
              ['العنوان', record.address ?? '—'],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-[var(--text-subtle)]">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </div>
  );
}

export default function ClientEditPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <EditInner />
    </Suspense>
  );
}
