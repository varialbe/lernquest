import { Link, useLocation } from 'wouter';
import { useShellT } from '../../i18n/features/shell.ts';
import { useMe } from '../../lib/queries.ts';
import { MOBILE_ITEMS } from './navConfig.ts';
import { ShellIcon } from './ShellIcons.tsx';

export function BottomNav() {
  const t = useShellT();
  const [path] = useLocation();
  const { data: me } = useMe();

  return (
    <nav aria-label={t('Navigation')} className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md lg:hidden">
      <div className="mx-auto grid h-16 max-w-[760px] grid-cols-5">
        {MOBILE_ITEMS.map((item) => {
          const active = item.match(path);
          const dueReviews = item.to === '/train' ? me?.stats.dueReviews ?? 0 : 0;
          const label = t(item.label);
          const ariaLabel = dueReviews > 0 ? `${label}, ${t('{count} fällige Wiederholungen', { count: dueReviews })}` : label;

          return (
            <Link
              key={item.to}
              href={item.to}
              aria-label={ariaLabel}
              aria-current={active ? 'page' : undefined}
              className={`group flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-semibold focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary ${
                active ? 'text-primary' : 'text-muted hover:text-ink'
              }`}
            >
              <span className={`relative flex h-8 w-10 items-center justify-center rounded-lg transition-colors ${active ? 'bg-primary-soft' : 'group-hover:bg-surface-2'}`}>
                <ShellIcon name={item.icon} size={20} />
                {dueReviews > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold tabular-nums text-white"
                  >
                    {dueReviews > 99 ? '99+' : dueReviews}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate px-1">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
