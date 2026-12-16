import { motion, useReducedMotion } from 'motion/react';
import { useLocation } from 'wouter';
import { DUEL, MODULE_INFO, type DuelSummary } from '@lernquest/shared';
import { Avatar } from '../../components/Pet.tsx';
import { Button } from '../../components/ui.tsx';
import { useCommunityT } from '../../i18n/features/community.ts';
import { moduleColor } from '../../lib/theme.ts';

const hoursLeft = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 3600_000));

export function DuelRow({
  duel,
  onDecline,
  onRematch,
  rematching,
}: {
  duel: DuelSummary;
  onDecline: (id: string) => void;
  onRematch: (duel: DuelSummary) => void;
  rematching: boolean;
}) {
  const t = useCommunityT();
  const reducedMotion = useReducedMotion();
  const [, navigate] = useLocation();
  const open = duel.status === 'open';
  const myTurn = open && !duel.me.played;
  const score = duel.me.played ? `${duel.me.correct ?? 0} : ${duel.them.played ? (duel.them.correct ?? '?') : '?'}` : null;
  const status =
    duel.status === 'declined'
      ? t('Abgelehnt')
      : duel.status === 'expired'
        ? t('Abgelaufen')
        : duel.winner === 'me'
          ? t('Gewonnen · +{coins} Coins', { coins: DUEL.winCoins })
          : duel.winner === 'them'
            ? t('Verloren')
            : duel.winner === 'draw'
              ? t('Unentschieden')
              : myTurn
                ? duel.them.played
                  ? t('{name} hat vorgelegt · noch {hours} Std', { name: duel.opponent.displayName, hours: hoursLeft(duel.expiresAt) })
                  : t('Du bist dran · noch {hours} Std', { hours: hoursLeft(duel.expiresAt) })
                : t('Wartet auf {name}', { name: duel.opponent.displayName });
  const tone = duel.winner === 'me' ? 'text-success-text' : duel.winner === 'them' ? 'text-error-text' : 'text-muted';

  return (
    <motion.article layout={!reducedMotion} className="flex min-w-0 items-center gap-3 rounded-[16px] border border-line bg-surface px-3 py-3 sm:px-4">
      <Avatar pet={duel.opponent.pet} petStage={duel.opponent.petStage} frame={duel.opponent.frame} size={44} name={duel.opponent.displayName} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate font-semibold">{duel.opponent.displayName}</p>
          <span className="shrink-0 rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-xs" style={{ color: moduleColor(duel.module) }}>
            {MODULE_INFO[duel.module].short}
          </span>
        </div>
        <p className={`mt-0.5 line-clamp-2 text-[13px] leading-4 sm:text-sm sm:leading-5 ${tone}`}>{status}</p>
      </div>
      {score && <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-ink">{score}</span>}
      {myTurn && (
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Button size="sm" onClick={() => navigate(`/duel/${duel.id}`)}>
            {t('Spielen')}
          </Button>
          {!duel.challengedByMe && !duel.them.played && (
            <button type="button" className="rounded px-1 py-0.5 text-xs text-muted hover:text-error-text focus-visible:outline-2 focus-visible:outline-primary" onClick={() => onDecline(duel.id)}>
              {t('Ablehnen')}
            </button>
          )}
        </div>
      )}
      {!open && (
        <Button size="sm" variant="secondary" disabled={rematching} onClick={() => onRematch(duel)}>
          {rematching ? t('Wird gestartet …') : t('Revanche')}
        </Button>
      )}
    </motion.article>
  );
}
