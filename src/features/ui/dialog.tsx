'use client';

// نافذة واحدة للسلوك، وأشكال مختلفة للعرض.
//
// كان فيه أربع نسخ من نفس المنطق: Sheet وModal وDrawer وCommandPalette. كل
// نسخة كانت بتنقص حاجة مختلفة — واحدة من غير قفل تمرير، واحدة من غير حبس
// تركيز، واحدة من غير إرجاع التركيز، وكلهم من غير حركة قفل. النسخ المتعددة
// لمنطق واحد معناها إن الإصلاح بيوصل لواحدة والتلاتة لأ.
//
// الشكل بيتحدد بالكلاسات اللي بتتبعت (overlayClass/panelClass)، والسلوك كله
// هنا: portal، Escape، ضغط الخلفية، قفل تمرير الصفحة، حبس التركيز، إرجاع
// التركيز، وحركة القفل مع احترام prefers-reduced-motion.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** مدة حركة القفل. لازم تطابق مدة الـanimation في CSS. */
export const DIALOG_CLOSE_MS = 150;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function useDialogLifecycle(open: boolean) {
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
    // لو المستخدم طالب حركة أقل، مفيش حركة — فمفيش استنى.
    const t = window.setTimeout(
      () => {
        setMounted(false);
        setClosing(false);
      },
      prefersReducedMotion() ? 0 : DIALOG_CLOSE_MS,
    );
    return () => window.clearTimeout(t);
  }, [open, mounted]);

  return { mounted, closing };
}

export function Dialog({
  open,
  onClose,
  label,
  labelledBy,
  overlayClass,
  overlayStyle,
  panelClass,
  panelStyle,
  autoFocus = true,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label?: string;
  labelledBy?: string;
  overlayClass: string;
  overlayStyle?: React.CSSProperties;
  panelClass: string;
  panelStyle?: React.CSSProperties;
  autoFocus?: boolean;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement | null>(null);
  const { mounted, closing } = useDialogLifecycle(open);

  useEffect(() => {
    if (!open || !mounted) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !panel.current) return;
      const items = panel.current.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      }
    };

    document.addEventListener('keydown', onKey, true);
    const t = autoFocus ? window.setTimeout(() => panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus(), 30) : 0;

    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      window.clearTimeout(t);
      previous?.focus?.();
    };
  }, [open, mounted, onClose, autoFocus]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={overlayClass}
      style={overlayStyle}
      data-closing={closing ? 'true' : undefined}
      aria-hidden={closing || undefined}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={panelClass}
        style={panelStyle}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        ref={panel}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
