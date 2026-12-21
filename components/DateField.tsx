'use client';

// حقل التاريخ: مكتب محاماة كل شغله تواريخ، فالحقل ده بيتكتب فيه زي ما الناس
// بتكتب في مصر (٢١/١٢/٢٠٢٦) ويفهمها صح، وفيه زرار بيفتح تقويم حقيقي.
//
// اللي كان قبل كده: <input type="date"> شفاف مغطّي الحقل. المتصفح بيفسّر المكتوب
// بلغته هو (mm/dd/yyyy)، فأي حد بيكتب 21/12/2026 كان بيتفسّر غلط أو يترفض،
// والدوسة على أيقونة التقويم مكانتش بتفتح حاجة أصلًا (مفيش showPicker).
//
// القيمة اللي بتخرج من الحقل هنا دايمًا `yyyy-mm-dd`، وبتتحسب من الأجزاء
// نفسها — مش من `new Date(...)` بالساعة المحلية، عشان مفيش يوم يتزحزح.
import { useEffect, useRef, useState } from 'react';
import { dLong } from '@/lib/format';
import { AR_DIGITS, displayDate as display, parseDate } from '@/lib/date-input';

type Props = {
  value: string; // yyyy-mm-dd, or '' when empty
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
  label?: string;
  /** السطر الطويل «١ ديسمبر ٢٠٢٦» تحت الحقل — بيشيل غموض صيغة المتصفح. */
  long?: boolean;
};

// تقويم عربي بيتفتح من زرار الحقل. المتصفح بيرسم منتقي التاريخ بلغته هو،
// فطالع في وسط شاشة عربية بأسماء أيام إنجليزية وأزرار Clear / Today.
// ده بديل مبني بالتوكنز نفسها، من غير مكتبة جديدة.
const MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];
// الأسبوع يبدأ بالأحد زي ما الناس بتقراه هنا.
const WEEKDAYS = ['ح', 'إ', 'ث', 'ر', 'خ', 'ج', 'س'];

const pad = (n: number) => String(n).padStart(2, '0');

/** أول يوم في الشهر (٠ = الأحد) وعدد أيامه — بالحساب مش بالتقويم المحلي. */
function monthGrid(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return { first, days };
}

