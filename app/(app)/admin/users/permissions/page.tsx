'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { Flash, Spinner } from '@/components/ui';
import { AdminNav } from '@/features/ui/admin-nav';
import { ar } from '@/src/i18n/ar.ts';

const ROLE_LABEL = ar.enum.role as Record<string, string>;

type Cell = {
  action: string;
  label: string;
  key: string;
  note?: string | null;
  available: boolean;
  roleGranted: boolean;
  override: boolean | null;
  effective: boolean;
  locked: boolean;
};

type Module = { key: string; nameAr: string; note?: string | null; cells: Cell[] };

type Matrix = {
  user: { id: string; fullNameAr: string; username: string; roles: string[] };
  isAdmin: boolean;
  rolePermissions: string[];
  overrides: Record<string, boolean>;
  effectivePermissions: string[];
  modules: Module[];
};

export default function UserPermissionsPage() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const [data, setData] = useState<Matrix | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api<Matrix>(`/users/${id}/permissions`);
      setData(res);
    } catch (e) {
      setError(errorText(e));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function cycle(cell: Cell) {
    const next: boolean | null = cell.override === true ? false : cell.override === false ? null : !cell.roleGranted;
    setBusy(cell.key);
    setError(null);
    setOk(null);
    try {
      await api(`/users/${id}/permissions`, { method: 'PATCH', body: { key: cell.key, allowed: next } });
      setOk(
        next === null
          ? `${cell.label}: رجع لحكم الدور.`
          : next
            ? `${cell.label}: ممنوحة له شخصيًا.`
            : `${cell.label}: مسحوبة منه.`,
      );
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">صلاحيات المستخدم</h1>
        <p className="muted mt-1">
          {data
            ? // أدوار الخادم بأسمائها العربية: «LAWYER» كود، والشاشة مابتعرضش أكواد.
              `${data.user.fullNameAr} — ${data.user.username} — ${(data.user.roles ?? [])
                .map((r) => ROLE_LABEL[r] ?? 'دور غير معروف')
                .join('، ')}`
            : 'جارٍ التحميل…'} — اضغط الخانة تبدّل بين منح وسحب ورجوع للدور.
        </p>
      </header>

      <AdminNav />
      <Flash ok={ok} error={error} />

      <div className="flex flex-wrap gap-2 text-xs">
        <Link href="/admin/users" className="btn-ghost">
          ← رجوع للمستخدمين
        </Link>
        {id ? (
          <Link href={`/admin/users/cases?id=${id}`} className="btn-ghost">
            القضايا المسموحة
          </Link>
        ) : null}
      </div>

      {data?.isAdmin ? (
        <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-4 py-3 text-sm text-[var(--warning-ink)]">مدير المكتب عنده كل الصلاحيات، ومش ممكن سحبها منه.</div>
      ) : null}

      {!data && !error ? <Spinner label="جارٍ تحميل المصفوفة…" /> : null}

      {data ? (
        <div className="space-y-4">
          <div className="card card-pad">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="badge bg-[var(--success-bg)] text-ok">ممنوحة فعليًا {data.effectivePermissions.length}</span>
              <span className="badge bg-[var(--surface-sunken)] text-[var(--text-muted)]">من الدور {data.rolePermissions.length}</span>
              <span className="badge bg-[var(--warning-bg)] text-warn">تعديلات شخصية {Object.keys(data.overrides ?? {}).length}</span>
              <span className="muted">الصلاحية الفعلية = الدور + المنح − السحب.</span>
            </div>
          </div>

          {data.modules.map((m) => (
            <section key={m.key} className="card">
              <div className="border-b border-[var(--border)] px-4 py-3">
                <h2 className="h-title">{m.nameAr}</h2>
                {m.note ? <div className="muted text-xs">{m.note}</div> : null}
              </div>
              <div className="card-pad flex flex-wrap gap-2">
                {m.cells.map((c) => {
                  const tone = !c.available
                    ? 'bg-[var(--surface-sunken)] text-[var(--text-subtle)] cursor-not-allowed'
                    : c.locked
                      ? 'bg-navy/10 text-[var(--text)] cursor-not-allowed'
                      : c.override === true
                        ? 'bg-[var(--success-bg)] text-ok ring-1 ring-ok/30'
                        : c.override === false
                          ? 'bg-[var(--danger-bg)] text-danger ring-1 ring-danger/20'
                          : c.effective
                            ? 'bg-navy text-white'
                            : 'bg-white text-[var(--text-muted)] ring-1 ring-[var(--border)]';
                  const state = c.override === true ? 'ممنوحة' : c.override === false ? 'مسحوبة' : c.effective ? 'من الدور' : 'ممنوعة';
                  return (
                    <button
                      key={c.key}
                      type="button"
                      disabled={!c.available || c.locked || busy === c.key}
                      onClick={() => cycle(c)}
                      title={c.key}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${tone}`}
                    >
                      <span>{c.label}</span>
                      <span className="mr-2 opacity-70">— {state}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : null}
    </div>
  );
}
