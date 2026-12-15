import type { ReactNode } from 'react';
import { useLocation } from 'wouter';
import { useShellT } from '../i18n/features/shell.ts';
import { useShellRouteScroll } from './Shell.tsx';

/** Neutral, readable frame for pages that work without signed-in user data. */
export function PublicPage({ children }: { children: ReactNode }) {
  const t = useShellT();
  const [path] = useLocation();
  useShellRouteScroll(path);
  return (
    <div className="safe-top min-h-dvh bg-bg text-ink">
      <a
        href="#public-content"
        className="sr-only fixed left-3 top-3 z-[60] rounded-lg border border-line bg-surface px-4 py-2 font-semibold text-ink focus:not-sr-only focus-visible:outline-2 focus-visible:outline-primary"
      >
        {t('Zum Inhalt springen')}
      </a>
      <main
        id="public-content"
        tabIndex={-1}
        className="mx-auto min-h-dvh w-full max-w-[900px] px-4 py-8 pb-[calc(2rem+env(safe-area-inset-bottom))] focus:outline-none sm:px-6 sm:py-10 lg:px-8"
      >
        {children}
      </main>
    </div>
  );
}
