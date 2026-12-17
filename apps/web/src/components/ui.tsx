import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';
import { MathText, plainMath } from './MathText.tsx';

type Variant = 'primary' | 'success' | 'error' | 'secondary' | 'gold' | 'ghost' | 'danger-outline';
type ButtonSize = 'sm' | 'md' | 'lg';

const buttonVariants: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary border-primary-dark/30 hover:brightness-105',
  success: 'bg-success text-on-success border-success-dark/30 hover:brightness-105',
  error: 'bg-error text-on-error border-error-dark/30 hover:brightness-105',
  gold: 'bg-gold text-on-gold border-gold-dark/25 hover:brightness-105',
  secondary: 'bg-[var(--c-control)] text-ink border-line-strong hover:bg-surface-2 [--btn-shadow:0_1px_2px_rgba(0,0,0,0.05)]',
  ghost: 'bg-transparent text-primary-text border-transparent hover:bg-primary-soft [--btn-shadow:none]',
  'danger-outline': 'bg-[var(--c-control)] text-error-text border-error/40 hover:bg-error-soft [--btn-shadow:none]',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'min-h-9! h-9 px-3 text-sm rounded-[10px]!',
  md: 'min-h-[46px] px-4 text-[15px]',
  lg: 'min-h-[52px] px-6 text-base',
};

export function Button({
  variant = 'primary',
  size = 'md',
  full,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: ButtonSize; full?: boolean }) {
  const disabled = rest.disabled ? 'bg-locked! text-muted! border-transparent! [--btn-shadow:none]' : '';
  return (
    <button {...rest} className={`btn3d ${buttonSizes[size]} ${buttonVariants[variant]} ${disabled} ${full ? 'w-full' : ''} ${className}`}>
      {children}
    </button>
  );
}

type CardTone = 'default' | 'muted' | 'elevated' | 'primary' | 'success' | 'error' | 'warning';
const cardTones: Record<CardTone, string> = {
  default: 'border-line bg-surface shadow-card',
  muted: 'border-line bg-surface-2',
  elevated: 'border-line-strong bg-elevated shadow-elevated',
  primary: 'border-primary/25 bg-primary-soft',
  success: 'border-success/25 bg-success-soft',
  error: 'border-error/25 bg-error-soft',
  warning: 'border-warning/25 bg-warning-soft',
};

export function Card({
  children,
  className = '',
  onClick,
  tone = 'default',
  interactive,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  tone?: CardTone;
  interactive?: boolean;
}) {
  const clickable = interactive || Boolean(onClick);
  return (
    <div
      onClick={onClick}
      className={`rounded-[16px] border p-4 ${cardTones[tone]} ${
        clickable ? 'cursor-pointer transition-[border-color,background-color,transform] duration-150 hover:border-line-strong active:scale-[0.995]' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function ProgressBar({ value, color = 'var(--c-success)', height = 12, className = '' }: { value: number; color?: string; height?: number; className?: string }) {
  const reduced = useReducedMotion();
  const pct = `${Math.max(0, Math.min(1, value)) * 100}%`;
  return (
    <div
      className={`relative w-full overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line/70 ${className}`}
      style={{ height }}
      role="progressbar"
      aria-valuenow={Math.round(Math.max(0, Math.min(1, value)) * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.div
        className="absolute inset-y-0 left-0 rounded-full"
        style={{ background: color }}
        initial={false}
        animate={{ width: pct }}
        transition={reduced ? { duration: 0 } : { duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  );
}

const spinnerSizes = {
  sm: 'h-5 w-5 border-2',
  md: 'h-8 w-8 border-2',
  lg: 'h-10 w-10 border-[3px]',
};

export function Spinner({ label, size = 'md' }: { label?: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted" role="status">
      <div className={`animate-spin rounded-full border-line border-t-primary ${spinnerSizes[size]}`} />
      {label && <span className="text-sm font-medium">{label}</span>}
    </div>
  );
}

type PillTone = 'neutral' | 'primary' | 'success' | 'error' | 'warning' | 'gold' | 'ds' | 'eip' | 'era';
const pillTones: Record<PillTone, string> = {
  neutral: 'bg-surface-2 text-muted border border-line',
  primary: 'bg-primary-soft text-primary-text border border-primary/20',
  success: 'bg-success-soft text-success-text border border-success/20',
  error: 'bg-error-soft text-error-text border border-error/20',
  warning: 'bg-warning-soft text-warning-text border border-warning/20',
  gold: 'bg-gold/15 text-gold-dark border border-gold/25',
  ds: 'bg-ds-soft text-ds-text border border-ds/20',
  eip: 'bg-eip-soft text-eip-text border border-eip/20',
  era: 'bg-era-soft text-era-text border border-era/20',
};

export function Pill({ children, className = '', tone }: { children: ReactNode; className?: string; tone?: PillTone }) {
  const toneCls = tone ? pillTones[tone] : className ? '' : pillTones.neutral;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${toneCls} ${className}`}>
      {children}
    </span>
  );
}

