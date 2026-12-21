'use client';

// قضايا الموكل: بس القضايا اللي هو طرف فيها بدور CLIENT — الخادم هو اللي
// بيقرر ده، والشاشة بتعرض اللي وصله. لو المكتب لسه ما فعّلش مشاركة القضايا،
// دي مش غلطة: دي حالة بتتشرح للموكل، مش شاشة فاضية ولا رسالة خطأ.

import Link from 'next/link';
import { useCallback } from 'react';
import { useResource } from '@/features/ui/use-resource';
import { Button, Card, EmptyState, LoadingRows, Notice, Pill } from '@/features/ui/kit';
import { dateYMD, timeHM } from '@/features/ui/format';
import { CASE_FORMS, arNum, counted } from '@/lib/ar';
import { STATUS_LABEL } from '@/lib/format';
import { getPortalToken, portalApi, portalErrorText, portalStatus } from '@/lib/portal-api';
import s from '../portal.module.css';

type Me = {
  clientName: string;
  firmName: string;
  features: { casesEnabled: boolean; invoicesEnabled: boolean; messagesEnabled: boolean; documents?: boolean };
  counts: { documents: number; unreadMessages: number };
  nothingShared: boolean;
};

type CaseRow = {
  id: string;
  caseNumber: number | string | null;
  caseYear: number | null;
  subject: string | null;
  status: string | null;
  nextSessionAt: string | null;
};

type Loaded = { me: Me; cases: CaseRow[]; gated: boolean };

export default function PortalCasesPage() {
  const load = useCallback(async (): Promise<Loaded> => {
    if (!getPortalToken()) throw 'الجلسة مش مفتوحة. افتح الرابط اللي المكتب بعتهولك.';
    try {
      const me = await portalApi<Me>('/portal/me');
      if (!me.features?.casesEnabled) return { me, cases: [], gated: true };
      const list = await portalApi<{ cases?: CaseRow[] }>('/portal/cases');
      return { me, cases: Array.isArray(list.cases) ? list.cases : [], gated: false };
    } catch (e) {
      if (portalStatus(e) === 401) {
        throw 'الجلسة انتهت. اطلب من المكتب رابط جديد.';
      }
      throw portalErrorText(e);
    }
  }, []);

  const { data, error, loading, reload } = useResource<Loaded>(load, []);

  if (loading) {
    return (
      <Card title="قضاياك">
        <LoadingRows rows={3} />
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card title="قضاياك">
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
        <p className={s.lead}>
          <Link href="/portal/">العودة لصفحة الدخول</Link>
        </p>
      </Card>
    );
  }

  const { me, cases, gated } = data;

  return (
    <>
      <div>
        <div className={s.hello}>{me.firmName}</div>
        <h1 className={s.h1}>قضاياك</h1>
        <p className={s.lead}>أهلاً {me.clientName}. دي القضايا اللي المكتب شاركها معاك.</p>
      </div>

      {me.nothingShared ? (
        <Card title="المكتب لسه ما شاركش حاجة معاك">
          <p className={s.lead}>
            الملف بتاعك متسجل عند المكتب، لكن لسه محدش فعّل مشاركة أي حاجة معاك. المكتب هيتواصل معاك لما يبقى فيه حاجة تخصك تتعرض هنا.
          </p>
          <p className={s.lead}>لو محتاج حاجة دلوقتي، كلّم المكتب على نفس الطريقة اللي بتتكلم بيها معاهم عادةً.</p>
        </Card>
      ) : gated ? (
        <Card title="القضايا لسه مش مشتركة">
          <p className={s.lead}>
            المكتب لسه ما فعّلش مشاركة القضايا معاك. ده اختيار المكتب مش عطل في النظام — لما يفعّلها هتلاقي قضاياك هنا.
          </p>
        </Card>
      ) : cases.length === 0 ? (
        <EmptyState
          title="مفيش قضايا متسجلة باسمك"
          body="المكتب مفعّل مشاركة القضايا، لكن مفيش قضية متسجل عليها اسمك لحد دلوقتي. لو ده مش متوقع، كلّم المكتب."
        />
      ) : (
        <Card title={counted(cases.length, CASE_FORMS)} bodyless>
          <div className={s.rows} style={{ padding: 14 }}>
            {cases.map((c) => (
              <Link key={c.id} className={s.row} href={`/portal/cases/view?id=${encodeURIComponent(c.id)}`}>
                <div className={s.rowTop}>
                  <span className={s.rowNo}>
                    {c.caseYear === null ? '—' : arNum(c.caseYear)}/{c.caseNumber === null ? '—' : arNum(c.caseNumber)}
                  </span>
                  <Pill tone={c.nextSessionAt ? 'gold' : 'muted'}>
                    {c.status ? (STATUS_LABEL[c.status] ?? c.status) : 'حالة غير محددة'}
                  </Pill>
                </div>
                <div className={s.rowSubject}>{c.subject ?? 'قضية بدون موضوع مسجل'}</div>
                <div className={s.rowMeta}>
                  {c.nextSessionAt
                    ? `الجلسة الجاية ${dateYMD(c.nextSessionAt)} — ${timeHM(c.nextSessionAt)}`
                    : 'مفيش جلسة جاية محددة'}
                </div>
              </Link>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}
