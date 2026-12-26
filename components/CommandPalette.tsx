'use client';

// لوحة الأوامر (⌘K / Ctrl+K): انتقال سريع وإجراءات، ونتائج البحث من نفس نقطة
// الخادم. كل نتيجة بتيجي من `/search` يعني نطاق الصلاحية بيتحدد عند الخادم؛
// والصفحات الإدارية مش بتظهر لغير المدير هنا كمان، مش في القائمة بس.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, Briefcase, CalendarDays, FileText, ListChecks, Plus, Search, UserPlus, Users,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/components/auth';
import { Dialog } from '@/src/features/ui/dialog';
import { NAV_GROUPS } from '@/components/Sidebar';
import { can as canPerm } from '@/lib/permissions';

type Hit = {
  kind: 'case' | 'client' | 'document';
  id: string;
  title: string;
  hint?: string;
  href: string;
};

type SearchResult = {
  cases?: { id: string; caseNumber: string; caseYear: number; subject?: string | null; clientName?: string | null }[];
  clients?: { id: string; fullName: string; fileNumber?: string | null; primaryPhone?: string | null }[];
  documents?: { id: string; title?: string | null; fileName?: string | null; caseId?: string | null; caseNumber?: string | null }[];
};

type Command = { id: string; label: string; group: string; icon: React.ElementType; href: string };

