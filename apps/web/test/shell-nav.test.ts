import { describe, expect, it } from 'vitest';
import { activeDesktopRoute, activeMobileRoute, DESKTOP_GROUPS, MOBILE_ITEMS, titleForPath } from '../src/features/shell/navConfig.ts';
import { createRouteScrollTracker } from '../src/features/shell/useRouteScroll.ts';

describe('shell navigation config', () => {
  it('defines all desktop groups and exactly 5 mobile tabs', () => {
    expect(DESKTOP_GROUPS.flatMap((g) => g.items).map((i) => i.to)).toEqual([
      '/',
      '/lernpfad',
      '/wissen',
      '/train',
      '/labs',
      '/stoff',
      '/duels',
      '/league',
      '/live/host',
      '/bereich',
      '/pets',
      '/shop',
    ]);
    expect(MOBILE_ITEMS.map((i) => i.to)).toEqual(['/', '/wissen', '/train', '/community', '/profile']);
  });

  it('matches desktop routes and aliases correctly', () => {
    expect(activeDesktopRoute('/')?.label).toBe('Übersicht');
    expect(activeDesktopRoute('/lernpfad')?.label).toBe('Lernpfad');
    expect(activeDesktopRoute('/wissen')?.label).toBe('Wissen');
    expect(activeDesktopRoute('/karten')?.label).toBe('Wissen');
    expect(activeDesktopRoute('/train')?.label).toBe('Training');
    expect(activeDesktopRoute('/klausur')?.label).toBe('Training');
    expect(activeDesktopRoute('/labs')?.label).toBe('Labs');
    expect(activeDesktopRoute('/praxis')?.label).toBe('Labs');
    expect(activeDesktopRoute('/stoff')?.label).toBe('Mein Stoff');
    expect(activeDesktopRoute('/duels')?.label).toBe('Duelle');
    expect(activeDesktopRoute('/league')?.label).toBe('Liga');
    expect(activeDesktopRoute('/live/host')?.label).toBe('Live-Challenge');
    expect(activeDesktopRoute('/live/ABCD')?.label).toBe('Live-Challenge');
    expect(activeDesktopRoute('/bereich')?.label).toBe('Wissensbereich');
    expect(activeDesktopRoute('/pets')?.label).toBe('Sammlung');
    expect(activeDesktopRoute('/shop')?.label).toBe('Shop');
    expect(activeDesktopRoute('/profile')?.label).toBe('Profil');
    expect(activeDesktopRoute('/einstellungen')?.label).toBe('Einstellungen');
  });

  it('matches mobile tabs and sub-routes correctly', () => {
    expect(activeMobileRoute('/')?.label).toBe('Lernen');
    expect(activeMobileRoute('/lernpfad')?.label).toBe('Lernen');
    expect(activeMobileRoute('/stoff')?.label).toBe('Lernen');
    expect(activeMobileRoute('/wissen')?.label).toBe('Wissen');
    expect(activeMobileRoute('/karten')?.label).toBe('Wissen');
    expect(activeMobileRoute('/train')?.label).toBe('Üben');
    expect(activeMobileRoute('/labs')?.label).toBe('Üben');
    expect(activeMobileRoute('/praxis')?.label).toBe('Üben');
    expect(activeMobileRoute('/klausur')?.label).toBe('Üben');
    expect(activeMobileRoute('/mastery')?.label).toBe('Üben');
    expect(activeMobileRoute('/community')?.label).toBe('Community');
    expect(activeMobileRoute('/duels')?.label).toBe('Community');
    expect(activeMobileRoute('/league')?.label).toBe('Community');
    expect(activeMobileRoute('/live')?.label).toBe('Community');
    expect(activeMobileRoute('/bereich')?.label).toBe('Community');
    expect(activeMobileRoute('/profile')?.label).toBe('Profil');
    expect(activeMobileRoute('/pets')?.label).toBe('Profil');
    expect(activeMobileRoute('/shop')?.label).toBe('Profil');
    expect(activeMobileRoute('/einstellungen')?.label).toBe('Profil');
  });

  it('resolves fallback page titles', () => {
    expect(titleForPath('/community')).toBe('Community');
    expect(titleForPath('/praxis')).toBe('Labs');
    expect(titleForPath('/pets')).toBe('Sammlung');
    expect(titleForPath('/unknown')).toBe('LernQuest');
  });
});

describe('route scroll tracker', () => {
  it('scrolls to top on forward navigation and restores position on back navigation', () => {
    const tracker = createRouteScrollTracker();
    expect(tracker.resolveNavigation('/community', 0)).toBe(0);
    expect(tracker.resolveNavigation('/community', 300)).toBeNull();

    tracker.recordLinkExit('/league', 480);
    expect(tracker.resolveNavigation('/league', 480)).toBe(0);

    tracker.markBackNavigation();
    expect(tracker.resolveNavigation('/community', 120)).toBe(480);
  });

  it('does not disturb scroll on back navigation when no prior scroll was saved', () => {
    const tracker = createRouteScrollTracker();
    tracker.markBackNavigation();
    expect(tracker.resolveNavigation('/wissen', 200)).toBeNull();
  });
});
