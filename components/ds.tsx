'use client';

// مكتبة مكوّنات واحدة لكل الشاشات: RTL، ووضع نهاري وليلي، وكل لون من توكن.
// الأيقونات كلها من Lucide ومقاسها واحد، ومفيش إيموجي مكان أيقونة.
import React, { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, AlertTriangle, Check, CheckCircle2, ChevronLeft, ChevronRight, Info,
  Loader2, Search, X, CalendarDays, ChevronDown, Inbox, RotateCw,
} from 'lucide-react';
import { arNum } from '@/lib/ar';

/* ───────────────────────── Button ───────────────────────── */
type BtnVariant = 'primary' | 'gold' | 'secondary' | 'ghost' | 'danger';
type BtnSize = 'sm' | 'md' | 'lg';

const BTN_VARIANT: Record<BtnVariant, string> = {
  primary: 'bg-[var(--primary)] text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]',
  gold: 'bg-gradient-to-bl from-[var(--brand-champagne)] to-[var(--accent-strong)] text-[var(--text-on-gold)] font-extrabold hover:brightness-[1.04]',
  secondary: 'bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] hover:bg-[var(--surface-hover)]',
  ghost: 'bg-transparent text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]',
  danger: 'bg-[var(--danger-solid)] text-white hover:brightness-110',
};
// مقاسات اللمس: md الافتراضي 48px (البريف)، sm 44px للمكان المزدحم،
// وlg أكبر. الارتفاع حقيقي مش padding شفاف — العنصر بيتقاس كده فعلًا.
const BTN_SIZE: Record<BtnSize, string> = {
  sm: 'h-11 px-3.5 text-[12.5px] gap-1.5',
  md: 'h-12 px-4 text-[13.5px] gap-2',
  lg: 'h-14 px-6 text-[15px] gap-2',
};

// حالات الزرار في مكان واحد: عادي · hover · pressed · loading · disabled ·
// success · error. الحالة نجاح/فشل بتلوّن الزرار وبتغيّر الأيقونة، ومش بتغيّر
// اللي بيحصل — التنفيذ مسؤولية الشاشة.
export type BtnState = 'success' | 'error';

export function Button({
  children, variant = 'primary', size = 'md', icon: Icon, iconAfter: IconAfter,
  loading, state, full, className = '', ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant; size?: BtnSize; icon?: React.ElementType; iconAfter?: React.ElementType;
  loading?: boolean; state?: BtnState | null; full?: boolean;
}) {
  const stateClass = state === 'success' ? 'hl-btn-ok' : state === 'error' ? 'hl-btn-err' : '';
  return (
    <button
      {...rest}
      type={rest.type ?? 'button'}
      aria-busy={loading ? true : undefined}
      disabled={rest.disabled || loading}
      className={`hl-btn inline-flex items-center justify-center rounded-[var(--radius)] font-semibold ${BTN_VARIANT[variant]} ${BTN_SIZE[size]} ${full ? 'w-full' : ''} ${stateClass} ${loading ? 'cursor-progress' : 'disabled:opacity-55 disabled:cursor-not-allowed'} ${className}`}
    >
      {loading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : state === 'success' ? <CheckCircle2 size={16} aria-hidden /> : state === 'error' ? <AlertCircle size={16} aria-hidden /> : Icon ? <Icon size={16} aria-hidden /> : null}
      {children}
      {IconAfter && !loading && !state ? <IconAfter size={16} aria-hidden /> : null}
    </button>
  );
}

/* ─────────────────────── IconButton ─────────────────────── */
export function IconButton({ label, icon: Icon, variant = 'ghost', size = 'md', className = '', tipAlign = 'center', tipSide = 'top', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string; icon: React.ElementType; variant?: BtnVariant; size?: BtnSize; tipAlign?: 'center' | 'start' | 'end'; tipSide?: 'top' | 'bottom';
}) {
  const box = size === 'sm' ? 'h-11 w-11' : size === 'lg' ? 'h-14 w-14' : 'h-12 w-12';
  return (
    <Tooltip label={label} align={tipAlign} side={tipSide}>
      <button
        {...rest}
        aria-label={label}
        className={`inline-flex items-center justify-center rounded-[var(--radius)] transition disabled:opacity-55 ${box} ${BTN_VARIANT[variant]} ${className}`}
      >
        <Icon size={17} aria-hidden />
      </button>
    </Tooltip>
  );
}

