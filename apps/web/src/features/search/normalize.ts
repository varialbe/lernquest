/**
 * Normalisiert Lerninhalte und Suchanfragen: entfernt Markdown-Backticks,
 * LaTeX-Delimiter/-Befehle, Diakritika/Akzente und vereinheitlicht ß → ss.
 */
export function stripLatexAndCode(input: string): string {
  if (!input) return '';
  let text = input.replace(/`([^`]*)`/g, ' $1 ');

  // $…$ und $$…$$ in vereinfachten Klartext überführen
  if (text.includes('$')) {
    text = text.replace(/\$\$?([^$]+)\$\$?/g, (_, math: string) => {
      let clean = math;
      // Verschachtelte \cmd{arg}-Aufrufe wie \mathbb{N}, \text{und}, \frac{a}{b} schrittweise entpacken
      for (let i = 0; i < 4; i++) {
        const next = clean.replace(/\\[a-zA-Z]+\{([^{}]*)\}/g, ' $1 ');
        if (next === clean) break;
        clean = next;
      }
      clean = clean
        .replace(/\\([a-zA-Z]+)/g, ' $1 ')
        .replace(/\\([^a-zA-Z\s])/g, ' ')
        .replace(/[_^{}]/g, ' ');
      return ` ${clean} `;
    });
  }

  return text;
}

/** Normalisierter Kleintext ohne LaTeX, Akzente/Umlaute und Sonderzeichen-Rauschen. */
export function normalizeSearchText(input: string): string {
  return stripLatexAndCode(input)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ')
    .trim();
}

const WORD_SPLIT_RE = /[\s\-_/\\.,:;()[\]{}?!+*=<>|"'„“‚‘«»]+/;

/** Zerlegt normalisierten Text in Suchwörter. */
export function tokenizeNormalized(norm: string): string[] {
  if (!norm) return [];
  const raw = norm.split(WORD_SPLIT_RE);
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i]!;
    if (w) out.push(w);
  }
  return out;
}

/**
 * Begrenzte Damerau-Levenshtein-Distanz (inkl. Zeichendreher = 1).
 * Gibt `maxDist + 1` zurück, sobald das Limit sicher überschritten ist.
 */
export function damerauDistanceBounded(a: string, b: string, maxDist: number): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  if (lenA === 0) return lenB <= maxDist ? lenB : maxDist + 1;
  if (lenB === 0) return lenA <= maxDist ? lenA : maxDist + 1;

  const cols = lenB + 1;
  const dp = new Int16Array((lenA + 1) * cols);

  for (let i = 0; i <= lenA; i++) dp[i * cols] = i;
  for (let j = 0; j <= lenB; j++) dp[j] = j;

  for (let i = 1; i <= lenA; i++) {
    const chA = a.charCodeAt(i - 1);
    let rowMin = maxDist + 1;
    const rowOff = i * cols;
    const prevOff = (i - 1) * cols;

    for (let j = 1; j <= lenB; j++) {
      const chB = b.charCodeAt(j - 1);
      const cost = chA === chB ? 0 : 1;
      let val = dp[prevOff + j]! + 1; // löschen
      const ins = dp[rowOff + j - 1]! + 1; // einfügen
      if (ins < val) val = ins;
      const sub = dp[prevOff + j - 1]! + cost; // ersetzen
      if (sub < val) val = sub;

      if (i > 1 && j > 1 && chA === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === chB) {
        const trans = dp[(i - 2) * cols + j - 2]! + cost;
        if (trans < val) val = trans;
      }

      dp[rowOff + j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }

  return dp[lenA * cols + lenB]!;
}