/**
 * Nach unten wegwischen (Bottom-Sheet): Touch zieht das Sheet nur, solange der Inhalt ganz oben ist –
 * sonst wird normal gescrollt. Mit der Maus über den Griff. Weit genug oder schnell genug → schließen.
 */
function useSwipeToClose(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const y = useMotionValue(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let startY = 0;
    let startT = 0;
    let dragging = false;
    let tracking = false;
    const finish = (dy: number, dt: number) => {
      const fast = dy > 60 && dy / Math.max(dt, 1) > 0.6;
      if (dy > 120 || fast) {
        onClose();
      } else void animate(y, 0, { type: 'spring', stiffness: 500, damping: 40 });
    };
    const onStart = (e: TouchEvent) => {
      startY = e.touches[0]!.clientY;
      startT = Date.now();
      dragging = false;
      tracking = el.scrollTop <= 0;
    };
    const onMove = (e: TouchEvent) => {
      if (!tracking) return;
      const dy = e.touches[0]!.clientY - startY;
      if (!dragging) {
        if (dy < -4 || el.scrollTop > 0) {
          tracking = false;
          return;
        }
        if (dy < 6) return;
        dragging = true;
      }
      e.preventDefault();
      y.set(Math.max(0, dy));
    };
    const onEnd = (e: TouchEvent) => {
      if (!dragging) return;
      dragging = false;
      finish((e.changedTouches[0]?.clientY ?? startY) - startY, Date.now() - startT);
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, [onClose, y]);
  const onHandlePointerDown = (e: { pointerType: string; clientY: number }) => {
    if (e.pointerType === 'touch') return;
    const startY = e.clientY;
    const startT = Date.now();
    const move = (ev: PointerEvent) => y.set(Math.max(0, ev.clientY - startY));
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const dy = ev.clientY - startY;
      if (dy > 120 || (dy > 60 && dy / Math.max(Date.now() - startT, 1) > 0.6)) onClose();
      else void animate(y, 0, { type: 'spring', stiffness: 500, damping: 40 });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return { ref, y, onHandlePointerDown };
}

type ModalSize = 'sm' | 'md' | 'lg' | 'xl';
const modalSizes: Record<ModalSize, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-2xl',
};

/** Bottom-Sheet (mobil) bzw. zentriertes Modal (Desktop). */
export function Modal({
  open,
  onClose,
  children,
  title,
  titleText,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: ReactNode;
  titleText?: string;
  size?: ModalSize;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <Sheet onClose={onClose} title={title} titleText={titleText} size={size}>
          {children}
        </Sheet>
      )}
    </AnimatePresence>
  );
}

