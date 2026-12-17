import type { ShellMessage } from '../../i18n/features/shell.ts';
import type { ShellIconName } from './ShellIcons.tsx';

export type RouteItem = {
  to: string;
  label: ShellMessage;
  icon: ShellIconName;
  match: (path: string) => boolean;
};

const starts = (path: string, ...prefixes: string[]) =>
  prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

export const DESKTOP_GROUPS: { id: string; items: RouteItem[] }[] = [
  {
    id: 'learn',
    items: [
      { to: '/', label: 'Übersicht', icon: 'book', match: (path) => path === '/' },
      { to: '/lernpfad', label: 'Lernpfad', icon: 'flag', match: (path) => starts(path, '/lernpfad') },
      { to: '/wissen', label: 'Wissen', icon: 'knowledge', match: (path) => starts(path, '/wissen', '/karten') },
      { to: '/train', label: 'Training', icon: 'dumbbell', match: (path) => starts(path, '/train', '/practice', '/mastery', '/klausur', '/weak', '/exam') },
      { to: '/labs', label: 'Labs', icon: 'sparkle', match: (path) => starts(path, '/labs', '/praxis') },
      { to: '/stoff', label: 'Mein Stoff', icon: 'upload', match: (path) => starts(path, '/stoff') },
    ],
  },
  {
    id: 'community',
    items: [
      { to: '/duels', label: 'Duelle', icon: 'duel', match: (path) => starts(path, '/duels', '/duel') },
      { to: '/league', label: 'Liga', icon: 'trophy', match: (path) => starts(path, '/league') },
      { to: '/live/host', label: 'Live-Challenge', icon: 'live', match: (path) => starts(path, '/live') },
      { to: '/bereich', label: 'Wissensbereich', icon: 'users', match: (path) => starts(path, '/bereich') },
    ],
  },
  {
    id: 'collection',
    items: [
      { to: '/pets', label: 'Sammlung', icon: 'paw', match: (path) => starts(path, '/pets') },
      { to: '/shop', label: 'Shop', icon: 'store', match: (path) => starts(path, '/shop') },
    ],
  },
];

export const ACCOUNT_ITEMS: RouteItem[] = [
  { to: '/profile', label: 'Profil', icon: 'user', match: (path) => starts(path, '/profile', '/u') },
  { to: '/einstellungen', label: 'Einstellungen', icon: 'settings', match: (path) => starts(path, '/einstellungen') },
];

export const MOBILE_ITEMS: RouteItem[] = [
  { to: '/', label: 'Lernen', icon: 'book', match: (path) => path === '/' || starts(path, '/lernpfad', '/stoff') },
  { to: '/wissen', label: 'Wissen', icon: 'knowledge', match: (path) => starts(path, '/wissen', '/karten') },
  { to: '/train', label: 'Üben', icon: 'dumbbell', match: (path) => starts(path, '/train', '/labs', '/praxis', '/klausur', '/mastery', '/practice', '/weak', '/exam') },
  { to: '/community', label: 'Community', icon: 'trophy', match: (path) => starts(path, '/community', '/duels', '/duel', '/league', '/live', '/bereich') },
  { to: '/profile', label: 'Profil', icon: 'user', match: (path) => starts(path, '/profile', '/pets', '/shop', '/einstellungen', '/u') },
];

export function activeDesktopRoute(path: string): RouteItem | undefined {
  for (const group of DESKTOP_GROUPS) {
    const found = group.items.find((item) => item.match(path));
    if (found) return found;
  }
  return ACCOUNT_ITEMS.find((item) => item.match(path));
}

export function activeMobileRoute(path: string): RouteItem | undefined {
  return MOBILE_ITEMS.find((item) => item.match(path));
}

export function titleForPath(path: string): ShellMessage {
  if (path === '/community') return 'Community';
  return activeDesktopRoute(path)?.label ?? 'LernQuest';
}
