'use client';

import { useCallback, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { AdminNav } from '@/features/ui/admin-nav';
import { Card, EmptyState, LoadingRows, Notice, PageHeader, Pill, styles as s } from '@/features/ui/kit';
import { dateYMD, longDate, num, timeHM } from '@/features/ui/format';
import { listOf, useResource } from '@/features/ui/use-resource';

type AuditRow = {
  id: string;
  at?: string | null;
  createdAt?: string | null;
  actor?: string | null;
  actorName?: string | null;
  actorId?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
};

const ACTION_LABEL: Record<string, string> = {
  'case.create': 'تسجيل قضية',
  'case.update': 'تعديل قضية',
  'case.status': 'تغيير حالة قضية',
  'case.status_change': 'تغيير حالة قضية',
  'case.archive': 'أرشفة قضية',
  'case.restore': 'استرجاع قضية',
  'client.create': 'إضافة موكل',
  'client.update': 'تعديل موكل',
  'document.upload': 'رفع مستند',
  'document.delete': 'حذف مستند',
  'fee.create': 'تسجيل بند أتعاب',
  'payment.create': 'تسجيل دفعة',
  'task.create': 'إضافة مهمة',
  'task.update': 'تعديل مهمة',
  'session.create': 'جدولة جلسة',
  'session.decision': 'قرار جلسة',
  'session.mark_missed': 'جلسة بدون نتيجة',
  'notification.read': 'قراءة تنبيه',
  'holiday.confirmed': 'تأكيد عطلة',
  'channel.revoked': 'إلغاء إعداد قناة',
  'settings.open_access_enabled': 'فتح الباب',
  USER_ACTIVATE: 'تنشيط مستخدم',
  USER_DEACTIVATE: 'إيقاف مستخدم',
  'user.create': 'إضافة مستخدم',
  'user.update': 'تعديل مستخدم',
  'auth.login': 'تسجيل دخول',
  'auth.logout': 'تسجيل خروج',
};

const ENTITY_LABEL: Record<string, string> = {
  Case: 'قضية',
  Client: 'موكل',
  ClientPowerOfAttorney: 'توكيل',
  Document: 'مستند',
  Payment: 'دفعة',
  Fee: 'أتعاب',
  Task: 'مهمة',
  Notification: 'تنبيه',
  CaseSession: 'جلسة',
  User: 'مستخدم',
  ChannelSetting: 'قناة إرسال',
  OfficialHoliday: 'عطلة',
  BackupRun: 'نسخة احتياطية',
};

const ACTION_FAMILIES = [
  { value: '', label: 'كل الحركات' },
  { value: 'case.', label: 'القضايا' },
  { value: 'client.', label: 'الموكلون' },
  { value: 'document.', label: 'المستندات' },
  { value: 'session.', label: 'الجلسات' },
  { value: 'task.', label: 'المهام' },
  { value: 'user.', label: 'المستخدمون' },
  { value: 'USER_', label: 'تفعيل/إيقاف مستخدم' },
  { value: 'channel.', label: 'قنوات الإرسال' },
  { value: 'settings.', label: 'الإعدادات' },
];

function actionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action.replace(/[._]/g, ' ');
}

