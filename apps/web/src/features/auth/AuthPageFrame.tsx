import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { useAuthT } from '../../i18n/features/auth.ts';
import { Copyright } from '../../pages/Legal.tsx';

export function AuthPageFrame({ children }: { children: ReactNode }) {
  const t = useAuthT();

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <header className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <Link href="/" className="inline-flex items-center gap-2.5 rounded-lg text-ink focus-visible:outline">
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary text-on-primary">
            <Icon name="path" size={19} />
          </span>
          <span className="font-display text-lg font-bold tracking-tight">LernQuest</span>
        </Link>
        <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline">
          {t('Anmelden')}
        </Link>
      </header>
      {children}
      <footer className="mx-auto max-w-[1440px] px-5 pb-6 pt-3 text-center sm:px-8 lg:px-12">
        <Copyright className="text-xs" />
      </footer>
    </div>
  );
}
