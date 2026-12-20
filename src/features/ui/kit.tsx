'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import s from './ui.module.css';

/* ── page header ─────────────────────────────────────────────── */
export function PageHeader({
  kicker,
  title,
  subtitle,
  actions,
}: {
  kicker: string;
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className={s.head}>
      <div>
        <div className={s.kicker}>{kicker}</div>
        <h1 className={s.title}>{title}</h1>
        {subtitle ? <p className={s.sub}>{subtitle}</p> : null}
      </div>
      {actions ? <div className={s.row}>{actions}</div> : null}
    </header>
  );
}

/* ── card ────────────────────────────────────────────────────── */
export function Card({
  title,
  aside,
  children,
  bodyless = false,
  id,
}: {
  title?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  bodyless?: boolean;
  id?: string;
}) {
  return (
    <section className={s.card} id={id}>
      {title || aside ? (
        <div className={s.cardHead}>
          {typeof title === 'string' ? <h2 className={s.cardTitle}>{title}</h2> : title}
          {aside}
        </div>
      ) : null}
      <div className={bodyless ? s.cardBodyTight : s.cardBody}>{children}</div>
    </section>
  );
}

/* ── button ──────────────────────────────────────────────────── */
const BTN_VARIANTS = {
  gold: s.btnGold,
  navy: s.btnNavy,
  ghost: s.btnGhost,
  quiet: s.btnQuiet,
  danger: s.btnDanger,
} as const;

export type ButtonVariant = keyof typeof BTN_VARIANTS;

export function Button({
  variant = 'gold',
  busy = false,
  icon,
  children,
  className,
  disabled,
  type = 'button',
  ...rest
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  variant?: ButtonVariant;
  busy?: boolean;
  icon?: React.ReactNode;
  type?: 'button' | 'submit' | 'reset';
}) {
  const cls = [s.btn, BTN_VARIANTS[variant], busy ? s.btnBusyHost : '', className].filter(Boolean).join(' ');
  return (
    <button {...rest} type={type} className={cls} disabled={disabled || busy} aria-busy={busy || undefined}>
      {icon && !busy ? (
        <span aria-hidden="true" style={{ display: 'inline-flex' }}>
          {icon}
        </span>
      ) : null}
      <span className={busy ? s.btnBusyLabel : undefined}>{children}</span>
      {busy ? (
        <span className={s.btnBusyOverlay} aria-hidden="true">
          <span className={s.btnSpin} />
        </span>
      ) : null}
    </button>
  );
}

/* ── stat card ───────────────────────────────────────────────── */
const TONES: Record<string, string> = {
  navy: 'var(--brand-navy)',
  gold: 'var(--accent)',
  ok: 'var(--success)',
  warn: 'var(--warning)',
  red: 'var(--danger-ink)',
};

export function StatCard({
  label,
  value,
  hint,
  tone = 'navy',
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: keyof typeof TONES;
  icon?: string;
}) {
  return (
    <div className={s.stat} style={{ ['--accent' as string]: TONES[tone] }}>
      <span className={s.statLabel}>{label}</span>
      <span className={s.statValue}>{value}</span>
      {hint ? <span className={s.statHint}>{hint}</span> : null}
    </div>
  );
}

