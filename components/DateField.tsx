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
import { d, dLong } from '@/lib/format';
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

export function DateField({
  value,
  onChange,
  className = '',
  placeholder = 'يوم/شهر/سنة — مثال 21/12/2026',
  required,
  label,
  long = true,
}: Props) {
  const picker = useRef<HTMLInputElement | null>(null);
  const [text, setText] = useState(() => display(value));
  const [bad, setBad] = useState(false);

  // لو القيمة اتغيّرت من برّه (مسودة مسترجعة، أو الحفظ رجّع تاريخ)، الحقل يتبعها.
  useEffect(() => {
    setText((cur) => (parseDate(cur) === value ? cur : display(value)));
    setBad(false);
  }, [value]);

  const commit = () => {
    const parsed = parseDate(text);
    if (parsed === null) {
      setBad(true);
      return;
    }
    setBad(false);
    if (parsed !== value) onChange(parsed);
  };

  return (
    <div className={className}>
      <div className="relative">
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
            // الكتابة الكاملة بتتحوّل على طول، من غير ما تستنى الخروج من الحقل.
            const parsed = parseDate(e.target.value);
            if (parsed) onChange(parsed);
          }}
          onBlur={commit}
          onInvalid={(e) => e.currentTarget.setCustomValidity('اختار التاريخ — مثال 21/12/2026')}
          onInput={(e) => e.currentTarget.setCustomValidity('')}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
          className={`input pe-10 ${bad ? 'border-danger' : ''}`}
        />
        <button
          type="button"
          aria-label="افتح التقويم"
          title="افتح التقويم"
          onClick={() => {
            const el = picker.current as (HTMLInputElement & { showPicker?: () => void }) | null;
            try {
              el?.showPicker?.();
            } catch {
              el?.focus();
            }
          }}
          className="absolute end-1 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--text-subtle)] hover:text-[var(--text)]"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7">
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" />
          </svg>
        </button>
        {/* تقويم المتصفح نفسه — مخفي بصريًا بس موجود، وبيتفتح من الزرار فوق. */}
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={value}
          onChange={(e) => {
            setBad(false);
            setText(display(e.target.value));
            onChange(e.target.value);
          }}
          className="pointer-events-none absolute bottom-0 end-0 h-0 w-0 opacity-0"
        />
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