function Sheet({ onClose, children, title, titleText, size }: { onClose: () => void; children: ReactNode; title?: ReactNode; titleText?: string; size: ModalSize }) {
  const swipe = useSwipeToClose(onClose);
  const reduced = useReducedMotion();
  const backdrop = useTransform(swipe.y, [0, 400], [1, 0.2]);
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.16 }}
      onClick={onClose}
    >
      <motion.div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" style={{ opacity: backdrop }} aria-hidden />
      <motion.div
        ref={swipe.ref}
        style={{ y: swipe.y }}
        role="dialog"
        aria-modal
        aria-label={titleText ?? (typeof title === 'string' ? plainMath(title) : undefined)}
        className={`relative max-h-[90dvh] w-full overscroll-contain overflow-y-auto rounded-t-[18px] border border-line bg-surface p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-elevated sm:max-h-[86dvh] sm:rounded-[18px] sm:pb-5 ${modalSizes[size]}`}
        initial={reduced ? { opacity: 0 } : { y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        variants={{ out: () => (reduced ? { opacity: 0, transition: { duration: 0.1 } } : { y: Math.max(swipe.y.get() + 120, 60), opacity: 0, transition: { duration: 0.18 } }) }}
        exit="out"
        transition={reduced ? { duration: 0 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="-mx-5 -mt-5 mb-2 flex cursor-grab touch-none justify-center pb-2 pt-3 active:cursor-grabbing sm:hidden" onPointerDown={swipe.onHandlePointerDown} aria-hidden>
          <div className="h-1 w-10 rounded-full bg-line-strong" />
        </div>
        {title && <h2 className="mb-3 font-display text-lg font-bold tracking-tight text-ink">{typeof title === 'string' ? <MathText text={title} /> : title}</h2>}
        {children}
      </motion.div>
    </motion.div>
  );
}

export function Toast({ message, kind = 'info' }: { message: string | null; kind?: 'info' | 'error' | 'success' }) {
  const reduced = useReducedMotion();
  const cls =
    kind === 'error'
      ? 'border-error/40 bg-error text-on-error'
      : kind === 'success'
        ? 'border-success/40 bg-success text-on-success'
        : 'border-line-strong bg-elevated text-ink';
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          role="status"
          className={`fixed left-1/2 top-4 z-[60] max-w-[90vw] -translate-x-1/2 rounded-[12px] border px-4 py-2.5 text-sm font-medium shadow-elevated ${cls}`}
          initial={reduced ? { opacity: 0 } : { y: -24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { y: -24, opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {message}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SectionTitle({ children, action, className = '' }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={`mb-2.5 mt-6 flex items-center justify-between gap-2 px-0.5 ${className}`}>
      <h2 className="font-display text-lg font-bold tracking-tight text-ink">{children}</h2>
      {action}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className = '',
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; color?: string; ariaLabel?: string }[];
  className?: string;
  ariaLabel?: string;
}) {
  const id = useId();
  const reduced = useReducedMotion();
  return (
    <div aria-label={ariaLabel} className={`no-scrollbar inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[12px] border border-line bg-surface-2 p-1 ${className}`} role="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={o.ariaLabel}
            title={o.ariaLabel}
            onClick={() => onChange(o.value)}
            className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
              active ? 'font-semibold text-ink' : 'font-medium text-muted hover:text-ink'
            }`}
          >
            {active && (
              <motion.span
                layoutId={id}
                aria-hidden
                className="absolute inset-0 rounded-[9px] border border-line bg-elevated shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                transition={reduced ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {o.color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: o.color }} aria-hidden />}
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Neue Designsystem-Bausteine ---------- */

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center justify-center rounded-[16px] border border-dashed border-line bg-surface/60 px-6 py-10 text-center ${className}`}>
      {icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[12px] border border-line bg-surface-2 text-muted">
          {icon}
        </div>
      )}
      <p className="font-display text-base font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Kbd({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={`inline-flex min-w-5 items-center justify-center rounded-[6px] border border-line-strong bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none text-muted ${className}`}
    >
      {children}
    </kbd>
  );
}

const iconBtnVariants = {
  ghost: 'bg-transparent text-muted border-transparent hover:bg-surface-2 hover:text-ink',
  secondary: 'bg-surface text-ink border-line hover:bg-surface-2 hover:border-line-strong',
  primary: 'bg-primary text-on-primary border-primary-dark/30 hover:brightness-105',
};

const iconBtnSizes = {
  sm: 'h-8 w-8 rounded-[8px]',
  md: 'h-10 w-10 rounded-[10px]',
  lg: 'h-11 w-11 rounded-[12px]',
};

export function IconButton({
  label,
  variant = 'ghost',
  size = 'md',
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; variant?: 'ghost' | 'secondary' | 'primary'; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      {...rest}
      className={`inline-flex shrink-0 items-center justify-center border transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${iconBtnSizes[size]} ${iconBtnVariants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
  accent,
  className = '',
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  accent?: string;
  className?: string;
}) {
  return (
    <div className={`rounded-[14px] border border-line bg-surface p-3.5 ${className}`}>
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted">
        <span className="inline-flex items-center gap-1.5">
          {accent && <span className="h-2 w-2 rounded-full" style={{ background: accent }} aria-hidden />}
          {label}
        </span>
        {icon && <span className="text-muted">{icon}</span>}
      </div>
      <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums tracking-tight text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function Skeleton({
  className = '',
  width,
  height,
  circle,
}: {
  className?: string;
  width?: string | number;
  height?: string | number;
  circle?: boolean;
}) {
  return (
    <div
      aria-hidden
      className={`animate-pulse bg-surface-2 motion-reduce:animate-none ${circle ? 'rounded-full' : 'rounded-[10px]'} ${className}`}
      style={{ width, height }}
    />
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  className = '',
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: ReactNode; badge?: ReactNode; icon?: ReactNode; disabled?: boolean }[];
  className?: string;
}) {
  const id = useId();
  const reduced = useReducedMotion();
  return (
    <div className={`no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-line ${className}`} role="tablist">
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={it.disabled}
            onClick={() => !it.disabled && onChange(it.value)}
            className={`relative inline-flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              active ? 'font-semibold text-ink' : 'font-medium text-muted hover:text-ink'
            }`}
          >
            {it.icon}
            <span>{it.label}</span>
            {it.badge !== undefined && it.badge !== null && (
              <span className="rounded-full bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted">{it.badge}</span>
            )}
            {active && (
              <motion.span
                layoutId={id}
                aria-hidden
                className="absolute inset-x-1 -bottom-px h-0.5 rounded-full bg-primary"
                transition={reduced ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
