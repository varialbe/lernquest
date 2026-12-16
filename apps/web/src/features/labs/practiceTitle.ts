/** Kürzt das wiederholte Praxis-Präfix und den Vorlesungstitel aus einem Leveltitel. */
export function shortPracticeTitle(title: string, unitTitle: string): string {
  let short = title.trim().replace(/^(?:praxis|real-world practice)\s*[:–—-]\s*/i, '');
  if (unitTitle.trim()) {
    const escaped = unitTitle.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    short = short.replace(new RegExp(escaped, 'ig'), ' ');
  }
  return short.replace(/[\s·:–—-]+/g, ' ').trim();
}
