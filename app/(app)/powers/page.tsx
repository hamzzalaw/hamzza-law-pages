'use client';

// التوكيلات — قايمة مستقلة على مستوى المكتب.
//
// قاعدة الشاشة: الحالة والحساب كله من الخادم. الخادم بيبعت `effectiveStatus`،
// `effectiveStatusLabel` و`expiresInDays`، والشاشة بتعرضهم زي ما هما. مفيش طرح
// تواريخ هنا، عشان «ساري/قارب ينتهي/منتهي» تفضل قاعدة واحدة في مكان واحد.
//
// الأفعال القانونية (إلغاء، تأكيد انتهاء) بتمر على شيت تأكيد بسببها المكتوب،
// وكل واحد بيروح للراوت اللي بيعمل الفعل نفسه على الخادم.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { toast } from '@/components/Toast';
import {
  Card,
  ChipBar,
  ConfirmSheet,
  EmptyState,
  Field,
  LoadingRows,
  Menu,
  Notice,
  PageHeader,
  Pill,
  Sheet,
  styles as s,
} from '@/features/ui/kit';
import { d } from '@/lib/format';
import { counted, CASE_FORMS, DAY_FORMS, POA_FORMS } from '@/lib/ar';
import { listOf, useResource } from '@/features/ui/use-resource';

type PowerCase = { id: string; caseNumber?: string | null; caseYear?: number | null; subject?: string | null };

type Power = {
  id: string;
  clientId?: string | null;
  clientName?: string | null;
  number?: string | null;
  year?: number | null;
  type?: string | null;
  typeLabel?: string | null;
  notaryNumber?: string | null;
  notaryOffice?: string | null;
  issuedAt?: string | null;
  expiresAt?: string | null;
  principalName?: string | null;
  agentName?: string | null;
  status?: string | null;
  displayState?: string | null;
  state?: string | null;
  stateLabel?: string | null;
  daysLeft?: number | null;
  documentId?: string | null;
  effectiveStatus?: string | null;
  effectiveStatusLabel?: string | null;
  expiresInDays?: number | null;
  expiryNote?: string | null;
  revokedAt?: string | null;
  archivedAt?: string | null;
  cases?: PowerCase[] | null;
};

// حالات الخادم الستة زي ما بيرجعها بالحرف (من رسالة الـ400 بتاعته):
// ACTIVE, EXPIRING_SOON, END_DATE_PASSED, EXPIRED_CONFIRMED, REVOKED, ARCHIVED
const STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'ساري',
  EFFECTIVE: 'ساري',
  EXPIRING_SOON: 'قارب ينتهي',
  END_DATE_PASSED: 'عدّى تاريخه',
  EXPIRED_CONFIRMED: 'منتهي مؤكد',
  EXPIRED: 'منتهي',
  REVOKED: 'ملغي',
  ARCHIVED: 'مؤرشف',
};

const TYPE_LABEL: Record<string, string> = {
  GENERAL: 'عام',
  SPECIAL: 'خاص',
  COURT: 'محكمة',
  BANK: 'بنك',
  TAX: 'ضرايب',
  OTHER: 'أخرى',
  AGENCY: 'وكالة',
};

// مستندات التوكيل بترجع من نفس مسار المستندات في المكتب. الحقول بتتقرا بحذر:
// المسار رجّع [] في الاختبار، فمفيش عيّنة أكدت أسماء الحقول.
type Doc = {
  id: string;
  title?: string | null;
  fileName?: string | null;
  name?: string | null;
  uploadedAt?: string | null;
  createdAt?: string | null;
  url?: string | null;
  downloadUrl?: string | null;
};

type Filter = 'all' | 'active' | 'soon' | 'passed' | 'expired' | 'revoked' | 'archived';

// الخادم بيبعت الحالة المحسوبة في `displayState` (ACTIVE/EXPIRING_SOON/END_DATE_PASSED/
// EXPIRED_CONFIRMED/REVOKED/ARCHIVED). `effectiveStatus` أوطى (EFFECTIVE/EXPIRED بس)
// و`status` هو المخزّن. الشاشة بتقرا الأعلى أول، والفلترة على اللي الخادم رجّعه.
function statusOf(p: Power): string {
  return (p.displayState ?? p.state ?? p.effectiveStatus ?? p.status ?? '').toUpperCase();
}

