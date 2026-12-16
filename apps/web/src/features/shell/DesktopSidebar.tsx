import { Link } from 'wouter';
import { useShellT } from '../../i18n/features/shell.ts';
import { useMe } from '../../lib/queries.ts';
import { ACCOUNT_ITEMS, DESKTOP_GROUPS, type RouteItem } from './navConfig.ts';
import { ShellIcon } from './ShellIcons.tsx';

function SidebarLink({ item, active, dueReviews = 0 }: { item: RouteItem; active: boolean; dueReviews?: number }) {
  const t = useShellT();
  const label = t(item.label);
  const ariaLabel = dueReviews > 0 ? `${label}, ${t('{count} fällige Wiederholungen', { count: dueReviews })}` : label;

  return (
    <Link
      href={item.to}
      aria-label={ariaLabel}
      aria-current={active ? 'page' : undefined}
      title={label}
      className={`group relative flex h-10 items-center gap-3 rounded-lg border px-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary max-[1279px]:justify-center max-[1279px]:px-0 ${
        active
          ? 'border-line bg-surface-2 text-ink'
          : 'border-transparent text-muted hover:border-line hover:bg-surface-2/60 hover:text-ink'
      }`}
    >
      {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary" aria-hidden="true" />}
      <ShellIcon name={item.icon} size={19} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate max-[1279px]:sr-only">{label}</span>
      {dueReviews > 0 && (
        <span
          aria-hidden="true"
          className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold tabular-nums text-white max-[1279px]:absolute max-[1279px]:right-1.5 max-[1279px]:top-1 max-[1279px]:h-4 max-[1279px]:min-w-4 max-[1279px]:px-1 max-[1279px]:text-[10px]"
        >
          {dueReviews > 99 ? '99+' : dueReviews}
        </span>
      )}
    </Link>
  );
}

export function DesktopSidebar({ path, hidden }: { path: string; hidden: boolean }) {
  const t = useShellT();
  const { data: me } = useMe();
  const dueReviews = me?.stats.dueReviews ?? 0;
  if (hidden) return null;

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[220px] flex-col border-r border-line bg-surface px-3 pb-3 pt-[env(safe-area-inset-top)] lg:flex max-[1279px]:w-[72px] max-[1279px]:px-2">
      <div className="mb-3 flex h-16 shrink-0 items-center">
        <Link
          href="/"
          aria-label={t('LernQuest Übersicht')}
          title="LernQuest"
          className="flex h-10 w-full items-center gap-2.5 rounded-lg px-2 font-display text-lg font-bold tracking-tight text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary max-[1279px]:justify-center max-[1279px]:px-0"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-bold text-white" aria-hidden="true">
            LQ
          </span>
          <span className="max-[1279px]:sr-only">LernQuest</span>
        </Link>
      </div>

      <nav aria-label={t('Hauptnavigation')} className="min-h-0 flex-1 space-y-3 overflow-y-auto">
        {DESKTOP_GROUPS.map((group, index) => (
          <div key={group.id} className={index > 0 ? 'border-t border-line/70 pt-3' : undefined}>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <SidebarLink
                  key={item.to}
                  item={item}
                  active={item.match(path)}
                  dueReviews={item.to === '/train' ? dueReviews : 0}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="mt-3 shrink-0 space-y-0.5 border-t border-line pt-3">
        {ACCOUNT_ITEMS.map((item) => (
          <SidebarLink key={item.to} item={item} active={item.match(path)} />
        ))}
      </div>
    </aside>
  );
}
