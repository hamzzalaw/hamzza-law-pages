'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { AdminNav } from '@/features/ui/admin-nav';
import { Card, EmptyState, Notice, PageHeader, Pill, StatCard, Timeline, styles as s, type TimelineItem } from '@/features/ui/kit';
import { dateTime, minutesLeft, num, relative } from '@/features/ui/format';
import { listOf, useResource } from '@/features/ui/use-resource';
import { DAY_FORMS, MINUTE_FORMS, REQUEST_FORMS, counted } from '@/lib/ar';

type Run = {
  id: string;
  fileName?: string | null;
  byteSize?: number | null;
  sizeLabel?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  status?: string | null;
  statusLabel?: string | null;
  location?: string | null;
  note?: string | null;
  error?: string | null;
  durationMs?: number | null;
  trigger?: string | null;
  triggerLabel?: string | null;
};

// الجدولة بتيجي من الخادم (`schedule`) — مفيش أي رقم مكتوب هنا. `dailyHour`
// و`label` من الـAPI، والواجهة بتعرضهم زي ما هما.
type Schedule = {
  cron?: string | null;
  timezone?: string | null;
  dailyHour?: number | null;
  label?: string | null;
  nextRunAt?: string | null;
};

type Health = {
  stale?: boolean;
  staleAfterDays?: number;
  runnerLate?: boolean;
  runnerLateAfterMinutes?: number;
};

const STATUS: Record<string, { label: string; tone: 'gold' | 'ok' | 'red' | 'muted' }> = {
  REQUESTED: { label: 'مطلوبة — مستنية التنفيذ', tone: 'gold' },
  RUNNING: { label: 'بتتنفذ دلوقتي', tone: 'gold' },
  SUCCEEDED: { label: 'ناجحة', tone: 'ok' },
  FAILED: { label: 'فاشلة', tone: 'red' },
};

const STALE_MINUTES = 60;

