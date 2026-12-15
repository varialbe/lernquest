import { useEffect, useState } from 'react';
import { Icon } from '../../components/icons.tsx';
import { useLiveT } from '../../i18n/features/live.ts';
import { computeRemainingMs, remainingSeconds } from './live.ts';
import type { LiveConnectionState } from './useLiveRoom.ts';

export function ConnectionBadge({
  state,
  onRetry,
}: {
  state: LiveConnectionState;
  onRetry?: () => void;
}) {
  const t = useLiveT();
  const cfg: Record<LiveConnectionState, { label: string; dot: string; tone: string }> = {
    live: { label: t('Live'), dot: 'bg-success', tone: 'border-success/25 bg-success-soft text-success-text' },
    connecting: { label: t('Verbindung wird erneuert …'), dot: 'bg-primary animate-pulse', tone: 'border-line bg-surface-2 text-muted' },
    polling: { label: t('Polling'), dot: 'bg-warning', tone: 'border-warning/30 bg-warning-soft text-warning-text' },
    reconnecting: { label: t('Verbindung wird erneuert …'), dot: 'bg-warning animate-pulse', tone: 'border-warning/30 bg-warning-soft text-warning-text' },
    offline: { label: t('Offline'), dot: 'bg-error', tone: 'border-error/30 bg-error-soft text-error-text' },
    gone: { label: t('Raum beendet'), dot: 'bg-muted', tone: 'border-line bg-surface-2 text-muted' },
  };
  const current = cfg[state];

  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${current.tone}`}
    >
      <span className={`h-2 w-2 rounded-full motion-reduce:animate-none ${current.dot}`} aria-hidden />
      <span>{current.label}</span>
      {onRetry && (state === 'polling' || state === 'offline' || state === 'reconnecting') && (
        <button
          type="button"
          onClick={onRetry}
          aria-label={t('Erneut verbinden')}
          title={t('Erneut verbinden')}
          className="ml-0.5 rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
        >
          <Icon name="refresh" size={12} />
        </button>
      )}
    </span>
  );
}

export function useCountdown(deadline: number | null, clockOffsetMs: number, durationSec: number) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadline === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 120);
    return () => window.clearInterval(id);
  }, [deadline]);

  const remainingMs = computeRemainingMs(deadline, clockOffsetMs, now);
  const seconds = remainingSeconds(deadline, clockOffsetMs, now);
  const progress = durationSec > 0 ? Math.max(0, Math.min(1, remainingMs / (durationSec * 1000))) : 0;
  return { remainingMs, seconds, progress };
}