export function AuditScreen() {
  const [family, setFamily] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [limit, setLimit] = useState(100);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (family) params.set('action', family);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    params.set('limit', String(limit));
    try {
      const res = await api<unknown>(`/admin/audit?${params.toString()}`);
      return listOf<AuditRow>(res);
    } catch {
      // Older deployments expose the same log without filters.
      const res = await api<unknown>('/audit');
      return listOf<AuditRow>(res);
    }
  }, [family, from, to, limit]);

  const { data, error, loading, reload } = useResource(load, [family, from, to, limit]);
  const rows = data ?? [];

  const filtered = useMemo(() => {
    const needle = q.trim();
    const list = rows
      .map((r) => ({ ...r, at: r.at ?? r.createdAt ?? null }))
      .filter((r) =>
        needle
          ? [r.actor, r.actorName, r.action, actionLabel(r.action), r.entityType, r.entityId]
              .filter(Boolean)
              .some((v) => String(v).includes(needle))
          : true,
      )
      .sort((a, b) => new Date(b.at ?? 0).getTime() - new Date(a.at ?? 0).getTime());
    return list;
  }, [rows, q]);

  const days = useMemo(() => {
    const map = new Map<string, AuditRow[]>();
    for (const r of filtered) {
      const key = r.at ? dateYMD(r.at) : 'بدون تاريخ';
      const bucket = map.get(key) ?? [];
      bucket.push(r);
      map.set(key, bucket);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <div className={s.page}>
      <PageHeader kicker="الإدارة" title="سجل النشاط" subtitle="كل حركة حسّاسة في المكتب: مين عملها، إمتى، وعلى أي حاجة. الأحدث أولًا." />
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

      <Card title="الفلاتر">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className={s.chips} role="group" aria-label="نوع الحركة">
            {ACTION_FAMILIES.map((f) => (
              <button
                key={f.value || 'all'}
                type="button"
                className={family === f.value ? s.chipOn : s.chip}
                aria-pressed={family === f.value}
                onClick={() => setFamily(f.value)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className={s.formGrid}>
            <div className={s.field}>
              <label className={s.label} htmlFor="audit-from">
                من تاريخ
              </label>
              <input id="audit-from" className={s.input} type="date" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className={s.field}>
              <label className={s.label} htmlFor="audit-to">
                إلى تاريخ
              </label>
              <input id="audit-to" className={s.input} type="date" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className={s.field}>
              <label className={s.label} htmlFor="audit-q">
                بحث
              </label>
              <input id="audit-q" className={s.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم، حركة، أو كيان" />
            </div>
          </div>
        </div>
      </Card>

      <Card
        title="الحركات"
        aside={
          <div className={s.row} style={{ gap: 8 }}>
            <span className={s.statHint}>{loading ? 'جارٍ التحميل…' : `${num(filtered.length)} حركة`}</span>
            <select
              className={s.select}
              style={{ width: 120 }}
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              aria-label="عدد الحركات"
            >
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={200}>200</option>
            </select>
          </div>
        }
        bodyless
      >
        {loading ? (
          <LoadingRows rows={4} />
        ) : filtered.length === 0 ? (
          <EmptyState icon="▤" title="مفيش حركات مطابقة" body="جرّب توسّع الفترة أو تشيل الفلاتر." />
        ) : (
          <div>
            {days.map(([day, list]) => (
              <div key={day}>
                <div
                  style={{
                    padding: '10px 18px',
                    background: 'var(--soft)',
                    borderTop: '1px solid var(--line)',
                    borderBottom: '1px solid var(--line)',
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--muted)',
                  }}
                >
                  {day === 'بدون تاريخ' ? day : `${longDate(list[0].at ?? undefined)}`}
                </div>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {list.map((r) => {
                    const hasDetail = r.before !== undefined || r.after !== undefined;
                    return (
                      <li
                        key={r.id}
                        style={{
                          display: 'flex',
                          gap: 12,
                          padding: '12px 18px',
                          borderBottom: '1px solid var(--line)',
                          alignItems: 'flex-start',
                        }}
                      >
                        <span className={s.tlMeta} style={{ flex: '0 0 62px' }}>
                          {r.at ? timeHM(r.at) : '—'}
                        </span>
                        <span className={`${s.tlDot} ${s.tlDotGold}`} aria-hidden="true" style={{ marginTop: 6 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className={s.row} style={{ gap: 8 }}>
                            <span style={{ fontSize: 13.5, fontWeight: 700 }}>{actionLabel(r.action)}</span>
                            {r.entityType ? <Pill tone="muted">{ENTITY_LABEL[r.entityType] ?? r.entityType}</Pill> : null}
                          </div>
                          <div className={s.rowMeta} style={{ marginTop: 3 }}>
                            <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{r.actor ?? r.actorName ?? 'النظام'}</span>
                            {r.entityId ? <span className={s.mono}>#{r.entityId.slice(0, 8)}</span> : null}
                            {r.ip ? (
                              <span dir="ltr" className={s.mono}>
                                {r.ip}
                              </span>
                            ) : null}
                          </div>
                          {hasDetail ? (
                            <details style={{ marginTop: 6 }}>
                              <summary style={{ cursor: 'pointer', fontSize: 11.5, fontWeight: 700, color: 'var(--gold-ink)' }}>
                                تفاصيل التغيير
                              </summary>
                              <pre
                                dir="ltr"
                                style={{
                                  margin: '6px 0 0',
                                  padding: 10,
                                  borderRadius: 10,
                                  background: 'var(--soft)',
                                  fontSize: 10.5,
                                  lineHeight: 1.6,
                                  overflowX: 'auto',
                                  maxWidth: '100%',
                                }}
                              >
                                {JSON.stringify({ before: r.before ?? null, after: r.after ?? null }, null, 1)}
                              </pre>
                            </details>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