/* ── pill ────────────────────────────────────────────────────── */
export function Pill({
  children,
  tone = 'muted',
  dot = false,
  pulse = false,
}: {
  children: React.ReactNode;
  tone?: 'muted' | 'navy' | 'gold' | 'ok' | 'warn' | 'red';
  dot?: boolean;
  /** نقطة نابضة — للحالة اللي محتاجة انتباه بس، مش لكل شارة. */
  pulse?: boolean;
}) {
  const map = { muted: s.pill, navy: s.pillNavy, gold: s.pillGold, ok: s.pillOk, warn: s.pillWarn, red: s.pillRed };
  return (
    <span className={map[tone]}>
      {dot ? <span className={`${s.dot} ${pulse ? s.dotPulse : ''}`} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

/* ── notices ─────────────────────────────────────────────────── */
export function Notice({
  tone = 'info',
  children,
  action,
}: {
  tone?: 'info' | 'ok' | 'warn' | 'error';
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  const map = { info: s.note, ok: s.noteOk, warn: s.noteWarn, error: s.noteError };
  return (
    <div className={map[tone]} role={tone === 'error' ? 'alert' : 'status'}>
      <span className={s.noteMark} aria-hidden="true" />
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
      {action}
    </div>
  );
}

/* ── empty / loading ─────────────────────────────────────────── */
export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  icon?: React.ReactNode;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={s.empty}>
      <span className={s.emptyIcon} aria-hidden="true">
        {icon ?? (
          /* رسمة خطية دهبية بدل دايرة فاضية: تعني «مفيش حاجة هنا» مش «عطل». */
          <svg
            width="30"
            height="30"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l1.6 2h9.4A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z" />
            <path d="M8.5 13.5h7" />
          </svg>
        )}
      </span>
      <div className={s.emptyTitle}>{title}</div>
      {body ? <div className={s.emptyBody}>{body}</div> : null}
      {action}
    </div>
  );
}

export function LoadingRows({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className={s.srOnly}>جارٍ التحميل…</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={s.skelRow}>
          <div className={s.skel} style={{ width: `${58 - i * 6}%` }} />
          <div className={s.skel} style={{ width: `${34 + i * 5}%` }} />
        </div>
      ))}
    </div>
  );
}