/* ───────────────────── Inputs / Field ───────────────────── */
export function Field({ label, hint, error, required, htmlFor, children }: {
  label?: string; hint?: string; error?: string; required?: boolean; htmlFor?: string; children: React.ReactNode;
}) {
  return (
    <div className="w-full">
      {label ? (
        <label htmlFor={htmlFor} className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-muted)]">
          {label}{required ? <span className="text-[var(--danger)]"> *</span> : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <p className="mt-1 flex items-center gap-1 text-[11.5px] text-[var(--danger)]"><AlertCircle size={13} aria-hidden />{error}</p>
      ) : hint ? (
        <p className="mt-1 text-[11.5px] text-[var(--text-subtle)]">{hint}</p>
      ) : null}
    </div>
  );
}

const FIELD_BASE =
  'w-full rounded-[var(--radius)] border bg-[var(--surface)] px-3 text-[13.5px] text-[var(--text)] outline-none transition placeholder:text-[var(--text-subtle)] hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:shadow-[var(--focus)] disabled:opacity-60';

export function Input({ label, hint, error, icon: Icon, className = '', ...rest }: React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string; hint?: string; error?: string; icon?: React.ElementType;
}) {
  const id = useId();
  const invalid = Boolean(error);
  return (
    <Field label={label} hint={hint} error={error} required={rest.required} htmlFor={id}>
      <div className="relative">
        {Icon ? <Icon size={16} className="pointer-events-none absolute inset-inline-start-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" style={{ insetInlineStart: 10 }} aria-hidden /> : null}
        <input
          id={id}
          {...rest}
          className={`${FIELD_BASE} h-10 ${invalid ? 'border-[var(--danger)]' : 'border-[var(--border)]'} ${Icon ? 'ps-9' : ''} ${className}`}
          style={Icon ? { paddingInlineStart: 32 } : undefined}
        />
      </div>
    </Field>
  );
}

export function Textarea({ label, hint, error, className = '', ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: string; error?: string }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} required={rest.required} htmlFor={id}>
      <textarea id={id} {...rest} className={`${FIELD_BASE} min-h-[96px] py-2 leading-7 ${error ? 'border-[var(--danger)]' : 'border-[var(--border)]'} ${className}`} />
    </Field>
  );
}

export function Select({ label, hint, error, options, className = '', ...rest }: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string; hint?: string; error?: string; options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} required={rest.required} htmlFor={id}>
      <div className="relative">
        <select id={id} {...rest} className={`${FIELD_BASE} h-10 appearance-none border-[var(--border)] pe-9 ${className}`}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" style={{ insetInlineEnd: 10 }} aria-hidden />
      </div>
    </Field>
  );
}