export function DateField({
  value,
  onChange,
  className = '',
  placeholder = 'يوم/شهر/سنة — مثال 21/12/2026',
  required,
  label,
  long = true,
}: Props) {
  const box = useRef<HTMLDivElement | null>(null);
  const [text, setText] = useState(() => display(value));
  const [bad, setBad] = useState(false);
  const [open, setOpen] = useState(false);
  const today = new Date();
  const [view, setView] = useState(() => {
    const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? { y: Number(m[1]), m: Number(m[2]) - 1 } : { y: today.getFullYear(), m: today.getMonth() };
  });

  useEffect(() => {
    setText((cur) => (parseDate(cur) === value ? cur : display(value)));
    setBad(false);
    const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) setView({ y: Number(m[1]), m: Number(m[2]) - 1 });
  }, [value]);

  // قفل التقويم بالدوسة برّه أو بـEscape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const commit = () => {
    const parsed = parseDate(text);
    if (parsed === null) {
      setBad(true);
      return;
    }
    setBad(false);
    if (parsed !== value) onChange(parsed);
  };

  const pick = (iso: string) => {
    setBad(false);
    setText(display(iso));
    onChange(iso);
    setOpen(false);
  };

  const { first, days } = monthGrid(view.y, view.m);
  const cells: Array<number | null> = [
    ...Array.from({ length: first }, () => null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  const todayIso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const shift = (delta: number) => {
    const next = new Date(Date.UTC(view.y, view.m + delta, 1));
    setView({ y: next.getUTCFullYear(), m: next.getUTCMonth() });
  };

  return (
    <div className={className}>
      <div className="relative" ref={box}>
        <input
          type="text"
          inputMode="numeric"
          dir="ltr"
          value={text}
          required={required}
          aria-label={label ?? placeholder}
          aria-invalid={bad || undefined}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            setBad(false);
            const parsed = parseDate(e.target.value);
            if (parsed) onChange(parsed);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
          onInvalid={(e) => e.currentTarget.setCustomValidity('اختار التاريخ — مثال 21/12/2026')}
          onInput={(e) => e.currentTarget.setCustomValidity('')}
          className={`input pe-10 ${bad ? 'border-danger' : ''}`}
        />
        <button
          type="button"
          aria-label="افتح التقويم"
          title="افتح التقويم"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="absolute end-1 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--text-subtle)] hover:text-[var(--text)]"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7">
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" />
          </svg>
        </button>

        {open ? (
          <div
            role="dialog"
            aria-label="تقويم"
            className="absolute z-30 mt-1 w-[268px] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-lg"
          >
            <div className="mb-1 flex items-center justify-between gap-1">
              <button type="button" aria-label="الشهر اللي فات" onClick={() => shift(-1)} className="rounded-md px-2 py-1 text-sm text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                ›
              </button>
              <span className="text-sm font-semibold text-[var(--text)]">
                {MONTHS[view.m]} {view.y}
              </span>
              <button type="button" aria-label="الشهر الجاي" onClick={() => shift(1)} className="rounded-md px-2 py-1 text-sm text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                ‹
              </button>
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {WEEKDAYS.map((w) => (
                <span key={w} className="py-1 text-[11px] text-[var(--text-subtle)]">
                  {w}
                </span>
              ))}
              {cells.map((day, i) => {
                if (!day) return <span key={`x${i}`} />;
                const iso = `${view.y}-${pad(view.m + 1)}-${pad(day)}`;
                const selected = iso === value;
                const isToday = iso === todayIso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => pick(iso)}
                    aria-current={selected ? 'date' : undefined}
                    className={`rounded-md py-1 text-[13px] ${
                      selected
                        ? 'bg-[var(--brand-navy)] font-semibold text-white'
                        : isToday
                          ? 'font-semibold text-gold hover:bg-[var(--surface-hover)]'
                          : 'text-[var(--text)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-[var(--border)] pt-2">
              <button type="button" onClick={() => { onChange(''); setText(''); setOpen(false); }} className="btn-ghost text-xs">
                مسح
              </button>
              <button type="button" onClick={() => pick(todayIso)} className="btn-ghost text-xs">
                النهاردة
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {bad ? (
        <span className="mt-1 block text-[11px] font-semibold text-danger">
          التاريخ مش مفهوم — اكتبه زي 21/12/2026 أو اختاره من التقويم.
        </span>
      ) : null}
      {long && value ? (
        <span className="mt-1 block text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {dLong(`${value.slice(0, 10)}T12:00:00`)}
        </span>
      ) : null}
    </div>
  );
}

// Same reason as the date field: the browser draws the time input itself, with
// AM/PM in the browser's language. The visible layer is Arabic 12-hour time.
function ar(value: string): string {
  return value.replace(/[0-9]/g, (c) => AR_DIGITS[Number(c)]);
}

// The same digits as the date field beside it: Arabic-Indic, so a row reads
// «٠٥‏/٠١‏/٢٠٢٧» and «١٠:٣٠ ص», not one of each.
function timeLabel(value: string): string {
  const [h, m] = value.split(':').map((x) => Number(x));
  if (Number.isNaN(h)) return '';
  const suffix = h < 12 ? 'ص' : 'م';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return ar(`${String(hour).padStart(2, '0')}:${String(m || 0).padStart(2, '0')} ${suffix}`);
}

export function TimeField({ value, onChange, className = '', placeholder = 'اختار الوقت', label }: Props) {
  return (
    <div className={`relative ${className}`}>
      <div className="input flex items-center justify-between gap-2">
        <span className={value ? '' : 'muted'}>{value ? timeLabel(value) : placeholder}</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[var(--text-subtle)]" fill="none" stroke="currentColor" strokeWidth="1.7">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" strokeLinecap="round" />
        </svg>
      </div>
      <input
        type="time"
        value={value}
        aria-label={label ?? placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}
