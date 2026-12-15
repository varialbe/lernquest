import { useEffect } from 'react';

/** Verwaltet Scroll-Positionen je Pfad für Vorwärts- und Zurück-Navigation. */
export function createRouteScrollTracker() {
  const saved = new Map<string, number>();
  let currentPath: string | null = null;
  let backPending = false;

  return {
    markBackNavigation() {
      backPending = true;
    },
    recordLinkExit(targetPath: string, scrollY: number) {
      if (currentPath && targetPath !== currentPath) {
        saved.set(currentPath, scrollY);
      }
    },
    resolveNavigation(nextPath: string, currentScrollY: number): number | null {
      if (currentPath && currentPath !== nextPath) {
        if (currentScrollY > 0 || !saved.has(currentPath)) {
          saved.set(currentPath, currentScrollY);
        }
      }
      let targetScroll: number | null = null;
      if (backPending) {
        backPending = false;
        if (saved.has(nextPath)) targetScroll = saved.get(nextPath) ?? 0;
      } else if (currentPath !== nextPath) {
        targetScroll = 0;
      }
      currentPath = nextPath;
      return targetScroll;
    },
    getCurrentPath() {
      return currentPath;
    },
  };
}

const tracker = createRouteScrollTracker();
let listenersAttached = false;

function ensureListeners() {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;
  if ('scrollRestoration' in window.history) {
    window.history.scrollRestoration = 'manual';
  }
  window.addEventListener('popstate', () => {
    tracker.markBackNavigation();
  });
  window.addEventListener(
    'click',
    (event) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      const activePath = tracker.getCurrentPath();
      if (!link || !activePath || link.target || link.origin !== window.location.origin) return;
      tracker.recordLinkExit(new URL(link.href).pathname, window.scrollY);
    },
    true,
  );
}

if (typeof window !== 'undefined') {
  ensureListeners();
}

export function useShellRouteScroll(path: string) {
  useEffect(() => {
    ensureListeners();
    const target = tracker.resolveNavigation(path, window.scrollY);
    if (target !== null) {
      window.scrollTo({ top: target, behavior: 'instant' });
    }
  }, [path]);
}
