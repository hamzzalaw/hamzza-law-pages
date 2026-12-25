'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Card, ChipBar, EmptyState, LoadingRows, Notice, PageHeader, Pill, styles as s } from '@/features/ui/kit';
import { PushToggle } from '@/components/PushToggle';
import { dateTime, num, relative } from '@/features/ui/format';
import { listOf, useResource } from '@/features/ui/use-resource';

type Notification = {
  id: string;
  type?: string | null;
  title?: string | null;
  body?: string | null;
  message?: string | null;
  createdAt?: string | null;
  readAt?: string | null;
  read?: boolean;
  caseId?: string | null;
  caseNumber?: string | null;
};

const TYPE_LABEL: Record<string, string> = {
  SESSION_REMINDER: 'تذكير جلسة',
  SESSION_CHANGED: 'تعديل موعد',
  MISSED_SESSION: 'جلسة بدون نتيجة',
  DEADLINE_APPROACHING: 'ميعاد قانوني',
  EXPERT_APPOINTMENT: 'موعد خبير',
  TASK_OVERDUE: 'مهمة متأخرة',
  POWER_OF_ATTORNEY_EXPIRING: 'توكيل قارب على الانتهاء',
  GENERAL: 'تنبيه عام',
};

const TYPE_TONE: Record<string, 'red' | 'warn' | 'gold' | 'navy' | 'muted'> = {
  MISSED_SESSION: 'red',
  TASK_OVERDUE: 'red',
  DEADLINE_APPROACHING: 'warn',
  SESSION_CHANGED: 'warn',
  SESSION_REMINDER: 'navy',
  EXPERT_APPOINTMENT: 'navy',
  GENERAL: 'muted',
};

type Filter = 'all' | 'unread' | 'session' | 'deadline' | 'task';