export function BackupScreen() {
  const load = useCallback(async () => {
    const res = await api<unknown>('/admin/backups');
    const envelope = (res ?? {}) as { health?: Health; backupHealth?: Health; schedule?: Schedule | null };
    const anyRes = res as { items?: unknown } | unknown[] | null;
    const runsKnown = Array.isArray(anyRes) || Array.isArray((anyRes as { items?: unknown })?.items);
    return {
      runs: listOf<Run>(res),
      runsKnown,
      health: envelope.health ?? envelope.backupHealth ?? null,
      schedule: envelope.schedule ?? null,
    };
  }, []);

  const { data, error, loading, reload } = useResource(load, []);
  const health = data?.health ?? null;
  const schedule = data?.schedule ?? null;
  const [requesting, setRequesting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const runs = data?.runs ?? [];
  // رد ٢٠٠ من غير قايمة النسخ مش «٠ نسخ فاشلة» — ده «مش معروف»، وأسوأ رقم يكذب هنا.
  const runsKnown = data?.runsKnown === true;
  const pending = runs.some((r) => r.status === 'REQUESTED' || r.status === 'RUNNING');
  const last = runs[0];
  const succeeded = runs.filter((r) => r.status === 'SUCCEEDED').length;
  const failed = runs.filter((r) => r.status === 'FAILED').length;

  // A request that is still waiting is worth watching for a few minutes: the
  // office machine may pick it up. Polling stops as soon as nothing is pending.
  useEffect(() => {
    if (!pending) return;
    const id = window.setInterval(() => {
      void reload();
    }, 20000);
    return () => window.clearInterval(id);
  }, [pending, reload]);

  const requestBackup = useCallback(async () => {
    setRequesting(true);
    setActionError(null);
    setOk(null);
    try {
      await api('/admin/backups', { method: 'POST', body: {} });
      setOk('طلبنا نسخة. جهاز المكتب هينفّذها، والحالة هتتحدّث هنا لوحدها.');
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setRequesting(false);
    }
  }, [reload]);

  const items: TimelineItem[] = useMemo(
    () =>
      runs.map((r) => {
        const st = STATUS[r.status ?? ''] ?? { label: r.statusLabel ?? r.status ?? 'حالة غير معروفة', tone: 'muted' as const };
        const isStale = r.status === 'REQUESTED';
        const left = isStale ? minutesLeft(r.startedAt, STALE_MINUTES) : 0;
        return {
          key: r.id,
          tone: st.tone === 'ok' ? 'ok' : st.tone === 'red' ? 'red' : 'gold',
          title: (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Pill tone={st.tone}>{st.label}</Pill>
              {/* مين طلب النسخة: الجدولة ولا المكتب ولا المنفّذ — الليبل من الخادم. */}
              {r.triggerLabel ? <span style={{ fontSize: 11.5, color: 'var(--text-subtle)' }}>({r.triggerLabel})</span> : null}
              <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>{r.fileName ?? 'نسخة احتياطية'}</span>
            </span>
          ),
          meta: r.startedAt ? dateTime(r.startedAt) : '',
          body: (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {r.status === 'SUCCEEDED' ? (
                <span>
                  خلصت{r.finishedAt ? ` في ${dateTime(r.finishedAt)}` : ''}
                  {r.sizeLabel ? ` — حجمها ${r.sizeLabel}` : ''}
                  {r.durationMs ? ` — استغرقت ${counted(Math.max(1, Math.round(r.durationMs / 60000)), MINUTE_FORMS)}` : ''}
                  {r.location ? ` — محفوظة في ${r.location}` : ''}.
                </span>
              ) : null}
              {r.status === 'FAILED' ? (
                <span>النسخة ما تمتش. {r.error ? `السبب: ${r.error}` : 'السبب مش موضّح في السجل.'} جرّب تاني بالزرار اللي تحت.</span>
              ) : null}
              {isStale ? (
                <span>
                  مستنية جهاز المكتب ينفّذها.{' '}
                  {left > 0
                    ? `لو منفذتش في خلال ${num(left)} دقيقة، بتتحول لفاشلة وبتظهر هنا بسببها.`
                    : 'عدّت المدة المسموحة — حدّث الصفحة عشان تشوف الحالة.'}
                </span>
              ) : null}
              {r.status === 'RUNNING' ? <span>بيتم تجهيز الملفات دلوقتي.</span> : null}
              {r.note ? <span style={{ color: 'var(--muted)' }}>{r.note}</span> : null}
            </div>
          ),
        };
      }),
    [runs],
  );

  return (
    <div className={s.page}>
      <PageHeader
        kicker="الإدارة"
        title="النسخ الاحتياطي"
        subtitle="نسخة كاملة من بيانات المكتب. الطلب بيتبعت من هنا، والتنفيذ بيتم على جهاز المكتب، والحالة بتتحدّث لوحدها."
        actions={
          <button type="button" className={s.btnGold} onClick={requestBackup} disabled={requesting || pending}>
            {requesting ? 'جارٍ الطلب…' : pending ? 'في طلب شغّال…' : 'اطلب نسخة الآن — بتبدأ خلال ٣٠ دقيقة'}
          </button>
        }
      />
      <AdminNav />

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
      {actionError ? (
        <Notice
          tone="error"
          action={
            <button type="button" className={s.btnGhost} onClick={requestBackup} disabled={requesting}>
              إعادة المحاولة
            </button>
          }
        >
          {actionError}
        </Notice>
      ) : null}
      {ok ? <Notice tone="ok">{ok}</Notice> : null}

      {schedule ? (
        <Card title="جدولة النسخ">
          <div className="space-y-1 text-sm">
            <div className="font-semibold">{schedule.label ?? 'جدولة النسخ التلقائي'}</div>
            <div style={{ color: 'var(--text-muted)' }}>
              التالي:{' '}
              {/* relative() بتحسب الفرق من دلوقتي للورا، فميعاد جاي كانت بتطلع «الآن».
                للميعاد الجاي بنكتب التاريخ نفسه. */}
              {schedule.nextRunAt ? dateTime(schedule.nextRunAt) : 'الخادم مش راجع ميعاد تالي'}
            </div>
            <div className="text-[11.5px]" style={{ color: 'var(--text-subtle)' }} dir="ltr">
              {schedule.cron ?? '—'}
              {schedule.timezone ? ` · ${schedule.timezone}` : ''}
            </div>
          </div>
        </Card>
      ) : null}

      {health?.stale ? (
        <Notice tone="warn">
          مفيش نسخة ناجحة من {counted(health.staleAfterDays ?? 8, DAY_FORMS)}. النسخة الاحتياطية اللي مش بتتنفذ بتبان ناجحة في السجل وهي مش
          موجودة — اطلب نسخة دلوقتي.
        </Notice>
      ) : null}
      {health?.runnerLate ? (
        <Notice tone="error">
          المنفّذ مش بيرد من أكتر من {counted(health.runnerLateAfterMinutes ?? 45, MINUTE_FORMS)}. الطلبات بتفضل مستنية — كلّم مدير النظام
          عشان يشوف جهاز المكتب.
        </Notice>
      ) : null}

      <div className={s.statGrid} style={error ? { display: 'none' } : undefined}>
        <StatCard
          label="آخر نسخة"
          value={loading ? '…' : last ? relative(last.finishedAt ?? last.startedAt) : 'مفيش'}
          hint={last ? (STATUS[last.status ?? '']?.label ?? last.statusLabel ?? '') : 'لسه مطلبتش نسخة'}
          tone={last?.status === 'FAILED' ? 'red' : last?.status === 'SUCCEEDED' ? 'ok' : 'gold'}
          icon="⇩"
        />
        <StatCard label="نسخ ناجحة" value={loading ? '…' : !runsKnown ? '—' : num(succeeded)} hint="من آخر الطلبات" tone="ok" icon="✓" />
        <StatCard
          label="نسخ فاشلة"
          value={loading ? '…' : !runsKnown ? '—' : num(failed)}
          hint="محتاجة إعادة محاولة"
          tone={failed > 0 ? 'red' : 'muted'}
          icon="!"
        />
        <StatCard
          label="الطلب الحالي"
          value={loading ? '…' : pending ? 'شغّال' : 'مفيش'}
          hint={pending ? 'مستني جهاز المكتب' : 'اضغط الزرار الذهبي لو محتاج نسخة'}
          tone={pending ? 'gold' : 'navy'}
          icon="◔"
        />
      </div>

      {/* السجل والشرح بيعرضوا عدّاد «طلب» وعمر آخر نسخة — الاتنين ادعاء لما الطلب يفشل. */}
      <div style={error ? { display: 'none' } : undefined}>
        <Card
          title="سجل النسخ"
          bodyless
          aside={
            <span className={s.statHint}>{loading ? 'جارٍ التحميل…' : !runsKnown ? '—' : `${counted(runs.length, REQUEST_FORMS)}`}</span>
          }
        >
          {loading ? (
            <div style={{ padding: 18 }}>
              <div className={s.skel} style={{ width: '60%' }} />
            </div>
          ) : error ? null : runs.length === 0 ? (
            <EmptyState icon="⇩" title="مفيش نسخ لسه" body="أول ضغطة على «اعمل نسخة دلوقتي» هتظهر هنا بحالتها، وبتفضل في السجل." />
          ) : (
            <Timeline items={items} />
          )}
        </Card>
      </div>
      <Card title="محتاج تعرف">
        <ul
          style={{
            margin: 0,
            paddingInlineStart: 18,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            fontSize: 13,
            lineHeight: 1.8,
            color: 'var(--muted)',
          }}
        >
          <li>النسخة بتتنفذ على جهاز المكتب، مش على السيرفر — عشان كده الطلب بياخد وقت.</li>
          <li>لو الطلب عدّى عليه ساعة من غير تنفيذ، بيتحوّل تلقائيًا لفاشل بسبب واضح بدل ما يفضل معلّق.</li>
          <li>الفشل مش بيمسح حاجة: البيانات الأصلية زي ما هي، وإعادة المحاولة بتعمل طلب جديد.</li>
        </ul>
      </Card>
    </div>
  );
}
