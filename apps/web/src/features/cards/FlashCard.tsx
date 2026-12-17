import { KNOWLEDGE_KIND_LABEL, type CardSession } from '@lernquest/shared';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from 'motion/react';
import { useState } from 'react';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Pill } from '../../components/ui.tsx';
import { useCardsT } from '../../i18n/features/cards.ts';
import { useLocale } from '../../i18n/index.tsx';
import { entryHref } from '../../lib/knowledge.ts';
import { translateGameText } from '../../i18n/catalog.ts';

type Card = CardSession['cards'][number];

export function FlashCard({
  card,
  color,
  flipped,
  onFlip,
  onAnswer,
  position,
  total,
  returnTo,
}: {
  card: Card;
  color: string;
  flipped: boolean;
  onFlip: () => void;
  onAnswer: (known: boolean) => void;
  position: number;
  total: number;
  returnTo: string;
}) {
  const t = useCardsT();
  const { locale } = useLocale();
  const [exampleOpen, setExampleOpen] = useState(false);
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const cardAngle = useTransform(x, [-200, 200], [-7, 7]);
  const knownOpacity = useTransform(x, [25, 115], [0, 1]);
  const againOpacity = useTransform(x, [-115, -25], [1, 0]);
  const entry = card.entry;
  const faceClass = 'absolute inset-0 flex h-full w-full flex-col overflow-hidden rounded-[18px] border border-line bg-surface p-5 sm:p-6';

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (!flipped) return;
    if (info.offset.x > 100 || info.velocity.x > 550) onAnswer(true);
    else if (info.offset.x < -100 || info.velocity.x < -550) onAnswer(false);
  };

  const faceContent = (isBack: boolean) => (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <Pill>{translateGameText(KNOWLEDGE_KIND_LABEL[entry.kind], locale)}</Pill>
        <Pill>{card.box === null ? t('Neu') : card.box >= 6 ? t('Gemeistert') : t('Box {number}', { number: card.box })}</Pill>
        <span className="ml-auto truncate font-mono text-xs font-medium text-muted">{t('Kapitel {number}', { number: card.unitNumber })}</span>
      </div>
      {isBack ? (
        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <h2 className="font-display text-xl font-semibold leading-tight text-ink sm:text-2xl"><MathText text={entry.term} /></h2>
            <div className="mt-2 rounded-[12px] border border-primary/20 bg-primary-soft px-4 py-3 text-[16px] font-semibold leading-relaxed text-ink sm:text-lg">
              <Markdown inline text={entry.short} />
            </div>
            {entry.explanation && (
              <details className="group mt-3 rounded-[10px] border border-line bg-surface-2/50 px-3 py-2.5">
                <summary className="cursor-pointer text-sm font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary">{t('Erklärung')}</summary>
                <div className="pt-2 text-sm leading-relaxed text-muted"><Markdown text={entry.explanation} /></div>
              </details>
            )}
            {entry.example && (
              <details className="group mt-2 rounded-[10px] border border-line bg-surface-2/50 px-3 py-2.5" onToggle={(event) => setExampleOpen(event.currentTarget.open)}>
                <summary className="cursor-pointer text-sm font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary">{t(exampleOpen ? 'Beispiel ausblenden' : 'Beispiel anzeigen')}</summary>
                <div className="pt-2 text-sm leading-relaxed text-muted"><Markdown text={entry.example} /></div>
              </details>
            )}
          </div>
          <div className="mt-3 shrink-0 border-t border-line pt-3">
            <Link
              href={entryHref(entry.id, { view: 'graph', module: card.unitId.split('-')[0], returnTo })}
              className="inline-flex min-h-9 items-center gap-2 rounded-[9px] text-sm font-semibold text-primary-text outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Icon name="graph" size={17} /> {t('Voraussetzungen ansehen')} <Icon name="arrowRight" size={15} />
            </Link>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={onFlip}
          aria-label={t('Karte umdrehen')}
          className="-mx-2 flex min-h-0 flex-1 flex-col items-center justify-center rounded-[12px] px-3 text-center outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="mb-4 font-mono text-xs text-muted">{t('Karte {current} von {total}', { current: position, total })}</span>
          <span className="max-w-full break-words font-display text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl"><MathText text={entry.term} /></span>
          <span className="mt-5 text-sm text-muted">{t('Tippe die Karte an oder drücke die Leertaste.')}</span>
        </button>
      )}
    </>
  );

  return (
    <motion.div
      drag={flipped ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.65}
      onDragEnd={onDragEnd}
      style={{ x, rotate: cardAngle }}
      initial={{ y: 12, opacity: 0, scale: 0.985 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.985, transition: { duration: 0.15 } }}
      transition={{ duration: reduced ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
      role="group"
      aria-label={t('Karte {current} von {total}', { current: position, total })}
      tabIndex={0}
      aria-keyshortcuts="Space ArrowLeft ArrowRight"
      className="relative mx-auto h-[min(60vh,32rem)] min-h-[21rem] w-full max-w-[760px] touch-pan-y outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <motion.div
        initial={false}
        animate={{ rotateY: reduced ? 0 : flipped ? 180 : 0 }}
        transition={{ duration: reduced ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformStyle: 'preserve-3d' }}
        className="relative h-full w-full"
      >
        {reduced ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={flipped ? 'back' : 'front'}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              aria-hidden={false}
              inert={false}
              className={faceClass}
              style={{ borderColor: color }}
            >
              {faceContent(flipped)}
            </motion.div>
          </AnimatePresence>
        ) : (
          <>
            <div aria-hidden={flipped} inert={flipped} className={faceClass} style={{ borderColor: color, backfaceVisibility: 'hidden' }}>
              {faceContent(false)}
            </div>
            <div aria-hidden={!flipped} inert={!flipped} className={faceClass} style={{ borderColor: color, backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
              {faceContent(true)}
            </div>
          </>
        )}
      </motion.div>

      {flipped && (
        <>
          <motion.span style={{ opacity: knownOpacity }} className="pointer-events-none absolute right-4 top-4 z-10 rounded-lg border border-success/50 bg-bg/90 px-2.5 py-1 font-mono text-xs font-semibold text-success-text">{t('Gewusst')}</motion.span>
          <motion.span style={{ opacity: againOpacity }} className="pointer-events-none absolute left-4 top-4 z-10 rounded-lg border border-error/50 bg-bg/90 px-2.5 py-1 font-mono text-xs font-semibold text-error-text">{t('Nochmal')}</motion.span>
        </>
      )}
    </motion.div>
  );
}
