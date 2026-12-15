import { petStage } from '@lernquest/shared';
import { useEffect, type ReactNode } from 'react';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { Avatar } from '../../components/Pet.tsx';
import { useShellT } from '../../i18n/features/shell.ts';
import { assetUrl } from '../../lib/api.ts';
import { useMe } from '../../lib/queries.ts';

function SearchButton({ compact = false }: { compact?: boolean }) {
  const t = useShellT();
  const openSearch = () => window.dispatchEvent(new CustomEvent('lq:search'));

  return (
    <button
      type="button"
      onClick={openSearch}
      aria-label={t('Suche nach Themen und Begriffen')}
      title={compact ? t('Suche nach Themen und Begriffen') : undefined}
      className={`flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface text-muted transition-colors hover:border-primary hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        compact ? 'w-10' : 'w-full px-3 text-left'
      }`}
    >
      <Icon name="search" size={18} weight={2} />
      {!compact && <span className="min-w-0 flex-1 truncate text-sm">{t('Suche nach Themen und Begriffen')}</span>}
      {!compact && (
        <kbd className="hidden shrink-0 rounded-md border border-line bg-bg px-1.5 py-0.5 font-mono text-[11px] text-muted lg:inline">
          {t('Strg K / ⌘ K')}
        </kbd>
      )}
    </button>
  );
}

function Stat({ img, value, label, to }: { img: string; value: ReactNode; label: string; to: string }) {
  return (
    <Link
      href={to}
      aria-label={label}
      title={label}
      className="flex min-w-[56px] items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-sm font-bold text-ink transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:min-w-[64px]"
    >
      <img src={assetUrl(img)} alt="" className="h-6 w-6 shrink-0 object-contain" />
      <span className="tabular-nums">{value}</span>
    </Link>
  );
}

function UserAvatar({ size = 36 }: { size?: number }) {
  const t = useShellT();
  const { data: me } = useMe();
  const stats = me?.stats;
  const active = me?.pets.find((pet) => pet.petId === me.settings.activePet);
  const progress = stats && stats.dailyGoal > 0 ? Math.min(1, stats.todayXp / stats.dailyGoal) : 0;
  const circumference = 125.7;
  const ringSize = size + 4;

  return (
    <Link
      href="/profile"
      aria-label={t('Profil')}
      title={t('Profil')}
      style={{ width: ringSize, height: ringSize }}
      className="relative inline-flex shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <svg width={ringSize} height={ringSize} viewBox="0 0 44 44" className="pointer-events-none absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="22" cy="22" r="20" fill="none" stroke="currentColor" className="text-line" strokeWidth="2.5" />
        <circle
          cx="22"
          cy="22"
          r="20"
          fill="none"
          stroke="currentColor"
          className="text-success transition-[stroke-dasharray] duration-300"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={`${progress * circumference} ${circumference}`}
        />
      </svg>
      <Avatar
        pet={me?.settings.activePet ?? null}
        petStage={active ? petStage(active.xp) : 1}
        frame={me?.settings.frame ?? null}
        size={size}
        name={me?.user.displayName ?? '?'}
      />
    </Link>
  );
}

export function TopBar({ title }: { title: ReactNode }) {
  const t = useShellT();
  const { data: me } = useMe();
  const stats = me?.stats;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent('lq:search'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="safe-top sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur-md">
      <div className="mx-auto grid min-h-14 max-w-[1600px] grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 sm:px-6 lg:min-h-16 lg:grid-cols-[minmax(0,1fr)_minmax(240px,420px)_minmax(0,1fr)] lg:px-8">
        <div className="min-w-0 truncate font-display text-base font-bold text-ink lg:text-lg">{title}</div>
        <div className="hidden min-w-0 lg:block">
          <SearchButton />
        </div>
        <div className="flex items-center justify-end gap-1 sm:gap-2">
          <span className="lg:hidden">
            <SearchButton compact />
          </span>
          <span className="lg:hidden">
            <Stat img="item-coin" value={stats?.coins ?? '–'} label={t('Coins')} to="/shop" />
          </span>
          <span className="hidden lg:flex lg:items-center lg:gap-1">
            <Stat
              img="item-flame"
              value={stats?.streak ?? '–'}
              label={t('{days} Tage Streak', { days: stats?.streak ?? 0 })}
              to="/profile"
            />
            <Stat img="item-coin" value={stats?.coins ?? '–'} label={t('Coins')} to="/shop" />
          </span>
          <UserAvatar size={36} />
        </div>
      </div>
    </header>
  );
}
