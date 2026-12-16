import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';
import type { QuestsResponse } from '@lernquest/shared';
import { translateGameText } from '../i18n/catalog.ts';
import { useCommonT } from '../i18n/common.ts';
import { useHomeT } from '../i18n/features/home.ts';
import { useLocale } from '../i18n/index.tsx';
import { api, assetUrl } from '../lib/api.ts';
import { fx } from '../lib/fx.ts';
import { useQuests } from '../lib/queries.ts';
import { sfx } from '../lib/sound.ts';
import { Icon } from './icons.tsx';
import { ProgressBar } from './ui.tsx';

/** Drei Tagesaufgaben, einklappbar mit Coin-Belohnung zum Abholen. */
export function QuestsCard({ defaultOpen, compact = false, className = '' }: { defaultOpen?: boolean; compact?: boolean; className?: string }) {
  const { locale } = useLocale();
  const ct = useCommonT();
  const ht = useHomeT();
  const reduced = useReducedMotion();
  const bodyId = useId();
  const { data } = useQuests();
  const qc = useQueryClient();

  const manualToggle = useRef(false);
  const [open, setOpen] = useState<boolean>(() => {
    if (defaultOpen !== undefined) return defaultOpen;
    if (typeof window === 'undefined') return true;
    return window.innerWidth >= 1280;
  });

  useEffect(() => {
    if (defaultOpen !== undefined || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1280px)');
    const onChange = (e: MediaQueryListEvent) => {
      if (!manualToggle.current) setOpen(e.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [defaultOpen]);

  const claim = useMutation({
    mutationFn: (v: { id: string; at: DOMRect }) => api<QuestsResponse>(`/api/quests/${v.id}/claim`, { method: 'POST', body: {} }),
    onSuccess: (q, v) => {
      sfx.claim();
      fx.coins(v.at);
      qc.setQueryData(['quests'], q);
      void qc.invalidateQueries({ queryKey: ['me'] });
    },
  });

  if (!data) return null;

  const doneCount = data.quests.filter((q) => q.claimed || q.done).length;
  const claimableCount = data.quests.filter((q) => q.done && !q.claimed).length;
  const left = data.quests.filter((q) => !q.claimed).length;

  return (
    <section
      className={`rounded-[16px] border border-line bg-surface ${compact ? 'p-2.5' : 'p-4'} ${className}`}
      aria-label={ct('Tagesaufgaben')}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => {
          manualToggle.current = true;
          setOpen((v) => !v);
        }}
        className="flex w-full items-center justify-between gap-2 rounded-[8px] text-left focus-visible:outline-2 focus-visible:outline-primary"
      >
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="font-display text-base font-bold text-ink">{ct('Tagesaufgaben')}</h2>
          {claimableCount > 0 ? (
            <span className="rounded-full border border-gold/30 bg-gold/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-gold-dark">
              {ht('{count} abholbar', { count: claimableCount })}
            </span>
          ) : (
            <span className="font-mono text-xs font-medium text-muted">
              {left === 0 ? ct('alle erledigt ✓') : ht('{done}/{total} erledigt', { done: doneCount, total: data.quests.length })}
            </span>
          )}
        </div>
        <span
          title={open ? ht('Tagesaufgaben einklappen') : ht('Tagesaufgaben ausklappen')}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-muted hover:bg-surface-2 hover:text-ink"
        >
          <Icon name={open ? 'chevronUp' : 'chevronDown'} size={17} aria-hidden />
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={bodyId}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: reduced ? 0 : 0.16 }}
            className={`border-t border-line ${compact ? 'mt-1.5 pt-1.5' : 'mt-3 pt-3'}`}
          >
            <ul className={compact ? 'space-y-1.5' : 'space-y-3'}>
              {data.quests.map((q) => (
                <li key={q.id} className={`flex items-center gap-2.5 ${q.claimed ? 'opacity-60' : ''}`}>
                  <img src={assetUrl(q.icon)} alt="" className={`shrink-0 object-contain ${compact ? 'h-6 w-6' : 'h-8 w-8'}`} />
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-[13px] font-semibold text-ink ${q.claimed ? 'line-through' : ''}`}>
                      {translateGameText(q.title, locale)}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <ProgressBar
                        value={q.progress / q.target}
                        height={6}
                        color={q.done ? 'var(--c-gold)' : 'var(--c-success)'}
                      />
                      <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-muted">
                        {q.progress}/{q.target}
                      </span>
                    </div>
                  </div>
                  {q.done && !q.claimed ? (
                    <button
                      type="button"
                      onClick={(e) => claim.mutate({ id: q.id, at: e.currentTarget.getBoundingClientRect() })}
                      disabled={claim.isPending}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[10px] border border-gold-dark/25 bg-gold px-2.5 text-xs font-semibold text-on-gold transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
                    >
                      <img src={assetUrl('item-coin')} alt="" className="h-3.5 w-3.5" />
                      <span>{ht('Abholen')}</span>
                    </button>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-semibold tabular-nums text-gold-dark">
                      <img src={assetUrl('item-coin')} alt="" className="h-3.5 w-3.5" />
                      {q.claimed ? <Icon name="check" size={14} className="text-success-text" /> : q.coins}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
