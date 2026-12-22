'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useResource } from '@/features/ui/use-resource';
import { dateYMD } from '@/features/ui/format';
import { Card, EmptyState, LoadingRows, Notice, PageHeader, Pill } from '@/features/ui/kit';
import { ErrorState } from '@/components';
import s from '@/features/ui/ui.module.css';
import { CASE_FORMS, CLIENT_FORMS, counted } from '@/lib/ar';

// عقد /clients: الحقول دي بالظبط هي اللي بيرجّعها الخادم لكل موكل.
type ClientRow = {
  id: string;
  fileNumber?: string | null;
  fullName: string;
  clientType?: string | null;
  clientTypeLabel?: string | null;
  primaryPhone?: string | null;
  secondaryPhone?: string | null;
  email?: string | null;
  governorate?: string | null;
  createdAt?: string | null;
  caseCount?: number;
};

// الخادم بيرجّع `hasMore` — الشاشة كانت بتقرا `limited` بس (ومعناها «القايمة مش
// متاحة لدورك»)، فإشارة «فيه موكلين أكتر» كانت بتضيع والقايمة بتقول إن دي كلها.
type ClientsPayload = { items: ClientRow[]; total?: number; limited?: boolean; hasMore?: boolean };

export function ClientsScreen() {
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('limit', '50');
    if (q.trim()) params.set('q', q.trim());
    if (showArchived) params.set('includeArchived', '1');
    return api<ClientsPayload>(`/clients?${params.toString()}`);
  }, [q, showArchived]);

  const { data, error, loading, reload } = useResource(load, [q, showArchived]);

  const rows = data?.items ?? [];
  const limited = data?.limited === true;
  const hasMore = data?.hasMore === true;
  const hasRows = rows.length > 0;
  const filtered = Boolean(q.trim()) || showArchived;

  return (
    <div className={s.page}>
      <PageHeader
        kicker="السجل"
        title="الموكلون"
        subtitle="كل موكل بملفه وتليفونه وعدد قضاياه في المكتب."
        actions={
          hasRows ? (
            <span className="hidden md:inline-block">
              <Link href="/clients/new" className="btn btn-gold">
                موكل جديد
              </Link>
            </span>
          ) : null
        }
      />

      <div className={s.toolbar}>
        <input
          className="input"
          style={{ maxWidth: 320 }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ابحث بالاسم أو التليفون أو رقم الملف"
          aria-label="بحث في الموكلين"
        />
        {/* الـcheckbox الأصلي ١٧px — هدف لمس أصغر من ٤٤. بقى زرار بحجم ٤٤
            بنفس المعنى، و`aria-pressed` بيقول حالته لقارئ الشاشة. */}
        <button
          type="button"
          aria-pressed={showArchived}
          onClick={() => setShowArchived((v) => !v)}
          className={showArchived ? s.chipOn : s.chip}
        >
          إظهار المؤرشف
        </button>
      </div>

      {limited ? <Notice tone="info">قايمة الموكلين مش متاحة لدورك.</Notice> : null}
      {hasMore ? (
        <Notice tone="warn">
          في موكلين أكتر من المعروض — استخدم البحث عشان توصلهم.
          {typeof data?.total === 'number' ? ` إجمالي المكتب ${counted(data.total, CLIENT_FORMS)}.` : ''}
        </Notice>
      ) : null}

      <Card>
        {loading ? (
          <LoadingRows rows={6} />
        ) : error ? (
          <ErrorState onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState
            title={filtered ? 'مفيش نتائج بالبحث ده' : 'مفيش موكلين مسجلين بعد'}
            body={filtered ? 'جرّب اسم تاني أو امسح البحث.' : 'أول موكل يتسجل هتظهر بياناته هنا مع عدد قضاياه.'}
            action={
              filtered ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setQ('');
                    setShowArchived(false);
                  }}
                >
                  مسح البحث
                </button>
              ) : (
                <span className="hidden md:inline-block">
                  <Link href="/clients/new" className="btn btn-gold">
                    تسجيل أول موكل
                  </Link>
                </span>
              )
            }
          />
        ) : (
          <>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>الموكل</th>
                    <th>النوع</th>
                    <th>التليفون</th>
                    <th>المحافظة</th>
                    <th>القضايا</th>
                    <th>تاريخ التسجيل</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/clients/view?id=${c.id}`} className={s.rowLink}>
                          <span>{c.fullName}</span>
                          {c.fileNumber ? <span className={s.sub}>ملف {c.fileNumber}</span> : null}
                        </Link>
                      </td>
                      <td>{c.clientTypeLabel ?? '—'}</td>
                      <td className={s.num}>{c.primaryPhone ?? '—'}</td>
                      <td>{c.governorate ?? '—'}</td>
                      <td>
                        <Pill tone="navy">{c.caseCount ?? 0}</Pill>
                      </td>
                      <td className={s.num}>{c.createdAt ? dateYMD(c.createdAt) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className={s.cards}>
              {rows.map((c) => (
                <li key={c.id} className={s.rowCard}>
                  <div className={s.rowBetween}>
                    <Link href={`/clients/view?id=${c.id}`} className={s.rowLink}>
                      <span>{c.fullName}</span>
                      {c.fileNumber ? <span className={s.sub}>ملف {c.fileNumber}</span> : null}
                    </Link>
                    <Pill tone="navy">{counted(c.caseCount ?? 0, CASE_FORMS)}</Pill>
                  </div>
                  <div className={s.metaGrid}>
                    <span>التليفون: {c.primaryPhone ?? '—'}</span>
                    <span>المحافظة: {c.governorate ?? '—'}</span>
                    <span>مسجل: {c.createdAt ? dateYMD(c.createdAt) : '—'}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <span className="sticky bottom-4 z-40 md:hidden self-start">
        <Link href="/clients/new" className="btn btn-gold">
          موكل جديد
        </Link>
      </span>
    </div>
  );
}