/* ── chips ───────────────────────────────────────────────────── */
export function ChipBar<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  // على الموبايل الشريط بيبقى صف واحد بيتسحب أفقيًا. لازم القرص المختار
  // يبقى ظاهر في الكادر أول ما الشاشة تفتح، وإلا الفلتر الحالي مش باين.
  // بنحرّك الـscrollLeft بتاع الحاوية نفسها، مش scrollIntoView، عشان الصفحة
  // ما تقفزش لفوق أو لتحت.
  const barRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const bar = barRef.current;
    const el = activeRef.current;
    if (!bar || !el) return;
    if (bar.scrollWidth <= bar.clientWidth) return;
    // scrollIntoView بيتعامل مع RTL صح؛ حسابات offsetLeft/scrollLeft في RTL
    // كانت بتطلع صفر فمفيش حاجة بتتحرك. block:'nearest' يمنع أي قفزة رأسية.
    el.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [value, options.length]);

  return (
    <div className={s.chips} role="group" aria-label={label} ref={barRef}>
      {options.map((o) => (
        <button
          key={o.value}
          ref={o.value === value ? activeRef : undefined}
          type="button"
          className={o.value === value ? s.chipOn : s.chip}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count !== undefined ? <span style={{ opacity: 0.7 }}>{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/* ── toggle ──────────────────────────────────────────────────── */
export function Toggle({
  checked,
  onChange,
  label,
  disabled,
  describedBy,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      className={s.toggle}
      onClick={() => onChange(!checked)}
    >
      <span className={`${s.track} ${checked ? s.trackOn : ''}`} aria-hidden="true">
        <span className={s.knob} />
      </span>
    </button>
  );
}

/* ── stepper ─────────────────────────────────────────────────── */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div className={s.stepper}>
      <div className={s.stepTrack} aria-hidden="true">
        {steps.map((_, i) => (
          <span key={i} style={{ display: 'contents' }}>
            <span className={`${s.stepDot} ${i === current ? s.stepDotOn : i < current ? s.stepDotDone : ''}`}>{i + 1}</span>
            {i < steps.length - 1 ? (
              <span className={s.stepLine}>
                <span className={s.stepLineFill} style={{ width: i < current ? '100%' : '0%' }} />
              </span>
            ) : null}
          </span>
        ))}
      </div>
      <div className={s.stepLabels}>
        {steps.map((label, i) => (
          <span key={label} className={i === current ? s.stepLabelOn : undefined} aria-current={i === current ? 'step' : undefined}>
            {label}
          </span>
        ))}
      </div>
      <span className={s.srOnly} aria-live="polite">
        {`الخطوة ${current + 1} من ${steps.length}`}
      </span>
    </div>
  );
}

/* ── timeline ────────────────────────────────────────────────── */
export type TimelineItem = {
  key: string;
  tone?: 'muted' | 'gold' | 'ok' | 'red';
  title: React.ReactNode;
  meta?: React.ReactNode;
  body?: React.ReactNode;
  actions?: React.ReactNode;
};

export function Timeline({ items }: { items: TimelineItem[] }) {
  const dot = { muted: s.tlDot, gold: s.tlDotGold, ok: s.tlDotOk, red: s.tlDotRed };
  return (
    <div className={s.tl}>
      {items.map((it) => (
        <div key={it.key} className={s.tlRow}>
          <span className={`${s.tlDot} ${dot[it.tone ?? 'muted']}`} aria-hidden="true" />
          <div className={s.tlMain}>
            <div className={s.tlTop}>
              <span className={s.tlTitle}>{it.title}</span>
              {it.meta ? <span className={s.tlMeta}>{it.meta}</span> : null}
            </div>
            {it.body ? <div className={s.tlBody}>{it.body}</div> : null}
            {it.actions ? (
              <div className={s.row} style={{ marginTop: 10 }}>
                {it.actions}
              </div>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── accordion ───────────────────────────────────────────────── */
export function Accordion({
  title,
  summary,
  children,
  defaultOpen = false,
  id,
}: {
  title: React.ReactNode;
  summary?: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return (
    <div className={s.acc} id={id}>
      <button type="button" className={s.accHead} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>{title}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {summary}
          <span className={`${s.accChevron} ${open ? s.accChevronOpen : ''}`} aria-hidden="true" />
        </span>
      </button>
      {open ? (
        <div className={s.accBody} id={panelId}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

/* ── three-dot menu ──────────────────────────────────────────── */
export type MenuAction = {
  key: string;
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  hint?: string;
};

export function Menu({ actions, label = 'خيارات' }: { actions: MenuAction[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement | null>(null);
  const first = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    first.current?.focus();
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const visible = actions.filter((a) => !a.hint);
  const flagged = actions.filter((a) => a.hint);

  return (
    <div className={s.menuWrap} ref={wrap}>
      <button
        type="button"
        className={s.menuBtn}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={s.dots} aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </button>
      {open ? (
        <div className={s.menuList} role="menu">
          {visible.map((a, i) => (
            <button
              key={a.key}
              ref={i === 0 ? first : undefined}
              type="button"
              role="menuitem"
              disabled={a.disabled}
              className={a.danger ? s.menuItemDanger : s.menuItem}
              onClick={() => {
                setOpen(false);
                a.onSelect();
              }}
            >
              {a.label}
            </button>
          ))}
          {flagged.length > 0 ? (
            <>
              <div className={s.menuSep} />
              {flagged.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  role="menuitem"
                  disabled={a.disabled}
                  className={s.menuItem}
                  title={a.hint}
                  onClick={() => {
                    setOpen(false);
                    a.onSelect();
                  }}
                >
                  <span style={{ opacity: 0.6 }}>{a.label}</span>
                </button>
              ))}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* ── sheet ───────────────────────────────────────────────────── */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  labelledBy?: string;
}) {
  const panel = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  // القفل بيتحرّك زي الفتح. من غير ده النافذة بتختفي في فريم واحد وتبان
  // كأنها معلّقة أو اتقفلت غلط.
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const t = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 150);
    return () => window.clearTimeout(t);
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key === 'Tab' && panel.current) {
        const focusables = panel.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const firstEl = focusables[0];
        const lastEl = focusables[focusables.length - 1];
        if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        } else if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        }
      }
    };
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey, true);
    const t = window.setTimeout(() => {
      const target = panel.current?.querySelector<HTMLElement>('input, textarea, select, button');
      target?.focus();
    }, 40);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      window.clearTimeout(t);
      previous?.focus();
    };
  }, [open, onClose]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={closing ? `${s.overlay} ${s.overlayOut}` : s.overlay}
      aria-hidden={closing || undefined}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className={closing ? `${s.sheetPanel} ${s.sheetPanelOut}` : s.sheetPanel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy ?? titleId}
        ref={panel}
      >
        <div className={s.sheetHead}>
          <div>
            <h2 className={s.sheetTitle} id={labelledBy ?? titleId}>
              {title}
            </h2>
            {description ? <p className={s.sheetDesc}>{description}</p> : null}
          </div>
          <button type="button" className={s.closeBtn} aria-label="إغلاق" onClick={onClose}>
            ×
          </button>
        </div>
        <div className={s.sheetBody}>{children}</div>
        {footer ? <div className={s.sheetFoot}>{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

/* ── confirm sheet with a typed word ─────────────────────────── */
export function ConfirmSheet({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmWord,
  confirmLabel = 'تأكيد',
  busy,
  error,
  confirmDisabled,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  body: React.ReactNode;
  confirmWord: string;
  confirmLabel?: string;
  busy?: boolean;
  error?: string | null;
  /** Another required field inside the sheet is still empty (e.g. a reason). */
  confirmDisabled?: boolean;
  children?: React.ReactNode;
}) {
  const [typed, setTyped] = useState('');
  const inputId = useId();

  const reset = useCallback(() => setTyped(''), []);
  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  const ready = typed.trim() === confirmWord && !confirmDisabled;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description={body}
      footer={
        <>
          <button type="button" className={s.btnGhost} onClick={onClose} disabled={busy}>
            إلغاء
          </button>
          <button
            type="button"
            className={`${s.btnDanger} ${s.btnBusyHost}`}
            onClick={onConfirm}
            disabled={!ready || busy}
            aria-busy={busy || undefined}
          >
            <span className={busy ? s.btnBusyLabel : undefined}>{confirmLabel}</span>
            {busy ? (
              <span className={s.btnBusyOverlay} aria-hidden="true">
                <span className={s.btnSpin} />
              </span>
            ) : null}
          </button>
        </>
      }
    >
      {children}
      <div className={s.field}>
        <label className={s.label} htmlFor={inputId}>
          عشان تأكد، اكتب: <strong style={{ color: 'var(--ink)' }}>{confirmWord}</strong>
        </label>
        <input
          id={inputId}
          className={s.input}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Sheet>
  );
}

/* ── avatar ──────────────────────────────────────────────────── */
export function Avatar({ name }: { name: string }) {
  const letter = (name ?? '').trim().charAt(0) || '؟';
  return (
    <span className={s.avatar} aria-hidden="true">
      {letter}
    </span>
  );
}

/* ── field ───────────────────────────────────────────────────── */
export function Field({ label, children, hint, id }: { label: string; children: React.ReactNode; hint?: string; id?: string }) {
  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={id}>
        {label}
      </label>
      {children}
      {hint ? <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{hint}</span> : null}
    </div>
  );
}

/* ── text field ──────────────────────────────────────────────── */
export function TextField({
  label,
  hint,
  error,
  id,
  className,
  ...rest
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  label?: string;
  hint?: string;
  error?: string;
  id?: string;
}) {
  const auto = useId();
  const fid = id ?? auto;
  const describedBy = error ? `${fid}-err` : hint ? `${fid}-hint` : undefined;
  return (
    <div className={s.field}>
      {label ? (
        <label className={s.label} htmlFor={fid}>
          {label}
        </label>
      ) : null}
      <input
        {...rest}
        id={fid}
        className={[s.input, className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
      />
      {error ? (
        <span id={`${fid}-err`} role="alert" style={{ fontSize: 11.5, color: 'var(--danger-ink)' }}>
          {error}
        </span>
      ) : hint ? (
        <span id={`${fid}-hint`} style={{ fontSize: 11.5, color: 'var(--muted)' }}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

/* ── select ──────────────────────────────────────────────────── */
export function Select({
  label,
  hint,
  error,
  id,
  className,
  children,
  ...rest
}: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'id'> & {
  label?: string;
  hint?: string;
  error?: string;
  id?: string;
}) {
  const auto = useId();
  const fid = id ?? auto;
  const describedBy = error ? `${fid}-err` : hint ? `${fid}-hint` : undefined;
  return (
    <div className={s.field}>
      {label ? (
        <label className={s.label} htmlFor={fid}>
          {label}
        </label>
      ) : null}
      <select
        {...rest}
        id={fid}
        className={[s.select, className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
      >
        {children}
      </select>
      {error ? (
        <span id={`${fid}-err`} role="alert" style={{ fontSize: 11.5, color: 'var(--danger-ink)' }}>
          {error}
        </span>
      ) : hint ? (
        <span id={`${fid}-hint`} style={{ fontSize: 11.5, color: 'var(--muted)' }}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export { s as styles };
