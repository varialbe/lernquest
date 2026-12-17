import { moduleInfo, THEMES, type ModuleId } from '@lernquest/shared';

/**
 * Farbschema aus dem Shop. Mit Standard-Theme bekommt jedes Modul seine eigene Farbe aus dem Register;
 * mit einem gekauften Theme färbt sich der ganze Lernpfad in der Theme-Farbe.
 */
const KEY = 'lq.theme';
const current = () => (typeof document !== 'undefined' ? document.documentElement.dataset.theme ?? 'default' : 'default');

export const moduleColor = (m: ModuleId | null | undefined) => {
  if (current() !== 'default' && THEMES[current()]) return 'var(--c-primary)';
  if (!m) return 'var(--c-primary)';
  return moduleInfo(m).color;
};

/** AA-kontraststarke Textfarbe für das Modul (auf hellem und dunklem Grund). */
export const moduleTextColor = (m: ModuleId | null | undefined) => {
  if (current() !== 'default' && THEMES[current()]) return 'var(--c-primary-text)';
  if (!m) return 'var(--c-primary-text)';
  return moduleInfo(m).color;
};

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