export function NotificationsScreen() {
  const load = useCallback(async () => {
    const res = await api<unknown>('/notifications');
    const items = listOf<Notification>(res);
    // رد ٢٠٠ من غير قائمة تنبيهات مش «٠ غير مقروء من ٠».
    const itemsKnown = Array.isArray(res) || Array.isArray((res as { items?: unknown } | null)?.items);
    const unread = Number((res as { unread?: number } | null)?.unread ?? items.filter((n) => !n.read && !n.readAt).length);
    return { items, unread, itemsKnown };
  }, []);

  const { data, error, loading, reload } = useResource(load, []);
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const items = data?.items ?? [];
  const itemsKnown = data?.itemsKnown === true;
  const unread = data?.unread ?? 0;

  const isUnread = (n: Notification) => !n.read && !n.readAt;

  const counts = useMemo(
    () => ({
      all: items.length,
      unread: items.filter(isUnread).length,
      session: items.filter((n) => (n.type ?? '').startsWith('SESSION')).length,
      deadline: items.filter((n) => n.type === 'DEADLINE_APPROACHING').length,
      task: items.filter((n) => n.type === 'TASK_OVERDUE').length,
    }),
    [items],
  );

  const rows = useMemo(() => {
    return items
      .filter((n) => {
        if (filter === 'unread') return isUnread(n);
        if (filter === 'session') return (n.type ?? '').startsWith('SESSION');
        if (filter === 'deadline') return n.type === 'DEADLINE_APPROACHING';
        if (filter === 'task') return n.type === 'TASK_OVERDUE';
        return true;
      })
      .slice()
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
  }, [items, filter]);

  async function markOne(id: string) {
    setBusy(true);
    setActionError(null);
    try {
      await api(`/notifications/${id}/read`, { method: 'POST', body: {} });
      await reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function markAll() {
    setBusy(true);
    setActionError(null);
    setOk(null);
    try {
      await api('/notifications/read-all', { method: 'POST' });
      setOk('اتقروا كلهم.');
      await reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.page}>
      <PageHeader
        kicker="التنبيهات"
        title="مركز التنبيهات"
        subtitle={
          loading
            ? 'جارٍ التحميل…'
            : error
              ? // الصفر مش فراغ: في حالة الخطأ مفيش عدّاد خالص.
                'العدّاد مش متاح لحد ما البيانات تتحمّل.'
              : `${!itemsKnown ? '—' : num(unread)} غير مقروء من ${!itemsKnown ? '—' : num(items.length)} — التنبيهات بتتولّد على الخادم من مواعيد القضايا الحقيقية.`
        }
        actions={
          unread > 0 ? (
            <button type="button" className={s.btnGold} onClick={markAll} disabled={busy}>
              {busy ? 'جارٍ…' : 'تحديد الكل كمقروء'}
            </button>
          ) : null
        }
      />

      <Card>
        <PushToggle />
      </Card>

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
      {ok ? <Notice tone="ok">{ok}</Notice> : null}

      {/* الشرائح بتحمل عدّادات، فبتختفي مع الخطأ بدل ما تعرض أصفار. */}
      <div style={error ? { display: 'none' } : undefined}>
        <ChipBar<Filter>
          label="تصفية التنبيهات"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'الكل', count: counts.all },
            { value: 'unread', label: 'غير مقروء', count: counts.unread },
            { value: 'session', label: 'الجلسات', count: counts.session },
            { value: 'deadline', label: 'المواعيد القانونية', count: counts.deadline },
            { value: 'task', label: 'المهام المتأخرة', count: counts.task },
          ]}
        />
      </div>

      <Card bodyless>
        {loading ? (
          <LoadingRows rows={4} />
        ) : error ? null : rows.length === 0 ? (
          <EmptyState
            icon="◔"
            title={items.length === 0 ? 'مفيش تنبيهات دلوقتي' : 'مفيش تنبيهات في التصنيف ده'}
            body={items.length === 0 ? 'أول ما يقرّب ميعاد جلسة أو تتأخر مهمة، التنبيه هيظهر هنا لوحده.' : 'جرّب تصنيف تاني من اللي فوق.'}
          />
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {rows.map((n) => {
              const type = n.type ?? 'GENERAL';
              const open = isUnread(n);
              return (
                <li
                  key={n.id}
                  style={{
                    display: 'flex',
                    gap: 12,
                    padding: '14px 18px',
                    borderTop: '1px solid var(--line)',
                    borderInlineStart: open ? '3px solid var(--accent)' : '3px solid transparent',
                    background: open ? 'rgba(200,162,74,.06)' : 'transparent',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div className={s.row} style={{ gap: 8 }}>
                      <Pill tone={TYPE_TONE[type] ?? 'muted'} dot={open}>
                        {TYPE_LABEL[type] ?? 'تنبيه'}
                      </Pill>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>{n.title ?? 'تنبيه'}</span>
                    </div>
                    {(n.body ?? n.message) ? (
                      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.7, color: 'var(--muted)' }}>{n.body ?? n.message}</p>
                    ) : null}
                    <div className={s.rowMeta}>
                      {open ? (
                        <button
                          type="button"
                          onClick={() => markOne(n.id)}
                          disabled={busy}
                          style={{
                            border: 0,
                            background: 'transparent',
                            display: 'inline-flex',
                            alignItems: 'center',
                            minHeight: 44,
                            padding: '0 4px',
                            font: 'inherit',
                            fontWeight: 700,
                            color: 'var(--accent-ink)',
                            cursor: 'pointer',
                          }}
                        >
                          تحديد كمقروء
                        </button>
                      ) : null}
                      <span className={s.num} title={n.createdAt ?? ''}>
                        {relative(n.createdAt)}
                      </span>
                      <span aria-hidden="true">—</span>
                      <span className={s.num}>{n.createdAt ? dateTime(n.createdAt) : ''}</span>
                      {n.caseId && n.caseNumber ? (
                        <>
                          <span aria-hidden="true">—</span>
                          <Link
                            href={`/cases/view?id=${n.caseId}`}
                            className={s.link}
                            style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', minHeight: 32, padding: '6px 2px' }}
                          >
                            قضية {n.caseNumber}
                          </Link>
                        </>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
        التحديد كمقروء بيمسح العلامة الذهبية من كل التنبيهات مرة واحدة. الخادم مش بيدعم تحديد تنبيه واحد لوحده.
      </p>
    </div>
  );
}
