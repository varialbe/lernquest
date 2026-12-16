import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';

type ButtonSize = 'sm' | 'md' | 'lg';

export function Button({
  children,
  size = 'md',
  variant = 'primary',
  full = false,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { size?: ButtonSize; variant?: 'primary' | 'secondary' | 'error'; full?: boolean }) {
  const sizes: Record<ButtonSize, string> = {
    sm: 'min-h-9 rounded-[9px] px-3 text-sm',
    md: 'min-h-11 rounded-[10px] px-4 text-[15px]',
    lg: 'min-h-[52px] rounded-[11px] px-6 text-base',
  };
  const variants = {
    primary: 'border-primary bg-primary text-on-primary hover:brightness-105 disabled:bg-locked disabled:text-muted',
    secondary: 'border-line-strong bg-surface-2 text-ink hover:border-primary/40',
    error: 'border-error bg-error text-on-error',
  };
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 border font-semibold transition-[background-color,border-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default ${sizes[size]} ${variants[variant]} ${full ? 'w-full' : ''} ${className}`}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = '', tone = 'default', ...props }: HTMLAttributes<HTMLDivElement> & { tone?: 'default' | 'muted' | 'primary' | 'success' | 'error' }) {
  const tones = {
    default: 'border-line bg-surface shadow-card',
    muted: 'border-line bg-surface-2',
    primary: 'border-primary/25 bg-primary-soft',
    success: 'border-success/25 bg-success-soft',
    error: 'border-error/25 bg-error-soft',
  };
  return <div {...props} className={`rounded-[16px] border p-4 ${tones[tone]} ${className}`}>{children}</div>;
}

export function Pill({ children, tone = 'primary' }: { children: ReactNode; tone?: 'primary' | 'muted' }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${tone === 'primary' ? 'border-primary/25 bg-primary-soft text-primary-text' : 'border-line bg-surface-2 text-muted'}`}>
      {children}
    </span>
  );
}

export function ProgressBar({ value, color = 'var(--c-success)', height = 8 }: { value: number; color?: string; height?: number }) {
  const width = `${Math.max(0, Math.min(1, value)) * 100}%`;
  return (
    <div className="relative w-full overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line/70" style={{ height }} role="progressbar" aria-valuenow={Math.round(Math.max(0, Math.min(1, value)) * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-150 motion-reduce:transition-none" style={{ width, background: color }} />
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex min-h-16 items-center justify-center gap-3 text-sm font-medium text-muted" role="status" aria-live="polite">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-primary motion-reduce:animate-none" aria-hidden />
      {label && <span>{label}</span>}
    </div>
  );
}
