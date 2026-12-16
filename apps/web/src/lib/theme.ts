import { THEMES, type ModuleId } from '@lernquest/shared';

const MODULE_VAR: Record<ModuleId, string> = {
  DS: 'var(--c-ds)',
  EIP: 'var(--c-eip)',
  ERA: 'var(--c-era)',
};

const MODULE_TEXT_VAR: Record<ModuleId, string> = {
  DS: 'var(--c-ds-text)',
  EIP: 'var(--c-eip-text)',
  ERA: 'var(--c-era-text)',
};

/**
 * Farbschema aus dem Shop. Mit Standard-Theme bekommt jedes Modul seine eigene Farbe;
 * mit einem gekauften Theme färbt sich der ganze Lernpfad in der Theme-Farbe (sonst sähe man den Wechsel kaum).
 */
const KEY = 'lq.theme';
const current = () => document.documentElement.dataset.theme ?? 'default';

export const moduleColor = (m: ModuleId) =>
  current() !== 'default' && THEMES[current()] ? 'var(--c-primary)' : MODULE_VAR[m];

/** AA-kontraststarke Textfarbe für das Modul (auf hellem und dunklem Grund). */
export const moduleTextColor = (m: ModuleId) =>
  current() !== 'default' && THEMES[current()] ? 'var(--c-primary-text)' : MODULE_TEXT_VAR[m];

/** Aktuelle Hauptfarbe als Hex (für Canvas/Konfetti, die keine CSS-Variablen kennen) */
export const primaryHex = () => THEMES[current()]?.primary ?? THEMES.default!.primary;

/** Theme setzen, merken (kein Aufblitzen beim nächsten Start) und die Statusleisten-Farbe anpassen. */
export function applyTheme(theme: string) {
  const t = THEMES[theme] ? theme : 'default';
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* privater Modus */
  }
  document.querySelector('meta[name="theme-color"][media*="light"]')?.setAttribute('content', THEMES[t]!.primary);
}

/** Beim Start, bevor /api/me geladen ist */
export function restoreTheme() {
  try {
    const t = localStorage.getItem(KEY);
    if (t) applyTheme(t);
  } catch {
    /* egal */
  }
}
