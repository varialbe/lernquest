export type DemoSceneId =
  | 'problem'
  | 'product'
  | 'quiz'
  | 'graph'
  | 'playground'
  | 'personalization'
  | 'live'
  | 'closing';

export interface DemoSceneSpec {
  step: number;
  id: DemoSceneId;
  shortLabelKey:
    | '1 · Problem'
    | '2 · Produkt'
    | '3 · Quiz'
    | '4 · Wissensgraph'
    | '5 · Playground'
    | '6 · Personalisierung'
    | '7 · Live-Challenge'
    | '8 · Abschluss';
}

export const DEMO_SCENES: readonly DemoSceneSpec[] = [
  { step: 1, id: 'problem', shortLabelKey: '1 · Problem' },
  { step: 2, id: 'product', shortLabelKey: '2 · Produkt' },
  { step: 3, id: 'quiz', shortLabelKey: '3 · Quiz' },
  { step: 4, id: 'graph', shortLabelKey: '4 · Wissensgraph' },
  { step: 5, id: 'playground', shortLabelKey: '5 · Playground' },
  { step: 6, id: 'personalization', shortLabelKey: '6 · Personalisierung' },
  { step: 7, id: 'live', shortLabelKey: '7 · Live-Challenge' },
  { step: 8, id: 'closing', shortLabelKey: '8 · Abschluss' },
] as const;

export const DEMO_SCENE_COUNT = DEMO_SCENES.length;

/** Parst `?s=1..8` sicher und begrenzt auf den gültigen Szenenbereich. */
export function parseSceneParam(search: string): number {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const raw = params.get('s');
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(1, Math.min(DEMO_SCENE_COUNT, parsed));
}

/** Baut die URL mit aktualisiertem `?s=`-Parameter unter Erhalt weiterer Query-Parameter. */
export function buildSceneUrl(pathname: string, search: string, scene: number): string {
  const clamped = Math.max(1, Math.min(DEMO_SCENE_COUNT, Math.round(scene)));
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  params.set('s', String(clamped));
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

export type DemoKeyAction = 'next' | 'prev' | 'reset' | null;

export interface KeyEventLike {
  key: string;
  code?: string;
  defaultPrevented?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  isInteractiveTarget?: boolean;
  isButtonTarget?: boolean;
}

/** Ordnet Tastatur-/Presenter-Klicker-Signale eindeutig einer Demo-Aktion zu. */
export function resolveDemoKeyAction(ev: KeyEventLike): DemoKeyAction {
  if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || ev.repeat) return null;
  if (ev.isInteractiveTarget) return null;

  if (ev.key === 'ArrowRight' || ev.key === 'PageDown') return 'next';
  if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') return 'prev';
  if ((ev.key === ' ' || ev.code === 'Space') && !ev.isButtonTarget) return 'next';
  if (ev.key === 'r' || ev.key === 'R') return 'reset';
  return null;
}

/** Ordnet In-App-Links innerhalb der Demo der passenden Szene zu, statt die Demo zu verlassen. */
export function mapDemoRouteToScene(href: string): number | null {
  const path = href.split('?')[0] ?? href;
  if (path.startsWith('/level/') || path.startsWith('/weak/') || path === '/practice' || path.startsWith('/free/')) {
    return 3;
  }
  if (path.startsWith('/wissen')) return 4;
  if (path.startsWith('/labs/graph')) return 5;
  if (path.startsWith('/train') || path.startsWith('/mastery') || path.startsWith('/karten') || path.startsWith('/pets')) {
    return 6;
  }
  if (path === '/' || path.startsWith('/lernpfad')) return 2;
  return null;
}
