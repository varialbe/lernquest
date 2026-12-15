import type { ReactNode } from 'react';
import { useLocation } from 'wouter';
import { BottomNav } from '../features/shell/BottomNav.tsx';
import { DesktopSidebar } from '../features/shell/DesktopSidebar.tsx';
import { titleForPath } from '../features/shell/navConfig.ts';
import { TopBar } from '../features/shell/TopBar.tsx';
import { useShellRouteScroll } from '../features/shell/useRouteScroll.ts';
import { useShellT } from '../i18n/features/shell.ts';

export { BottomNav, useShellRouteScroll };

export function Page({ children, topLeft, noNav, focus, title, aside, width = 'normal' }: {
  children: ReactNode;
  topLeft?: ReactNode;
  noNav?: boolean;
  title?: ReactNode;
  aside?: ReactNode;
  width?: 'narrow' | 'normal' | 'wide' | 'full';
  focus?: boolean;
}) {
  const [path] = useLocation();
  const t = useShellT();
  const hideNav = Boolean(noNav || focus);
  const pageTitle = title ?? topLeft ?? t(titleForPath(path));
  useShellRouteScroll(path);

  const containerWidth = {
    narrow: aside ? 'max-w-[1052px]' : 'max-w-[720px]',
    normal: aside ? 'max-w-[1232px]' : 'max-w-[900px]',
    wide: aside ? 'max-w-[1600px]' : 'max-w-[1280px]',
    full: 'max-w-[1600px]',
  }[width];
  const contentWidth = {
    narrow: 'max-w-[720px]',
    normal: 'max-w-[900px]',
    wide: 'max-w-[1280px]',
    full: 'max-w-none',
  }[width];

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only fixed left-3 top-3 z-[60] rounded-lg border border-line bg-surface px-4 py-2 font-semibold text-ink focus:not-sr-only focus-visible:outline-2 focus-visible:outline-primary"
      >
        {t('Zum Inhalt springen')}
      </a>
      <DesktopSidebar path={path} hidden={hideNav} />
      <div className={hideNav ? '' : 'flex'}>
        {!hideNav && <div aria-hidden="true" className="hidden w-[72px] shrink-0 lg:block min-[1280px]:w-[220px]" />}
        <div className={hideNav ? 'w-full' : 'min-w-0 flex-1'}>
          <TopBar title={pageTitle} />
          <div className={`mx-auto w-full ${containerWidth} px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7`}>
            <div className={aside ? 'min-[1280px]:grid min-[1280px]:grid-cols-[minmax(0,1fr)_300px] min-[1280px]:gap-8' : ''}>
              <main
                id="main-content"
                tabIndex={-1}
                className={`mx-auto min-w-0 w-full ${contentWidth} ${hideNav ? 'pb-8' : 'pb-[calc(5rem+env(safe-area-inset-bottom))]'} focus:outline-none lg:pb-8 ${
                  aside ? 'min-[1280px]:mx-0' : ''
                }`}
              >
                {children}
                {aside && <div className="mt-8 min-[1280px]:hidden">{aside}</div>}
              </main>
              {aside && <aside className="hidden min-[1280px]:block">{aside}</aside>}
            </div>
          </div>
        </div>
      </div>
      {!hideNav && <BottomNav />}
    </div>
  );
}