export function SearchInput({ value, onChange, placeholder = 'بحث…', onClear, className = '' }: {
  value: string; onChange: (v: string) => void; placeholder?: string; onClear?: () => void; className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Search size={16} className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" style={{ insetInlineStart: 10 }} aria-hidden />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${FIELD_BASE} h-10 border-[var(--border)]`}
        style={{ paddingInlineStart: 32, paddingInlineEnd: value ? 32 : 12 }}
        aria-label={placeholder}
      />
      {value ? (
        <button type="button" onClick={() => { onChange(''); onClear?.(); }} aria-label="مسح البحث"
          className="absolute top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-subtle)] hover:bg-[var(--surface-hover)]" style={{ insetInlineEnd: 6 }}>
          <X size={14} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

export function DatePicker({ label, hint, error, value, onChange, placeholder = 'اختار التاريخ', required, name }: {
  label?: string; hint?: string; error?: string; value: string; onChange: (v: string) => void; placeholder?: string; required?: boolean; name?: string;
}) {
  // المتصفح بيرسم حقل التاريخ بلغته هو (mm/dd/yyyy في متصفح إنجليزي)، فبنحط
  // التاريخ العربي فوق الحقل الأصلي الشفاف، والضغط لسه بيفتح تقويم المتصفح.
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={id}>
      <div className="relative">
        <div className={`flex h-10 items-center justify-between gap-2 rounded-[var(--radius)] border bg-[var(--surface)] px-3 text-[13.5px] ${error ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}>
          <span className={value ? 'text-[var(--text)]' : 'text-[var(--text-subtle)]'}>
            {value ? arDate(value) : placeholder}
          </span>
          <CalendarDays size={16} className="shrink-0 text-[var(--text-subtle)]" aria-hidden />
        </div>
        <input
          id={id}
          name={name}
          type="date"
          value={value}
          required={required}
          aria-label={label ?? placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
    </Field>
  );
}

// تاريخ بالعربي وبأرقام عربية: ١٨ ديسمبر ٢٠٢٦
function arDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

export function Checkbox({ label, hint, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <input id={id} type="checkbox" {...rest} className="ds-check mt-1" />
      <label htmlFor={id} className="text-[13px] text-[var(--text)]">
        {label}
        {hint ? <span className="mt-0.5 block text-[11.5px] text-[var(--text-subtle)]">{hint}</span> : null}
      </label>
    </div>
  );
}

export function Radio({ label, name, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId();
  return (
    <div className="flex items-center gap-2.5">
      <input id={id} type="radio" name={name} {...rest} className="ds-radio" />
      <label htmlFor={id} className="text-[13px] text-[var(--text)]">{label}</label>
    </div>
  );
}

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <div className="text-[13px] font-semibold text-[var(--text)]">{label}</div>
        {hint ? <div className="mt-0.5 text-[11.5px] text-[var(--text-subtle)]">{hint}</div> : null}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} data-on={checked} className="ds-switch" onClick={() => onChange(!checked)}>
        <i aria-hidden />
      </button>
    </div>
  );
}

/* ───────────────────────── Badge ────────────────────────── */
export type Tone = 'neutral' | 'gold' | 'success' | 'warning' | 'danger' | 'info';
const TONE: Record<Tone, { bg: string; fg: string; bd: string }> = {
  neutral: { bg: 'var(--bg-subtle)', fg: 'var(--text-muted)', bd: 'var(--border)' },
  gold: { bg: 'var(--accent-soft)', fg: 'var(--accent-ink)', bd: 'var(--border-accent)' },
  success: { bg: 'var(--success-bg)', fg: 'var(--success-ink)', bd: 'var(--success-border)' },
  warning: { bg: 'var(--warning-bg)', fg: 'var(--warning-ink)', bd: 'var(--warning-border)' },
  danger: { bg: 'var(--danger-bg)', fg: 'var(--danger)', bd: 'var(--danger-border)' },
  info: { bg: 'var(--info-bg)', fg: 'var(--info)', bd: 'var(--info-border)' },
};

export function Badge({ children, tone = 'neutral', dot, className = '' }: { children: React.ReactNode; tone?: Tone; dot?: boolean; className?: string }) {
  const t = TONE[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold ${className}`}
      style={{ background: t.bg, color: t.fg, borderColor: t.bd }}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full" style={{ background: t.fg }} aria-hidden /> : null}
      {children}
    </span>
  );
}

/* ──────────────────────── Tooltip ───────────────────────── */
export function Tooltip({ label, children, align = 'center', side = 'top' }: { label: string; children: React.ReactNode; align?: 'center' | 'start' | 'end'; side?: 'top' | 'bottom' }) {
  return (
    <span className="ds-tip" data-tip-align={align} data-tip-side={side}>
      {children}
      <span role="tooltip">{label}</span>
    </span>
  );
}

/* ──────────────────────── Dropdown ──────────────────────── */
export function Dropdown({ trigger, items, align = 'start' }: {
  trigger: (p: { open: boolean; toggle: () => void }) => React.ReactNode;
  items: { label: string; icon?: React.ElementType; onSelect?: () => void; danger?: boolean; separator?: boolean }[];
  align?: 'start' | 'end';
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="relative inline-block" ref={box}>
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {open ? (
        <div className="ds-menu" style={align === 'end' ? { insetInlineEnd: 0 } : { insetInlineStart: 0 }} role="menu">
          {items.map((it, i) => (
            <React.Fragment key={`${it.label}-${i}`}>
              {it.separator ? <div className="my-1 h-px bg-[var(--border)]" /> : null}
              <button type="button" role="menuitem" className="ds-menu-item" data-danger={it.danger ? 'true' : 'false'}
                onClick={() => { setOpen(false); it.onSelect?.(); }}>
                {it.icon ? <it.icon size={15} aria-hidden /> : null}
                {it.label}
              </button>
            </React.Fragment>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ───────────────────────── Modal ────────────────────────── */
export function Modal({ open, onClose, title, children, footer, width = 520 }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; width?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="ds-overlay" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ds-modal" role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth: width }}>
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <h2 className="text-[15px] font-bold text-[var(--text)]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
            <X size={17} aria-hidden />
          </button>
        </div>
        <div className="px-5 py-4 text-[13px] text-[var(--text)]">{children}</div>
        {footer ? <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface-sunken)] px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

/* ───────────────────────── Drawer ───────────────────────── */
export function Drawer({ open, onClose, title, children, footer }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="ds-overlay" style={{ justifyContent: 'flex-start', padding: 0 }} role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="ds-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5">
          <h2 className="text-[15px] font-bold text-[var(--text)]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
            <X size={17} aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 text-[13px]">{children}</div>
        {footer ? <div className="border-t border-[var(--border)] px-4 py-3">{footer}</div> : null}
      </aside>
    </div>
  );
}

/* ────────────────────────── Tabs ────────────────────────── */
export function Tabs({ tabs, value, onChange }: { tabs: { id: string; label: string; icon?: React.ElementType }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="tablist" className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border)]">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} data-active={value === t.id} className="ds-tab" onClick={() => onChange(t.id)}>
          {t.icon ? <t.icon size={15} aria-hidden /> : null}
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ────────────────────────── Card ────────────────────────── */
export function Card({ children, className = '', pad = true }: { children: React.ReactNode; className?: string; pad?: boolean }) {
  return <div className={`rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow)] ${pad ? 'p-4 md:p-5' : ''} ${className}`}>{children}</div>;
}

export function CardHeader({ title, subtitle, action, icon: Icon }: { title: string; subtitle?: string; action?: React.ReactNode; icon?: React.ElementType }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div className="flex items-start gap-2.5">
        {Icon ? (
          <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--accent-ink)]">
            <Icon size={16} aria-hidden />
          </span>
        ) : null}
        <div>
          <h3 className="text-[14.5px] font-bold leading-6 text-[var(--text)]">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

/* ────────────────────────── Table ───────────────────────── */
export function Table({ columns, children, empty }: { columns: { key: string; label: string; align?: 'start' | 'end' }[]; children: React.ReactNode; empty?: React.ReactNode }) {
  const hasRows = React.Children.count(children) > 0;
  return (
    <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)]">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="bg-[var(--bg-subtle)] text-[var(--text-muted)]">
            {columns.map((c) => (
              <th key={c.key} className="whitespace-nowrap px-3 py-2.5 font-semibold" style={{ textAlign: c.align === 'end' ? 'end' : 'start' }}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {hasRows ? children : (
            <tr><td colSpan={columns.length} className="px-3 py-6 text-center text-[var(--text-muted)]">{empty ?? 'لا توجد بيانات'}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Tr({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return <tr onClick={onClick} className={`border-t border-[var(--border)] ${onClick ? 'cursor-pointer hover:bg-[var(--surface-hover)]' : 'hover:bg-[var(--surface-hover)]'}`}>{children}</tr>;
}
export function Td({ children, align = 'start', className = '' }: { children: React.ReactNode; align?: 'start' | 'end'; className?: string }) {
  return <td className={`px-3 py-2.5 align-top text-[var(--text)] ${className}`} style={{ textAlign: align === 'end' ? 'end' : 'start' }}>{children}</td>;
}

/* ─────────────────────── Pagination ─────────────────────── */
export function Pagination({ page, pages, onChange, total }: { page: number; pages: number; onChange: (p: number) => void; total?: number }) {
  if (pages <= 1) return null;
  const btn = 'flex h-11 min-w-11 items-center justify-center rounded-[8px] border border-[var(--border)] px-2 text-[12.5px] text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-40';
  return (
    <div className="mt-3 flex items-center justify-between gap-3">
      <span className="text-[11.5px] text-[var(--text-muted)]">
        صفحة {arNum(page)} من {arNum(pages)}{typeof total === 'number' ? ` — ${arNum(total)} سجل` : ''}
      </span>
      <div className="flex items-center gap-1.5">
        <button type="button" className={btn} onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="السابق"><ChevronRight size={15} aria-hidden /></button>
        <button type="button" className={btn} onClick={() => onChange(page + 1)} disabled={page >= pages} aria-label="التالي"><ChevronLeft size={15} aria-hidden /></button>
      </div>
    </div>
  );
}

/* ──────────────────────── Alert ─────────────────────────── */
export function Alert({ tone = 'info', title, children, onClose }: { tone?: Tone; title?: string; children: React.ReactNode; onClose?: () => void }) {
  const map: Record<string, { bg: string; bd: string; fg: string; Icon: React.ElementType }> = {
    info: { bg: 'var(--info-bg)', bd: 'var(--info-border)', fg: 'var(--info)', Icon: Info },
    success: { bg: 'var(--success-bg)', bd: 'var(--success-border)', fg: 'var(--success-ink)', Icon: CheckCircle2 },
    warning: { bg: 'var(--warning-bg)', bd: 'var(--warning-border)', fg: 'var(--warning-ink)', Icon: AlertTriangle },
    danger: { bg: 'var(--danger-bg)', bd: 'var(--danger-border)', fg: 'var(--danger)', Icon: AlertCircle },
    gold: { bg: 'var(--accent-soft)', bd: 'var(--border-accent)', fg: 'var(--accent-ink)', Icon: Info },
    neutral: { bg: 'var(--bg-subtle)', bd: 'var(--border)', fg: 'var(--text-muted)', Icon: Info },
  };
  const s = map[tone] ?? map.info;
  return (
    <div className="ds-alert" data-tone={tone} style={{ background: s.bg, borderColor: s.bd, color: s.fg }} role="status">
      <s.Icon size={16} className="mt-0.5 shrink-0" aria-hidden />
      <div className="flex-1 text-[var(--text)]">
        {title ? <div className="mb-0.5 text-[12.5px] font-bold" style={{ color: s.fg }}>{title}</div> : null}
        {children}
      </div>
      {onClose ? (
        <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded p-1 hover:bg-black/5" style={{ color: s.fg }}><X size={14} aria-hidden /></button>
      ) : null}
    </div>
  );
}

/* ───────────────────────── Toast ────────────────────────── */
type ToastItem = { id: number; tone: Tone; text: string };
const ToastCtx = createContext<{ push: (text: string, tone?: Tone) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: string, tone: Tone = 'success') => {
    const id = Date.now() + Math.random();
    setItems((v) => [...v, { id, tone, text }]);
    setTimeout(() => setItems((v) => v.filter((i) => i.id !== id)), 4200);
  }, []);
  const value = useMemo(() => ({ push }), [push]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="ds-toast">
        {items.map((i) => {
          const s = TONE[i.tone];
          return (
            <div key={i.id} className="flex items-center gap-2 rounded-[var(--radius)] border px-3.5 py-2.5 text-[12.5px] shadow-[var(--shadow-lg)]"
              style={{ background: 'var(--surface-raised)', borderColor: s.bd, color: 'var(--text)' }} role="status">
              {i.tone === 'success' ? <Check size={15} style={{ color: s.fg }} aria-hidden /> : <AlertCircle size={15} style={{ color: s.fg }} aria-hidden />}
              <span>{i.text}</span>
              <button type="button" onClick={() => setItems((v) => v.filter((x) => x.id !== i.id))} aria-label="إغلاق" className="ms-1 rounded p-0.5 text-[var(--text-subtle)] hover:bg-[var(--surface-hover)]">
                <X size={13} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  return ctx ?? { push: () => {} };
}

/* ─────────────── Skeleton / Empty / Error ───────────────── */
export function Skeleton({ className = '', h = 14, w = '100%' }: { className?: string; h?: number; w?: number | string }) {
  return <div className={`ds-skel ${className}`} style={{ height: h, width: w }} aria-hidden />;
}

export function EmptyState({ title, hint, icon: Icon = Inbox, action }: { title: string; hint?: string; icon?: React.ElementType; action?: React.ReactNode }) {
  return (
    <div className="ds-empty">
      <Icon size={26} className="text-[var(--text-subtle)]" aria-hidden />
      <div className="text-[13.5px] font-semibold text-[var(--text)]">{title}</div>
      {hint ? <div className="max-w-sm text-[12px]">{hint}</div> : null}
      {action}
    </div>
  );
}

export function ErrorState({ title = 'تعذّر تحميل البيانات', hint, onRetry }: { title?: string; hint?: string; onRetry?: () => void }) {
  return (
    <div className="ds-empty" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)' }}>
      <AlertCircle size={26} style={{ color: 'var(--danger)' }} aria-hidden />
      <div className="text-[13.5px] font-semibold" style={{ color: 'var(--danger)' }}>{title}</div>
      {hint ? <div className="max-w-sm text-[12px] text-[var(--text-muted)]">{hint}</div> : null}
      {onRetry ? <Button variant="secondary" size="sm" icon={RotateCw} onClick={onRetry}>إعادة المحاولة</Button> : null}
    </div>
  );
}