export function CommandPalette() {
  const router = useRouter();
  const { me } = useAuth();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  // فشل البحث مش «مفيش نتيجة». الاتنين كانوا بيتشافوا زي بعض.
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  // نفس قاعدة القائمة الجانبية: الظهور بالصلاحية، وكل بند بصلاحيته.
  const perms = me?.permissions ?? [];
  // `canPerm` بتتعامل مع `*` (المدير الكامل) — `perms.includes` كانت بتقفل المنيو
  // على حساب صلاحياته `["*"]`، فالراجل بيشوف قايمة فاضية.
  const can = (item: { adminOnly?: boolean; perm?: string }) => !item.adminOnly || (!!item.perm && canPerm(perms, item.perm));

  const actions: Command[] = useMemo(() => ([
    { id: 'new-case', label: 'قضية جديدة', group: 'إجراءات', icon: Plus, href: '/cases/new' },
    { id: 'new-client', label: 'موكل جديد', group: 'إجراءات', icon: UserPlus, href: '/clients/new' },
    { id: 'new-task', label: 'مهمة جديدة', group: 'إجراءات', icon: ListChecks, href: '/tasks' },
    { id: 'record-decision', label: 'تسجيل قرار جلسة', group: 'إجراءات', icon: CalendarDays, href: '/calendar' },
  ]), []);

  // التنقل: نفس مجموعات القائمة الجانبية، ومفلتر بالصلاحية زيها بالحرف.
  const nav: Command[] = useMemo(() => NAV_GROUPS.flatMap((g) =>
    g.items
      .filter(can)
      .map((i) => ({ id: `nav-${i.href}`, label: i.label, group: g.title, icon: i.icon, href: i.href }))
  ), [perms]);

  const commands = useMemo(() => [...actions, ...nav], [actions, nav]);
  const filtered = useMemo(() => {
    const q = term.trim();
    if (!q) return commands;
    return commands.filter((c) => c.label.includes(q) || c.group.includes(q));
  }, [commands, term]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  // البحث بيضرب الخادم، والخادم بيرجع بس اللي المستخدم يشوفه.
  useEffect(() => {
    const q = term.trim();
    if (!open || q.length < 2) { setHits([]); setBusy(false); return; }
    let alive = true;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const res = await api<SearchResult>(`/search?q=${encodeURIComponent(q)}`);
        if (!alive) return;
        const list: Hit[] = [
          ...(res.cases ?? []).map((c) => ({
            kind: 'case' as const, id: c.id, href: `/cases/view?id=${c.id}`,
            title: `${c.caseNumber}/${c.caseYear}`, hint: [c.clientName, c.subject].filter(Boolean).join(' — ') || undefined,
          })),
          ...(res.clients ?? []).map((c) => ({
            kind: 'client' as const, id: c.id, href: `/clients/view?id=${c.id}`,
            title: c.fullName, hint: [c.fileNumber, c.primaryPhone].filter(Boolean).join(' — ') || undefined,
          })),
          ...(res.documents ?? []).map((d) => ({
            kind: 'document' as const, id: d.id, href: d.caseId ? `/cases/view?id=${d.caseId}` : '/documents',
            title: d.title ?? d.fileName ?? 'مستند', hint: d.caseNumber ?? undefined,
          })),
        ];
        setHits(list);
        setFailed(false);
      } catch {
        if (alive) {
          setHits([]);
          setFailed(true);
        }
      } finally {
        if (alive) setBusy(false);
      }
    }, 220);
    return () => { alive = false; clearTimeout(t); };
  }, [term, open, retryKey]);

  const rows = useMemo(() => {
    const out: { key: string; label: string; group: string; icon: React.ElementType; go: () => void; hint?: string }[] = [];
    for (const c of filtered) {
      out.push({ key: c.id, label: c.label, group: c.group, icon: c.icon, go: () => { setOpen(false); router.push(c.href); } });
    }
    for (const h of hits) {
      out.push({
        key: `hit-${h.kind}-${h.id}`,
        label: h.title,
        group: h.kind === 'case' ? 'قضايا' : h.kind === 'client' ? 'موكلون' : 'مستندات',
        icon: h.kind === 'case' ? Briefcase : h.kind === 'client' ? Users : FileText,
        hint: h.hint,
        go: () => { setOpen(false); router.push(h.href); },
      });
    }
    return out;
  }, [filtered, hits, router]);

  useEffect(() => { setCursor(0); }, [term, open]);

  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, rows.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); rows[cursor]?.go(); }
  }, [rows, cursor]);

  let lastGroup = '';
  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      label="لوحة الأوامر"
      overlayClass="ds-overlay"
      overlayStyle={{ alignItems: 'flex-start', paddingTop: '10vh' }}
      panelClass="ds-modal"
      panelStyle={{ maxWidth: 560 }}
    >
        <div className="flex items-center gap-2 border-b px-3 py-2.5" style={{ borderColor: 'var(--border)' }}>
          <Search size={16} className="shrink-0 text-[var(--text-subtle)]" aria-hidden />
          <input
            ref={inputRef}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={onKeyDown}
            className="w-full bg-transparent text-[13.5px] text-[var(--text)] outline-none"
            placeholder="اكتب اسم قضية أو موكل، أو أمر…"
            aria-label="لوحة الأوامر"
          />
          <kbd className="hidden rounded border px-1.5 py-0.5 text-[10.5px] text-[var(--text-subtle)] sm:block" style={{ borderColor: 'var(--border)' }}>ESC</kbd>
        </div>

        <ul className="max-h-[52vh] overflow-y-auto py-1">
          {rows.length === 0 ? (
            <li className="px-4 py-6 text-center text-[12.5px] text-[var(--text-muted)]">
              {busy ? (
                'جارٍ البحث…'
              ) : failed ? (
                <span className="flex flex-col items-center justify-center gap-1">
                  <span>تعذّر البحث.</span>
                  {/* ٤٤×٤٤ مش زينة: الزرار ده اتقاس ٧٤×٢٢ في الفحص البصري،
                      وهدف لمس ٢٢px بيتضرب غلط على الموبايل. */}
                  <button
                    type="button"
                    className="rounded-md border px-3 text-[12.5px] font-semibold"
                    style={{ minHeight: 44, minWidth: 44, borderColor: 'var(--border)' }}
                    onClick={() => setRetryKey((k) => k + 1)}
                  >
                    إعادة المحاولة
                  </button>
                </span>
              ) : (
                'مفيش نتيجة مطابقة.'
              )}
            </li>
          ) : rows.map((r, i) => {
            const header = r.group !== lastGroup ? r.group : null;
            lastGroup = r.group;
            return (
              <li key={r.key}>
                {header ? <div className="px-3 pb-1 pt-2 text-[10.5px] font-bold tracking-wide text-[var(--text-subtle)]">{header}</div> : null}
                <button type="button" onMouseEnter={() => setCursor(i)} onClick={r.go}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-start text-[13px] ${i === cursor ? 'bg-[var(--surface-hover)] text-[var(--text)]' : 'text-[var(--text-muted)]'}`}>
                  <r.icon size={16} className="shrink-0 text-[var(--text-subtle)]" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-semibold">{r.label}</span>
                  {r.hint ? <span className="hidden max-w-[45%] truncate text-[11px] text-[var(--text-subtle)] sm:block">{r.hint}</span> : null}
                  {i === cursor ? <ArrowLeft size={13} className="shrink-0 text-[var(--text-subtle)]" aria-hidden /> : null}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center justify-between border-t px-3 py-2 text-[10.5px] text-[var(--text-subtle)]" style={{ borderColor: 'var(--border)' }}>
          <span>↑ ↓ للتنقل — Enter للفتح</span>
          <span>نتائج البحث من الخادم بنطاق صلاحيتك</span>
        </div>
    </Dialog>
  );
}

