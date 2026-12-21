'use client';

// تفاصيل القضية عند الموكل: بيانات القضية، الجلسات الجاية، والمستندات اللي
// المكتب شاركها. المستند بيتحمّل بـfetch بالتوكن — اللينك العادي مش هيبعت
// الهيدر، فالتنزيل لازم يبقى blob.

import Link from 'next/link';
import { Suspense, useCallback, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useResource } from '@/features/ui/use-resource';
import { Button, Card, EmptyState, LoadingRows, Notice, Pill } from '@/features/ui/kit';
import { dateYMD, num, timeHM } from '@/features/ui/format';
import { DOC_FORMS, SESSION_FORMS, arNum, counted } from '@/lib/ar';
import { STATUS_LABEL } from '@/lib/format';
import { getPortalToken, portalApi, portalBlob, portalErrorText, portalStatus } from '@/lib/portal-api';
import s from '../../portal.module.css';

type CaseRow = {
  id: string;
  caseNumber: number | string | null;
  caseYear: number | null;
  subject: string | null;
  status: string | null;
  nextSessionAt: string | null;
};

type Upcoming = {
  startsAt: string;
  title: string | null;
  courtName: string | null;
  courtroom: string | null;
  status: string | null;
};

type Doc = {
  id: string;
  title: string | null;
  fileName: string | null;
  mimeType: string | null;
  byteSize: number | null;
  uploadedAt: string | null;
};

type Loaded = { case: CaseRow; upcoming: Upcoming[]; documents: Doc[] };

function CaseDetail() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const [busyId, setBusyId] = useState<string | null>(null);
  const [downError, setDownError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<Loaded> => {
    if (!getPortalToken()) throw 'الجلسة مش مفتوحة. افتح الرابط اللي المكتب بعتهولك.';
    if (!id) throw 'مفيش قضية محددة. ارجع لقايمة قضاياك واختار قضية.';
    try {
      const res = await portalApi<{ case: CaseRow; upcoming?: Upcoming[]; documents?: Doc[] }>(
        `/portal/cases/${encodeURIComponent(id)}`,
      );
      return {
        case: res.case,
        upcoming: Array.isArray(res.upcoming) ? res.upcoming : [],
        documents: Array.isArray(res.documents) ? res.documents : [],
      };
    } catch (e) {
      if (portalStatus(e) === 404) throw 'القضية دي مش متاحة لحسابك. لو المفروض تكون موجودة، كلّم المكتب.';
      if (portalStatus(e) === 401) throw 'الجلسة انتهت. اطلب من المكتب رابط جديد.';
      throw portalErrorText(e);
    }
  }, [id]);

  const { data, error, loading, reload } = useResource<Loaded>(load, [id]);

  const download = async (doc: Doc) => {
    setDownError(null);
    setBusyId(doc.id);
    try {
      const blob = await portalBlob(`/portal/documents/${encodeURIComponent(doc.id)}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName ?? doc.title ?? 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      // بنسيب الـURL شوية قبل ما نلغيه: بعض المتصفحات بتفتح التنزيل بشكل غير متزامن.
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      setDownError(portalErrorText(e));
    } finally {
      setBusyId(null);
    }
  };

  const back = (
    <p className={s.lead}>
      <Link href="/portal/cases">العودة لقضاياك</Link>
    </p>
  );

  if (loading) {
    return (
      <Card title="تفاصيل القضية">
        <LoadingRows rows={3} />
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card title="تفاصيل القضية">
        <Notice
          tone="error"
          action={
            <Button variant="ghost" onClick={() => void reload()}>
              إعادة المحاولة
            </Button>
          }
        >
          {error ?? 'تعذّر تحميل البيانات. جرّب تاني.'}
        </Notice>
        {back}
      </Card>
    );
  }

  const kase = data.case;

  return (
    <>
      <div>
        <div className={s.hello}>قضية</div>
        <h1 className={s.h1}>{kase.subject ?? 'قضية بدون موضوع مسجل'}</h1>
        <p className={s.lead}>
          رقم {kase.caseYear === null ? '—' : arNum(kase.caseYear)}/{kase.caseNumber === null ? '—' : arNum(kase.caseNumber)}
          {kase.status ? ` — ${STATUS_LABEL[kase.status] ?? kase.status}` : ''}
        </p>
      </div>

      <Card
        title="الجلسات الجاية"
        aside={<Pill tone={data.upcoming.length ? 'gold' : 'muted'}>{counted(data.upcoming.length, SESSION_FORMS)}</Pill>}
      >
        {data.upcoming.length === 0 ? (
          <EmptyState title="مفيش جلسات جاية" body="مفيش جلسة محددة في المستقبل على القضية دي. المكتب هيسجّلها هنا أول ما تتحدد." />
        ) : (
          <div className={s.rows}>
            {data.upcoming.map((u) => (
              <div key={`${u.startsAt}-${u.title ?? ''}`} className={s.session}>
                <div className={s.sessionWhen}>
                  {dateYMD(u.startsAt)} — {timeHM(u.startsAt)}
                </div>
                <div className={s.sessionMeta}>
                  {[u.title, u.courtName, u.courtroom].filter(Boolean).join(' · ') || 'جلسة'}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title="المستندات"
        aside={<Pill tone={data.documents.length ? 'gold' : 'muted'}>{counted(data.documents.length, DOC_FORMS)}</Pill>}
      >
        {downError ? <Notice tone="error">{downError}</Notice> : null}
        {data.documents.length === 0 ? (
          <EmptyState title="مفيش مستندات متاحة" body="المكتب لسه ما شاركش مستندات على القضية دي. المستند بيظهر هنا لما المكتب يشاركه معاك." />
        ) : (
          <div className={s.rows}>
            {data.documents.map((d) => (
              <div key={d.id} className={s.doc}>
                <div style={{ minWidth: 0 }}>
                  <div className={s.docName}>{d.title ?? d.fileName ?? 'مستند'}</div>
                  <div className={s.docMeta}>
                    {[d.uploadedAt ? dateYMD(d.uploadedAt) : null, d.byteSize ? `${num(Math.round(d.byteSize / 1024))} ك.ب` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <button type="button" className={s.docBtn} onClick={() => void download(d)} disabled={busyId === d.id}>
                  {busyId === d.id ? 'بنزّل…' : 'تنزيل'}
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {back}
    </>
  );
}

export default function PortalCaseViewPage() {
  return (
    <Suspense
      fallback={
        <Card title="تفاصيل القضية">
          <LoadingRows rows={3} />
        </Card>
      }
    >
      <CaseDetail />
    </Suspense>
  );
}
