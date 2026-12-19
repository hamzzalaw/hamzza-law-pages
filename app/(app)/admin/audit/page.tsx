'use client';

import { useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { dt } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { Empty, Spinner } from '@/components/ui';
import { AdminTabs } from '@/components/AdminTabs';

type AuditRow = {
  id: string;
  at: string;
  actor?: string | null;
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
  'session.decision': 'قرار جلسة',
  'session.create': 'إضافة جلسة',
  'notification.read': 'قراءة تنبيه',
  'USER_ACTIVATE': 'تنشيط مستخدم',
  'USER_DEACTIVATE': 'إيقاف مستخدم',
  'client.power_of_attorney.create': 'إضافة توكيل',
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
};

export default function AdminAuditPage() {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');

  useEffect(() => {
    let alive = true;
    api<AuditRow[]>('/audit')
      .then((res) => alive && setRows(Array.isArray(res) ? res : []))
      .catch((e) => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
  }, []);

  const entities = useMemo(() => Array.from(new Set((rows ?? []).map((r) => r.entityType).filter(Boolean) as string[])), [rows]);
  const actions = useMemo(() => Array.from(new Set((rows ?? []).map((r) => r.action).filter(Boolean))), [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim();
    return (rows ?? [])
      .filter((r) => (entity.trim() ? String(r.entityType ?? '').toLowerCase().includes(entity.trim().toLowerCase()) : true))
      .filter((r) => (action.trim() ? String(r.action ?? '').toLowerCase().includes(action.trim().toLowerCase()) : true))
      .filter((r) =>
        needle
          ? [r.actor, r.action, r.entityType, r.entityId, ACTION_LABEL[r.action] ?? '']
              .filter(Boolean)
              .some((v) => String(v).includes(needle))
          : true,
      )
      .slice()
      .sort((a, b) => (a.at < b.at ? 1 : -1));
  }, [rows, q, entity, action]);

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">سجل الحركات</h1>
        <p className="muted mt-1">{rows ? `${arNum(rows.length)} حركة مسجلة` : 'جارٍ التحميل…'} — الأحدث أولًا، ومن فعل ماذا ومتى.</p>
      </header>

      <AdminTabs />

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}

      <div className="card card-pad space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} className="input" placeholder="ابحث بالفاعل أو الحركة…" />
          <input list="audit-entities" value={entity} onChange={(e) => setEntity(e.target.value)} className="input" placeholder="نوع الكيان (اقتراحات من السجل)" />
          <datalist id="audit-entities">
            {entities.map((e) => (
              <option key={e} value={e}>
                {ENTITY_LABEL[e] ?? e}
              </option>
            ))}
          </datalist>
          <input list="audit-actions" value={action} onChange={(e) => setAction(e.target.value)} className="input" placeholder="الحركة (نص حر أو من الاقتراحات)" />
          <datalist id="audit-actions">
            {actions.map((a) => (
              <option key={a} value={a}>
                {ACTION_LABEL[a] ?? a}
              </option>
            ))}
          </datalist>
        </div>

        {!rows && !error ? <Spinner label="جارٍ تحميل السجل…" /> : null}
        {rows && filtered.length === 0 ? <Empty>لا حركة مطابقة — جرّب مسح الفلاتر.</Empty> : null}

        {filtered.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-right text-xs text-[var(--text-subtle)]">
                  <th className="py-2">الوقت</th>
                  <th className="py-2">الفاعل</th>
                  <th className="py-2">الحركة</th>
                  <th className="py-2">النوع</th>
                  <th className="py-2">التفاصيل</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100 align-top">
                    <td className="whitespace-nowrap py-2 text-[var(--text-muted)]">{dt(r.at)}</td>
                    <td className="py-2 font-semibold text-[var(--text)]">{r.actor ?? '—'}</td>
                    <td className="py-2">{ACTION_LABEL[r.action] ?? r.action}</td>
                    <td className="py-2 text-[var(--text-muted)]">{r.entityType ? ENTITY_LABEL[r.entityType] ?? r.entityType : '—'}</td>
                    <td className="py-2">
                      {r.before || r.after ? (
                        <details>
                          <summary className="cursor-pointer text-xs font-semibold text-gold">عرض</summary>
                          <pre dir="ltr" className="mt-1 max-w-[420px] overflow-x-auto rounded bg-[var(--surface-sunken)] p-2 text-[10px] leading-tight text-[var(--text-muted)]">
                            {JSON.stringify({ before: r.before, after: r.after }, null, 1)}
                          </pre>
                        </details>
                      ) : (
                        <span className="text-xs text-[var(--text-subtle)]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </div>
  );
}
