import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { setModuleInfo } from '@lernquest/shared';
import { Icon, type IconName } from '../src/components/icons.tsx';
import * as ui from '../src/components/ui.tsx';
import { moduleColor, moduleTextColor } from '../src/lib/theme.ts';

const REQUIRED_ICONS: IconName[] = [
  'lock', 'check', 'x', 'star', 'flag', 'sound', 'mute', 'chevronRight', 'chevronLeft',
  'chevronDown', 'chevronUp', 'arrowRight', 'arrowLeft', 'search', 'expand', 'key',
  'book', 'dumbbell', 'trophy', 'store', 'user', 'users', 'paw', 'settings', 'shield',
  'link', 'bell', 'logout', 'play', 'pause', 'stepForward', 'stepBack', 'reset',
  'refresh', 'copy', 'sparkle', 'home', 'path', 'route', 'graph', 'flask', 'cards',
  'swords', 'live', 'plus', 'minus', 'eye', 'eyeOff', 'bookmark', 'clock', 'target',
  'calendar', 'cpu', 'code', 'memory', 'qr', 'keyboard', 'command', 'info', 'alert',
  'filter', 'bolt', 'coin', 'flame', 'fire',
];

describe('design system exports and tokens', () => {
  it('exports all required UI primitives', () => {
    for (const name of [
      'Button', 'Card', 'ProgressBar', 'Spinner', 'Pill', 'Modal', 'Toast',
      'SectionTitle', 'Segmented', 'EmptyState', 'Kbd', 'IconButton', 'Stat', 'Skeleton', 'Tabs',
    ] as const) {
      expect(typeof ui[name]).toBe('function');
    }
    expect(typeof Icon).toBe('function');
    expect(REQUIRED_ICONS.length).toBeGreaterThanOrEqual(60);
  });

  it('defines required design tokens in index.css without Nunito', () => {
    const css = readFileSync(resolve(import.meta.dirname, '../src/index.css'), 'utf8');
    expect(css).not.toMatch(/nunito/i);
    for (const token of [
      '@fontsource-variable/inter',
      '@fontsource-variable/space-grotesk',
      '@fontsource-variable/jetbrains-mono',
      '--c-ds:',
      '--c-eip:',
      '--c-era:',
      '--c-elevated:',
      '--c-warning:',
      '--font-display:',
      '--font-sans:',
      '--font-mono:',
      '--font-weight-black: 700',
      '--font-weight-extrabold: 600',
      '--radius-3xl: 1rem',
      '--radius-2xl: 0.875rem',
      '#0b0d12',
      '#151820',
      '#8570ff',
      '#42d69c',
      '#ff647c',
    ]) {
      expect(css).toContain(token);
    }
  });

  it('resolves moduleColor and moduleTextColor for default and shop themes', () => {
    const doc = { documentElement: { dataset: {} as Record<string, string> } };
    (globalThis as { document?: typeof doc }).document = doc;
    setModuleInfo([
      { id: 'DS', name: 'Diskrete Strukturen', short: 'DS', color: '#7c5cff', spaceId: 's1' },
      { id: 'EIP', name: 'EIP', short: 'EIP', color: '#14b8a6', spaceId: 's1' },
      { id: 'ERA', name: 'ERA', short: 'ERA', color: '#f97316', spaceId: 's1' },
    ]);
    try {
      expect(moduleColor('DS')).toBe('#7c5cff');
      expect(moduleColor('EIP')).toBe('#14b8a6');
      expect(moduleColor('ERA')).toBe('#f97316');
      expect(moduleTextColor('DS')).toBe('#7c5cff');
      expect(moduleColor(null)).toBe('var(--c-primary)');

      doc.documentElement.dataset.theme = 'ocean';
      expect(moduleColor('DS')).toBe('var(--c-primary)');
      expect(moduleTextColor('ERA')).toBe('var(--c-primary-text)');
    } finally {
      setModuleInfo([]);
      delete (globalThis as { document?: typeof doc }).document;
    }
  });
});
