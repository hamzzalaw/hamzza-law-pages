'use client';

// The browser draws a date input itself, in the browser's own language: an
// English browser shows "mm/dd/yyyy" and an English calendar in the middle of
// an Arabic screen. The field here shows an Arabic date over the native control,
// which stays on top, invisible, so tapping still opens the browser's picker.
import { d, dLong } from '@/lib/format';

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
  placeholder = 'اختار التاريخ',
  required,
  label,
  long = true,
}: Props) {
  return (
    <div className={`relative ${className}`}>
      <div className="input flex items-center justify-between gap-2">
        <span className={value ? '' : 'muted'}>{value ? d(`${value}T12:00:00`) : placeholder}</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[var(--text-subtle)]" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" />
        </svg>
      </div>
      <input
        type="date"
        value={value}
        required={required}
        aria-label={label ?? placeholder}
        onChange={(e) => onChange(e.target.value)}
        // الحقل الشفاف فوق الكتابة بس: دوسة على أيقونة التقويم أو على النص
        // مكانتش بتفتح حاجة في كروم، فالمستخدم كان بيدوس ومفيش حاجة بتحصل.
        onClick={(e) => {
          const el = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
          try {
            el.showPicker?.();
          } catch {}
        }}
        onInvalid={(e) => e.currentTarget.setCustomValidity('اختار التاريخ')}
        onInput={(e) => e.currentTarget.setCustomValidity('')}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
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
const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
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