function statusText(p: Power): string {
  const st = statusOf(p);
  // ليبل الخادم بيقول «منتهي» للحالتين END_DATE_PASSED وEXPIRED_CONFIRMED،
  // وده بيمسح الفرق اللي الشاشة محتاجاه — فبنعرض ليبل الحالة الأدق.
  const own = STATUS_LABEL[st];
  if (own) return own;
  const label = (p.stateLabel ?? p.effectiveStatusLabel ?? '').trim();
  return label || '—';
}

function toneOf(p: Power): 'ok' | 'warn' | 'red' | 'muted' | 'gold' {
  const st = statusOf(p);
  if (st === 'EXPIRED' || st === 'EXPIRED_CONFIRMED' || st === 'REVOKED') return 'red';
  // «عدّى تاريخه» فات، و«قارب ينتهي» جاي — الاتنين لون واحد كان بيمسح الفرق.
  if (st === 'END_DATE_PASSED') return 'red';
  if (st === 'EXPIRING_SOON') return 'warn';
  if (st === 'ACTIVE' || st === 'EFFECTIVE') return 'ok';
  if (st === 'ARCHIVED') return 'muted';
  return 'muted';
}

function daysOf(p: Power): number | null {
  const d1 = typeof p.daysLeft === 'number' ? p.daysLeft : null;
  const d2 = typeof p.expiresInDays === 'number' ? p.expiresInDays : null;
  return d1 ?? d2;
}

function typeText(p: Power): string {
  return (p.typeLabel ?? '').trim() || TYPE_LABEL[(p.type ?? '').toUpperCase()] || '—';
}

function casesText(n: number): string {
  if (n === 0) return 'مش مربوط بقضية';
  if (n === 1) return 'قضية واحدة مربوطة';
  if (n === 2) return 'قضيتين مربوطتين';
  return `${counted(n, CASE_FORMS)} مربوطة`;
}

function powerNumber(p: Power): string {
  const num = (p.number ?? '').trim();
  const year = p.year ?? null;
  if (!num) return '—';
  return year ? `${num} / ${year}` : num;
}

