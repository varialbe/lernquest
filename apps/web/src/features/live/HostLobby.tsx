import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import type { LiveSnapshot } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Button, Card, Kbd } from '../../components/ui.tsx';
import { useLiveT } from '../../i18n/features/live.ts';
import { ConnectionBadge } from './ConnectionBadge.tsx';
import { buildJoinUrl, formatCodeSpaced, formatJoinDisplay } from './live.ts';
import type { LiveConnectionState } from './useLiveRoom.ts';

export function HostLobby({
  snapshot,
  connection,
  busy,
  onStart,
  onRetryConnection,
  onToggleFullscreen,
  isFullscreen,
  onRequestLeave,
}: {
  snapshot: LiveSnapshot;
  connection: LiveConnectionState;
  busy: boolean;
  onStart: () => void;
  onRetryConnection: () => void;
  onToggleFullscreen: () => void;
  isFullscreen: boolean;
  onRequestLeave: () => void;
}) {
  const t = useLiveT();
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const baseUrl = import.meta.env.BASE_URL ?? '/';
  const joinUrl = useMemo(() => buildJoinUrl(origin, baseUrl, snapshot.code), [origin, baseUrl, snapshot.code]);
  const displayAddress = useMemo(() => formatJoinDisplay(origin, baseUrl, snapshot.code), [origin, baseUrl, snapshot.code]);

  useEffect(() => {
    let alive = true;
    QRCode.toString(joinUrl, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' })
      .then((svg) => {
        if (alive) setQrSvg(svg);
      })
      .catch(() => {
        if (alive) setQrSvg('');
      });
    return () => {
      alive = false;
    };
  }, [joinUrl]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Zwischenablage nicht verfügbar */
    }
  };

  const countLabel =
    snapshot.playerCount === 1
      ? t('1 teilnehmende Person')
      : t('{count} Teilnehmende', { count: snapshot.playerCount });

  return (
    <div className="flex min-h-[calc(100dvh-5.5rem)] flex-col justify-between gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-primary/25 bg-primary-soft text-primary">
            <Icon name="live" size={18} />
          </span>
          <span className="font-display text-lg font-bold text-ink">{t('Live-Challenge')}</span>
          <ConnectionBadge state={connection} onRetry={onRetryConnection} />
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onToggleFullscreen}>
            <Icon name="expand" size={16} />
            <span className="hidden sm:inline">{isFullscreen ? t('Vollbild beenden') : t('Vollbild')}</span>
          </Button>
          <Button variant="danger-outline" size="sm" onClick={onRequestLeave}>
            <Icon name="x" size={16} />
            <span>{t('Beenden')}</span>
          </Button>
        </div>
      </div>

      <div className="grid flex-1 grid-cols-1 items-center gap-6 lg:grid-cols-12">
        <div className="flex justify-center lg:col-span-5">
          <div
            role="img"
            aria-label={t('QR-Code zum Mitmachen')}
            className="flex aspect-square w-full max-w-[300px] items-center justify-center rounded-[18px] border border-line bg-white p-4 shadow-card sm:max-w-[340px] lg:max-w-[380px] [&_svg]:h-full [&_svg]:w-full"
            dangerouslySetInnerHTML={qrSvg ? { __html: qrSvg } : undefined}
          />
        </div>

        <div className="flex flex-col gap-5 lg:col-span-7">
          <Card className="space-y-4 p-5 sm:p-6">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t('Mitmachen unter')}
              </span>
              <div className="mt-1 flex flex-wrap items-center gap-2.5">
                <p className="font-mono text-xl font-semibold tracking-tight text-ink break-all sm:text-2xl xl:text-3xl">
                  {displayAddress}
                </p>
                <button
                  type="button"
                  onClick={copyLink}
                  className="inline-flex items-center gap-1.5 rounded-[9px] border border-line bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
                >
                  <Icon name={copied ? 'check' : 'copy'} size={14} />
                  <span>{copied ? t('Link kopiert') : t('Link kopieren')}</span>
                </button>
              </div>
            </div>

            <div className="border-t border-line pt-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t('Raumcode')}
              </span>
              <div
                data-testid="live-room-code"
                className="mt-1 font-mono text-5xl font-bold tracking-[0.12em] text-primary-text tabular-nums sm:text-6xl xl:text-7xl"
              >
                {formatCodeSpaced(snapshot.code)}
              </div>
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-line bg-surface px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-primary/25 bg-primary-soft text-primary">
                <Icon name="users" size={22} />
              </span>
              <div>
                <div data-testid="live-player-count" className="font-display text-2xl font-bold text-ink tabular-nums">
                  {countLabel}
                </div>
                <p className="text-sm text-muted">
                  {snapshot.playerCount === 0
                    ? t('Warte auf Teilnehmende …')
                    : t('Frage {round} von {total}', { round: 1, total: snapshot.rounds })}
                </p>
              </div>
            </div>

            <Button size="lg" disabled={busy} onClick={onStart} className="min-w-[190px]">
              <Icon name="play" size={18} />
              {busy ? t('Startet …') : t('Runde starten')}
            </Button>
          </div>

          <p className="text-sm text-muted">
            {t('Keine Anmeldung · Antworten werden nach der Runde gelöscht')}
          </p>
        </div>
      </div>

      <div className="hidden items-center justify-end gap-2 text-xs text-muted lg:flex">
        <Kbd>{t('Leertaste')}</Kbd>
        <Kbd>→</Kbd>
        <span>{t('Leertaste oder → für nächsten Schritt')}</span>
      </div>
    </div>
  );
}
