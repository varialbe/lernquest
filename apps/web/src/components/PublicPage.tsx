import type { ReactNode } from 'react';

/** Neutral shell for pages that must render without signed-in user data. */
export function PublicPage({ children }: { children: ReactNode }) {
  return <main className="mx-auto min-h-dvh max-w-xl px-4 py-8">{children}</main>;
}
