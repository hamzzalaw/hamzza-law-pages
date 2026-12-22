'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { d, dt, PARTY_ROLE } from '@/lib/format';
import { Empty, Section, Spinner, StatusBadge } from '@/components/ui';
import { Modal } from '@/components/ds';
import { ClientPowers } from '@/components/ClientPowers';
import { PortalPanel } from '@/features/clients/PortalPanel';
import { ChipBar } from '@/features/ui/kit';
import { useAuth } from '@/components/auth';
import { Archive, Trash2 } from 'lucide-react';
import { can } from '@/lib/permissions';

type ClientDetail = {
  client: {
    id: string;
    fileNumber?: string | null;
    fullName: string;
    clientType?: string | null;
    clientTypeLabel?: string | null;
    nationalId?: string | null;
    primaryPhone?: string | null;
    secondaryPhone?: string | null;
    email?: string | null;
    address?: string | null;
    governorate?: string | null;
    notes?: string | null;
    createdAt?: string | null;
  };
  cases: Array<{ id: string; caseNumber: string; caseYear: number; subject?: string | null; status: string; role?: string | null; legalCapacity?: string | null; isPrimary?: boolean }>;
  notes: Array<{ id: string; body: string; createdAt: string }>;
};

function ClientInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const id = sp.get('id') ?? '';
  const [data, setData] = useState<ClientDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  // حذف الموكل للمدير بس (الخادم بيرفض لغير المدير برضه — الإخفاء راحة مش حماية).
  const { me } = useAuth();
  // الحذف صلاحية مش دور: `client:update` هو اللي الخادم بيحرس بيه التعديل/الحذف.
  const canEdit = can(me?.permissions, 'client:update');
  const [askDelete, setAskDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // رفض الخادم بيتعرض زي ما هو (409 لما على الموكل قضايا) — مفيش نص بديل من الواجهة.
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // الأرشفة هي الحذف الشكلي لموكل عنده تاريخ: بتشيله من القوايم وبتسيب قضاياه وفلوسه.
  // الخادم بيقبلها للمدير بس، وبيرجّع {message} عند الرفض — مفيش blockers ولا forceable هنا.
  const [askArchive, setAskArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveReason, setArchiveReason] = useState('');
  const [archiveError, setArchiveError] = useState<string | null>(null);
  // تاب البوابة: إعدادات المشاركة والدعوات والمستندات. منفصل عن بيانات الموكل
  // عشان الشاشة ما تبقاش صفحة طويلة واحدة بلا تقسيم.
  const [tab, setTab] = useState<'data' | 'portal'>('data');

  async function doArchive() {
    const reason = archiveReason.trim();
    if (!reason) { setArchiveError('اكتب سبب الأرشفة الأول.'); return; }
    setArchiving(true);
    setArchiveError(null);
    try {
      await api(`/clients/${id}/archive`, { method: 'POST', body: { reason } });
      router.push('/clients?archived=1');
    } catch (e) {
      setArchiveError(errorText(e));
    } finally {
      setArchiving(false);
    }
  }

  async function doDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await api(`/clients/${id}`, { method: 'DELETE' });
      router.push('/clients?deleted=1');
    } catch (e) {
      setDeleteError(errorText(e));
      setDeleting(false);
      setAskDelete(false);
    }
  }

  useEffect(() => {
    if (!id) {
      setError('الموكل غير محدد.');
      return;
    }
    let alive = true;
    api<ClientDetail>(`/clients/${id}`)
      .then((res) => {
        if (alive) setData(res);
      })
      .catch((e) => {
        if (alive) setError(errorText(e));
      });
    return () => {
      alive = false;
    };
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/clients" className="btn-ghost">← كل الموكلين</Link>
        <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger">{error}</div>
      </div>
    );
  }
  if (!data) return <div className="card"><Spinner /></div>;

  const c = data.client;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[var(--text)]">{c.fullName}</h1>
            {c.clientTypeLabel || c.clientType ? <span className="pill pill-gold">{c.clientTypeLabel ?? c.clientType}</span> : null}
          </div>
          <p className="muted mt-1">رقم الملف: {c.fileNumber ?? '—'} — مسجل من {d(c.createdAt)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit ? (
            <Link href={`/clients/edit?id=${id}`} className="btn-primary">تعديل البيانات</Link>
          ) : null}
          {canEdit ? (
            <button type="button" className="btn-ghost" onClick={() => { setArchiveError(null); setArchiveReason(''); setAskArchive(true); }}>
              <Archive size={15} className="inline-block" aria-hidden /> أرشفة الموكل
            </button>
          ) : null}
          {canEdit ? (
            <button type="button" className="btn-ghost" onClick={() => { setDeleteError(null); setAskDelete(true); }}>
              <Trash2 size={15} className="inline-block" aria-hidden /> حذف الموكل
            </button>
          ) : null}
          <Link href="/clients" className="btn-ghost">كل الموكلين</Link>
        </div>
      </div>

      {sp.get('saved') ? (
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-4 py-3 text-sm text-[var(--success-ink)]" role="status">
          اتحفظت التعديلات.
        </div>
      ) : null}

      <ChipBar
        label="أقسام ملف الموكل"
        value={tab}
        onChange={(v) => setTab(v as 'data' | 'portal')}
        options={[
          { value: 'data', label: 'البيانات والتوكيلات' },
          { value: 'portal', label: 'البوابة' },
        ]}
      />

      {deleteError ? (
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger" role="alert">
          {deleteError}
        </div>
      ) : null}

      <Modal
        open={askArchive}
        onClose={() => setAskArchive(false)}
        title="أرشفة الموكل"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setAskArchive(false)}>إلغاء</button>
            <button type="button" className="btn-primary" disabled={archiving || !archiveReason.trim()} onClick={doArchive}>
              {archiving ? 'بتتأرشف…' : 'أرشف'}
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--text)]">
          «{c.fullName}» هيخرج من قايمة الموكلين النشطين. قضاياه وتوكيلاته وفلوسه هتفضل زي ما هي — الأرشفة مش حذف.
        </p>
        <label className="mt-3 block text-sm font-semibold" htmlFor="archive-reason">سبب الأرشفة</label>
        <textarea
          id="archive-reason"
          className="input mt-1 w-full"
          rows={3}
          maxLength={500}
          value={archiveReason}
          onChange={(e) => setArchiveReason(e.target.value)}
          placeholder="مثال: الموكل طلب إغلاق الملف"
        />
        {archiveError ? (
          <p className="mt-2 text-sm text-danger" role="alert">{archiveError}</p>
        ) : null}
      </Modal>

      <Modal
        open={askDelete}
        onClose={() => setAskDelete(false)}
        title="حذف الموكل"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setAskDelete(false)}>إلغاء</button>
            <button type="button" className="btn-primary" disabled={deleting} onClick={doDelete}>
              {deleting ? 'بيتحذف…' : 'احذف'}
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--text)]">
          هيتحذف «{c.fullName}» من دفتر الموكلين. الحذف مبيرجعش.
        </p>
        <p className="muted mt-2 text-xs">الموكل اللي عليه قضايا الخادم بيرفض حذفه، والرفض بيظهر هنا بنصه.</p>
      </Modal>

      {tab === 'portal' ? (
        <PortalPanel clientId={id} />
      ) : (
        <>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card card-pad lg:col-span-2">
          <h2 className="h-title mb-3">بيانات الاتصال</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
            {[
              ['التليفون', c.primaryPhone ?? '—'],
              ['تليفون آخر', c.secondaryPhone ?? '—'],
              ['البريد', c.email ?? '—'],
              ['المحافظة', c.governorate ?? '—'],
              ['الرقم القومي', c.nationalId ?? '—'],
              ['العنوان', c.address ?? '—'],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-[var(--text-subtle)]">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          {c.notes ? <div className="mt-4 text-sm text-[var(--text-muted)]"><span className="text-xs text-[var(--text-subtle)]">ملاحظات: </span>{c.notes}</div> : null}
        </div>

        <div className="card card-pad">
          <h2 className="h-title mb-2">ملاحظات المكتب</h2>
          {data.notes.length === 0 ? <div className="muted">لا توجد ملاحظات.</div> : (
            <ul className="space-y-2 text-sm">
              {data.notes.map((n) => (
                <li key={n.id} className="border-r-2 border-[color-mix(in_srgb,var(--brand-gold)_50%,transparent)] pr-2">
                  <div>{n.body}</div>
                  <div className="text-[11px] text-[var(--text-subtle)]">{dt(n.createdAt)}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Section title="التوكيلات" action={<span className="text-xs text-[var(--text-subtle)]">الصفة القانونية قبل أي جلسة</span>}>
        <ClientPowers clientId={id} clientCases={data.cases} />
      </Section>

      <Section title={`قضايا الموكل (${data.cases.length})`}>
        {data.cases.length === 0 ? <Empty>لا توجد قضايا مسجلة لهذا الموكل.</Empty> : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>رقم القضية</th><th>الموضوع</th><th>صفة الموكل</th><th>الحالة</th></tr>
              </thead>
              <tbody>
                {data.cases.map((cs) => (
                  <tr key={cs.id}>
                    <td className="whitespace-nowrap font-semibold">
                      <Link href={`/cases/view?id=${cs.id}`} className="text-[var(--text)] hover:text-gold">{cs.caseNumber}/{cs.caseYear}</Link>
                    </td>
                    <td className="max-w-[22rem] truncate">{cs.subject ?? '—'}</td>
                    <td className="text-xs">{[cs.legalCapacity ?? (cs.role ? PARTY_ROLE[cs.role] ?? cs.role : '—'), cs.isPrimary ? 'أصيل' : null].filter(Boolean).join(' — ')}</td>
                    <td><StatusBadge status={cs.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
        </>
      )}
    </div>
  );
}

export default function ClientViewPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <ClientInner />
    </Suspense>
  );
}