export default function PowersPage() {
  const load = useCallback(async () => {
    // المعاملات المقبولة على المسار ده: clientId, caseId, q, state, type, expiringWithinDays, limit, page.
    // مفيش includeArchived — الأرشيف بيرجع مع القايمة، والشاشة بتفلتره بالحالة اللي الخادم بيبعتها.
    const res = await api<unknown>('/powers-of-attorney?limit=200');
    // `hasMore`/`truncated`/`nextPage` بترجع من الخادم ومحدش كان بيقراها: مكتب عنده
    // أكتر من ٢٠٠ توكيل كان المحامي شايف ٢٠٠ ومفيش أي إشارة للباقي.
    const raw = (res ?? {}) as Record<string, unknown>;
    return {
      powers: listOf<Power>(res),
      more: raw.hasMore === true || raw.truncated === true,
      total: typeof raw.total === 'number' ? raw.total : null,
    };
  }, []);

  const { data, error, loading, reload } = useResource(load, []);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<Power | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [confirmingExpiry, setConfirmingExpiry] = useState<Power | null>(null);
  const [docsFor, setDocsFor] = useState<Power | null>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [docsFailed, setDocsFailed] = useState(false);
  const [docsBusy, setDocsBusy] = useState(false);
  const [linking, setLinking] = useState<Power | null>(null);
  const [linkCaseId, setLinkCaseId] = useState('');
  // الربط كان بيطلب معرّف UUID نصًا — محدش عارف UUID بالعين. القايمة بتيجي من
  // نفس `/cases` اللي الشاشات التانية بتقرا منه، والفشل بيبان مش بيتحوّل لفراغ.
  const [linkCases, setLinkCases] = useState<Array<{ id: string; caseNumber?: number | string; caseYear?: number | string; subject?: string | null }>>([]);
  const [linkCasesErr, setLinkCasesErr] = useState<string | null>(null);

  const powers = data?.powers ?? [];

  const counts = useMemo(
    () => ({
      // «الكل» كان بيعدّ المؤرشف والقايمة بتخفيه — رقم مش مطابق للي تحته.
      all: powers.filter((p) => statusOf(p) !== 'ARCHIVED').length,
      active: powers.filter((p) => ['ACTIVE', 'EFFECTIVE'].includes(statusOf(p))).length,
      soon: powers.filter((p) => statusOf(p) === 'EXPIRING_SOON').length,
      passed: powers.filter((p) => statusOf(p) === 'END_DATE_PASSED').length,
      expired: powers.filter((p) => statusOf(p) === 'EXPIRED_CONFIRMED' || statusOf(p) === 'EXPIRED').length,
      revoked: powers.filter((p) => statusOf(p) === 'REVOKED').length,
      archived: powers.filter((p) => statusOf(p) === 'ARCHIVED').length,
    }),
    [powers],
  );

  const rows = useMemo(() => {
    const needle = q.trim();
    return powers.filter((p) => {
      const st = statusOf(p);
      if (filter === 'active' && !['ACTIVE', 'EFFECTIVE'].includes(st)) return false;
      if (filter === 'soon' && st !== 'EXPIRING_SOON') return false;
      if (filter === 'passed' && st !== 'END_DATE_PASSED') return false;
      if (filter === 'expired' && st !== 'EXPIRED_CONFIRMED' && st !== 'EXPIRED') return false;
      if (filter === 'revoked' && st !== 'REVOKED') return false;
      if (filter === 'archived' && st !== 'ARCHIVED') return false;
      if (filter === 'all' && st === 'ARCHIVED') return false;
      if (!needle) return true;
      const hay = [p.number, p.year, p.principalName, p.clientName, p.notaryNumber, p.notaryOffice, p.agentName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(needle.toLowerCase());
    });
  }, [powers, filter, q]);

  // قايمة القضايا لربط التوكيل: بتتحمّل أول ما الشيت يتفتح، والفشل بيقول
  // «مش هينفع تربط دلوقتي» بدل قايمة فاضية بتتقري «مفيش قضايا».
  useEffect(() => {
    if (!linking || linkCases.length > 0 || linkCasesErr) return;
    let alive = true;
    api<{ items?: Array<{ id: string; caseNumber?: number | string; caseYear?: number | string; subject?: string | null }> }>('/cases?limit=200')
      .then((res) => {
        if (alive) setLinkCases(res?.items ?? []);
      })
      .catch(() => {
        if (alive) setLinkCasesErr('تعذّر تحميل قضايا المكتب — مش هينفع تربط التوكيل دلوقتي. اقفل وجرّب تاني.');
      });
    return () => {
      alive = false;
    };
  }, [linking, linkCases.length, linkCasesErr]);

  useEffect(() => {
    if (!docsFor) {
      setDocs(null);
      return;
    }
    let alive = true;
    setDocsBusy(true);
    setDocsFailed(false);
    api<unknown>(`/powers-of-attorney/${docsFor.id}/documents`)
      .then((res) => {
        if (alive) setDocs(listOf<Doc>(res));
      })
      .catch(() => {
        // فشل التحميل كان بيبقى setDocs([]) والشيت يقول «مفيش مستندات على
        // التوكيل» — فراغ بيدّعي حقيقة. دلوقتي الفشل بيتسجّل وبيتعرض.
        if (alive) setDocsFailed(true);
      })
      .finally(() => {
        if (alive) setDocsBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [docsFor]);

  async function run(work: () => Promise<string>) {
    setBusy(true);
    setActionError(null);
    try {
      const done = await work();
      toast(done);
      await reload();
      return true;
    } catch (err) {
      setActionError(errorText(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (!revoking) return;
    const ok = await run(async () => {
      await api(`/powers-of-attorney/${revoking.id}/revoke`, {
        method: 'POST',
        body: { reason: revokeReason.trim() },
      });
      return `اتلغى التوكيل ${powerNumber(revoking)}.`;
    });
    if (ok) {
      setRevoking(null);
      setRevokeReason('');
    }
  }

  async function confirmExpiry() {
    if (!confirmingExpiry) return;
    const ok = await run(async () => {
      await api(`/powers-of-attorney/${confirmingExpiry.id}/confirm-expiry`, { method: 'POST', body: {} });
      return `اتأكد انتهاء التوكيل ${powerNumber(confirmingExpiry)}.`;
    });
    if (ok) setConfirmingExpiry(null);
  }

  async function setArchived(p: Power, archive: boolean) {
    await run(async () => {
      await api(`/powers-of-attorney/${p.id}/${archive ? 'archive' : 'restore'}`, { method: 'POST', body: {} });
      return archive ? `اتأرشف التوكيل ${powerNumber(p)}.` : `اتسترجع التوكيل ${powerNumber(p)}.`;
    });
  }

  async function linkCase() {
    if (!linking) return;
    const caseId = linkCaseId.trim();
    if (!caseId) {
      setActionError('اختار القضية من القايمة الأول.');
      return;
    }
    const ok = await run(async () => {
      await api(`/powers-of-attorney/${linking.id}/cases`, { method: 'POST', body: { caseId } });
      return `اتربط التوكيل ${powerNumber(linking)} بالقضية.`;
    });
    if (ok) {
      setLinking(null);
      setLinkCaseId('');
    }
  }

  async function unlinkCase(p: Power, caseId: string) {
    await run(async () => {
      await api(`/powers-of-attorney/${p.id}/cases/${caseId}`, { method: 'DELETE' });
      return 'اتفك الربط.';
    });
  }

  return (
    <div className={s.page}>
      <PageHeader
        kicker="الموكلون"
        title="التوكيلات"
        subtitle="كل توكيلات المكتب في مكان واحد: الساري، اللي قارب ينتهي، والمنتهي. الحالة من الخادم مش من تاريخ في الشاشة."
        actions={
          <>
            <Link href="/clients" className={s.btnGhost}>
              الموكلون
            </Link>
            <a className={s.btnGhost} href={`${process.env.NEXT_PUBLIC_API_URL ?? '/api'}/powers-of-attorney/export`}>
              تصدير
            </a>
          </>
        }
      />

      {error ? (
        <Notice
          tone="error"
          action={
            <button type="button" className={s.btnGhost} onClick={() => reload()}>
              إعادة المحاولة
            </button>
          }
        >
          {error}
        </Notice>
      ) : null}
      {actionError ? <Notice tone="error">{actionError}</Notice> : null}
      {data?.more ? (
        <Notice tone="warn">
          في توكيلات أكتر من الـ٢٠٠ المعروضة — ضيّق البحث أو الفلتر عشان تشوفها.
          {typeof data?.total === 'number' ? ` إجمالي المكتب ${counted(data.total, POA_FORMS)}.` : ''}
        </Notice>
      ) : null}

      <Card bodyless>
        <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {error ? null : (
          <ChipBar<Filter>
            label="تصفية التوكيلات"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'الكل', count: counts.all },
              { value: 'active', label: 'ساري', count: counts.active },
              { value: 'soon', label: 'قارب ينتهي', count: counts.soon },
              { value: 'passed', label: 'عدّى تاريخه', count: counts.passed },
              { value: 'expired', label: 'منتهي مؤكد', count: counts.expired },
              { value: 'revoked', label: 'ملغي', count: counts.revoked },
              { value: 'archived', label: 'مؤرشف', count: counts.archived },
            ]}
          />
          )}
          <input
            className={s.input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ابحث برقم التوكيل أو اسم الموكل أو مكتب التوثيق"
            aria-label="بحث في التوكيلات"
          />
        </div>

        {loading ? (
          <LoadingRows rows={4} />
        ) : error ? null : rows.length === 0 ? (
          <EmptyState
            title="مفيش توكيلات مطابقة"
            body="التوكيل بيتسجل من ملف الموكل. افتح الموكل وسجّل توكيله، وهيظهر هنا على طول."
            action={
              <Link href="/clients" className={s.btnGold}>
                افتح الموكلين
              </Link>
            }
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 14 }}>
            {rows.map((p) => (
              <div key={p.id} className={s.rowCard}>
                <div className={s.rowMain}>
                  <div className={s.row} style={{ gap: 8 }}>
                    <span className={s.rowName}>توكيل {powerNumber(p)}</span>
                    <Pill tone="navy">{typeText(p)}</Pill>
                    <Pill tone={toneOf(p)} dot pulse={toneOf(p) === 'warn' || toneOf(p) === 'red'}>
                      {statusText(p)}
                    </Pill>
                    {typeof daysOf(p) === 'number' && statusOf(p) !== 'ARCHIVED' ? (
                      <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {daysOf(p)! >= 0
                          ? `فاضل ${counted(daysOf(p)!, DAY_FORMS)}`
                          : `فات ${counted(Math.abs(daysOf(p)!), DAY_FORMS)}`}
                      </span>
                    ) : null}
                  </div>
                  <div className={s.rowMeta}>
                    {p.principalName || p.clientName ? <span>{p.principalName ?? p.clientName}</span> : null}
                    {p.notaryOffice ? <span>— {p.notaryOffice}</span> : null}
                    {p.notaryNumber ? <span>— توثيق {p.notaryNumber}</span> : null}
                    {p.issuedAt ? <span>— صدر {d(p.issuedAt)}</span> : null}
                    {p.expiresAt ? <span>— ينتهي {d(p.expiresAt)}</span> : null}
                    {/* عدد اللي القارئ شايفه — ده الرقم الصح من نطاقه، مش رقم ناقص. */}
                    {Array.isArray(p.cases) ? <span>— {casesText(p.cases.length)}</span> : null}
                  </div>
                  {p.expiryNote ? (
                    <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{p.expiryNote}</div>
                  ) : null}
                </div>
                <div className={s.rowActions}>
                  {p.clientId ? (
                    <Link href={`/clients/view/?id=${p.clientId}`} className={s.btnGhost} style={{ padding: '0 12px', fontSize: 12.5 }}>
                      الموكل
                    </Link>
                  ) : null}
                  <Menu
                    label={`خيارات التوكيل ${powerNumber(p)}`}
                    actions={[
                      {
                        key: 'docs',
                        label: 'مستندات التوكيل',
                        onSelect: () => setDocsFor(p),
                      },
                      statusOf(p) !== 'ARCHIVED'
                        ? {
                            key: 'link',
                            label: 'ربط بقضية',
                            onSelect: () => {
                              setLinkCaseId('');
                              setLinking(p);
                              setActionError(null);
                            },
                          }
                        : null,
                      ...(p.cases ?? []).map((c) => ({
                        key: `unlink-${c.id}`,
                        label: `فك الربط عن ${c.caseNumber ?? c.id}`,
                        onSelect: () => {
                          void unlinkCase(p, c.id);
                        },
                      })),
                      statusOf(p) === 'END_DATE_PASSED' || statusOf(p) === 'EXPIRED'
                        ? {
                            key: 'confirm-expiry',
                            label: 'تأكيد الانتهاء',
                            onSelect: () => setConfirmingExpiry(p),
                          }
                        : null,
                      statusOf(p) !== 'REVOKED' && statusOf(p) !== 'ARCHIVED'
                        ? {
                            key: 'revoke',
                            label: 'إلغاء التوكيل',
                            danger: true,
                            onSelect: () => {
                              setRevokeReason('');
                              setRevoking(p);
                              setActionError(null);
                            },
                          }
                        : null,
                      statusOf(p) === 'ARCHIVED'
                        ? {
                            key: 'restore',
                            label: 'استرجاع',
                            onSelect: () => {
                              void setArchived(p, false);
                            },
                          }
                        : {
                            key: 'archive',
                            label: 'أرشفة',
                            onSelect: () => {
                              void setArchived(p, true);
                            },
                          },
                    ].filter(Boolean) as { key: string; label: string; danger?: boolean; onSelect: () => void }[]}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmSheet
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        onConfirm={revoke}
        title="إلغاء التوكيل"
        body={`${revoking ? powerNumber(revoking) : ''} هيتقفل ومش هينفع يمثل الموكل تاني. السبب بيتسجل مع التوكيل.`}
        confirmWord="إلغاء"
        confirmLabel="إلغاء التوكيل"
        busy={busy}
        error={actionError}
        confirmDisabled={revokeReason.trim().length < 3}
      >
        <Field label="سبب الإلغاء" id="revoke-reason" hint="٣ حروف على الأقل. بيتسجل مع التوكيل.">
          <input
            id="revoke-reason"
            className={s.input}
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
            placeholder="مثال: طلب الموكل إنهاء التوكيل"
          />
        </Field>
      </ConfirmSheet>

      <ConfirmSheet
        open={confirmingExpiry !== null}
        onClose={() => setConfirmingExpiry(null)}
        onConfirm={confirmExpiry}
        title="تأكيد انتهاء التوكيل"
        body={`${confirmingExpiry ? powerNumber(confirmingExpiry) : ''} هيتقفل كمنتهي. الفعل ده بيتسجل، ومش بيتمسح.`}
        confirmWord="انتهاء"
        confirmLabel="تأكيد الانتهاء"
        busy={busy}
        error={actionError}
      />

      <Sheet
        open={docsFor !== null}
        onClose={() => setDocsFor(null)}
        title={docsFor ? `مستندات التوكيل ${powerNumber(docsFor)}` : 'مستندات التوكيل'}
        description="صورة التوكيل الممسوحة والمستندات المرفوعة عليه."
      >
        {docsBusy ? (
          <LoadingRows rows={2} />
        ) : docsFailed ? (
          <Notice
            tone="error"
            action={
              <button type="button" className={s.btnGhost} onClick={() => setDocsFor(docsFor)}>
                إعادة المحاولة
              </button>
            }
          >
            تعذّر تحميل مستندات التوكيل.
          </Notice>
        ) : !docs || docs.length === 0 ? (
          <EmptyState title="مفيش مستندات على التوكيل" body="ارفع صورة التوكيل من ملف الموكل، وهتظهر هنا." />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {docs.map((doc) => {
              const name = doc.title ?? doc.fileName ?? doc.name ?? doc.id;
              const when = doc.uploadedAt ?? doc.createdAt ?? null;
              const href = doc.url ?? doc.downloadUrl ?? null;
              return (
                <div key={doc.id} className={s.row} style={{ justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 13 }}>{name}</span>
                  <span className={s.rowMeta}>{when ? d(when) : ''}</span>
                  {href ? (
                    <a href={href} className={s.btnGhost} style={{ padding: '0 12px', fontSize: 12.5 }}>
                      افتح
                    </a>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </Sheet>

      <Sheet
        open={linking !== null}
        onClose={() => setLinking(null)}
        title="ربط التوكيل بقضية"
        description="التوكيل الواحد بينفع يتربط بأكتر من قضية."
        footer={
          <>
            <button type="button" className={s.btnGhost} onClick={() => setLinking(null)} disabled={busy}>
              إلغاء
            </button>
            <button type="button" className={s.btnGold} onClick={linkCase} disabled={busy || !linkCaseId || !!linkCasesErr}>
              {busy ? 'جارٍ الربط…' : 'اربط'}
            </button>
          </>
        }
      >
        <Field label="القضية" id="link-case" hint="الربط بيظهر في التوكيل والقضية.">
          {linkCasesErr ? (
            <Notice tone="warn">{linkCasesErr}</Notice>
          ) : (
            <select id="link-case" className={s.select} value={linkCaseId} onChange={(e) => setLinkCaseId(e.target.value)}>
              <option value="">اختار قضية</option>
              {linkCases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.caseNumber ?? '—'}/{c.caseYear ?? ''}
                  {c.subject ? ` — ${c.subject}` : ''}
                </option>
              ))}
            </select>
          )}
        </Field>
        {actionError ? <Notice tone="error">{actionError}</Notice> : null}
      </Sheet>
    </div>
  );
}
