import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import sharp from 'sharp';
import { PermanentUploadError } from './errors.ts';
import { decideImages, linkedNotes, parseNote, renderForPrompt, type Heading, type Vault } from './obsidian.ts';

export type Prepared = {
  /** aufbereiteter Notiztext für den Prompt */
  text: string;
  headings: Heading[];
  /** Bilder (PNG/JPG/WebP), die an codex -i gehen */
  images: string[];
  tags: string[];
  topic: string | null;
  /** aufgelöste verlinkte Notizen (Repo-Pfade) – Kanten im Konzeptgraph */
  links: string[];
  linked: { path: string; title: string; excerpt: string }[];
  /** Hinweise für den Report (ignorierte/fehlende Bilder, unaufgelöste Links) */
  notes: string[];
  stats: { chars: number; mermaid: number; callouts: number; math: number; images: number };
};

export const MIN_UPLOAD_CHARS = 400;
export const MAX_UPLOAD_CHARS = 150_000;

/** Verhindert Ausbrüche aus <LEARNING_MATERIAL> oder ````-Codefences im Prompt. */
export function sanitizePromptData(text: string): string {
  return text
    .replace(/<\/?LEARNING_MATERIAL>/gi, (m) => `[${m.slice(1, -1)}]`)
    .replace(/`{4,}/g, (m) => '`'.repeat(3) + ' ');
}

export type QuestionTargets = {
  perLevel: number;
  minPerLevel: number;
  bonus: number;
  minBonus: number;
  minEstimates: number;
};

/** Koppelt die Zielzahl der Fragen an den Textumfang; kurze Texte erhalten 4–6 Fragen ohne Auffüllen. */
export function questionTargetsForLength(chars: number, isUpload = true): QuestionTargets {
  if (!isUpload) return { perLevel: 11, minPerLevel: 8, bonus: 10, minBonus: 8, minEstimates: 2 };
  if (chars < 2_500) return { perLevel: 4, minPerLevel: 4, bonus: 5, minBonus: 4, minEstimates: 1 };
  if (chars < 6_000) return { perLevel: 6, minPerLevel: 4, bonus: 6, minBonus: 4, minEstimates: 2 };
  if (chars < 12_000) return { perLevel: 8, minPerLevel: 4, bonus: 8, minBonus: 4, minEstimates: 2 };
  return { perLevel: 11, minPerLevel: 4, bonus: 10, minBonus: 4, minEstimates: 3 };
}

/**
 * Bereitet hochgeladenes Markdown/Text OHNE Vault auf:
 * - keine Dateisystem-Links auflösen
 * - lokale eingebettete Bilder ignorieren
 * - klare Fehlermeldung bei < 400 oder > 150.000 Zeichen statt stillem Abschneiden
 */
export function prepareUploadedMarkdown(
  rawText: string,
  opts: { minChars?: number; maxChars?: number } = {},
): Prepared {
  const minChars = opts.minChars ?? MIN_UPLOAD_CHARS;
  const maxChars = opts.maxChars ?? MAX_UPLOAD_CHARS;
  if (rawText.includes('\0')) {
    throw new PermanentUploadError('Die Datei enthält ungültige Binärdaten und konnte nicht als Text gelesen werden.');
  }
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (normalized.trim().length < minChars) {
    throw new PermanentUploadError('Die Datei enthält zu wenig Inhalt (mindestens ca. 400 Zeichen nötig).');
  }
  if (normalized.length > maxChars) {
    throw new PermanentUploadError(`Die Datei ist zu lang (${normalized.length.toLocaleString('de-DE')} Zeichen, maximal ${maxChars.toLocaleString('de-DE')} Zeichen erlaubt). Bitte teile sie auf.`);
  }

  const note = parseNote(normalized);
  const notes: string[] = [];
  let text = note.body;
  for (const e of note.embeds) {
    if (e.kind === 'image') {
      notes.push(`Lokales Bild ignoriert: ${e.target}`);
      text = text.replace(e.raw, e.alt ? `[Bild ignoriert: ${e.alt}]` : '[Bild ignoriert]');
    } else if (e.kind === 'note') {
      notes.push(`Eingebettete Notiz ignoriert: ${e.target}`);
      text = text.replace(e.raw, `[Verweis: ${e.target}]`);
    }
  }
  for (const l of note.wikilinks) {
    text = text.replace(l.raw, l.alias ?? l.target);
  }
  text = sanitizePromptData(text).trim();
  if (text.length < minChars) {
    throw new PermanentUploadError('Die Datei enthält zu wenig verwertbaren Inhalt (mindestens ca. 400 Zeichen nötig).');
  }
  if (text.length > maxChars) {
    throw new PermanentUploadError(`Die Datei ist zu lang (${text.length.toLocaleString('de-DE')} Zeichen, maximal ${maxChars.toLocaleString('de-DE')} Zeichen erlaubt). Bitte teile sie auf.`);
  }

  const fm = note.frontmatter;
  const tags = Array.isArray(fm.tags) ? fm.tags.map(String) : typeof fm.tags === 'string' ? fm.tags.split(/[,\s]+/).filter(Boolean) : [];
  return {
    text,
    headings: note.headings,
    images: [],
    tags: tags.slice(0, 30),
    topic: typeof fm.topic === 'string' ? fm.topic : null,
    links: [],
    linked: [],
    notes,
    stats: {
      chars: text.length,
      mermaid: note.mermaid.length,
      callouts: note.callouts.length,
      math: note.math.inline + note.math.block,
      images: 0,
    },
  };
}

const MAX_CHARS = 150_000;

/** Nur Obsidian-Markdown (*.md) gilt als Vorlesungsdatei. */
export const isLectureNote = (path: string) => extname(path).toLowerCase() === '.md' && !path.split('/').some((seg) => seg.startsWith('.'));

export async function prepareNote(vault: Vault, file: string, workDir: string): Promise<Prepared> {
  mkdirSync(workDir, { recursive: true });
  const note = parseNote(readFileSync(join(vault.root, file), 'utf8'));
  const decisions = decideImages(vault, file, note);
  const images: string[] = [];
  const notes: string[] = [];
  for (const [i, d] of decisions.entries()) {
    if (!d.use || !d.path) {
      notes.push(`Bild ignoriert (${d.reason}): ${d.target}`);
      continue;
    }
    const src = join(vault.root, d.path);
    const ext = extname(d.path).toLowerCase();
    const out = join(workDir, `image-${i + 1}${ext === '.svg' || ext === '.gif' || ext === '.bmp' ? '.png' : ext}`);
    try {
      if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) copyFileSync(src, out);
      else await sharp(src, { density: 144 }).flatten({ background: '#ffffff' }).png().toFile(out);
      images.push(out);
    } catch (e) {
      d.use = false;
      notes.push(`Bild ignoriert (nicht lesbar: ${(e as Error).message}): ${d.target}`);
    }
  }
  const { notes: linked, links, unresolved } = linkedNotes(vault, file, note);
  for (const u of unresolved) notes.push(`Wikilink nicht auflösbar: [[${u}]]`);

  const fm = note.frontmatter;
  const tags = Array.isArray(fm.tags) ? fm.tags.map(String) : typeof fm.tags === 'string' ? fm.tags.split(/[,\s]+/).filter(Boolean) : [];
  const text = renderForPrompt(note, decisions).slice(0, MAX_CHARS);
  return {
    text,
    headings: note.headings,
    images,
    tags,
    topic: typeof fm.topic === 'string' ? fm.topic : null,
    links,
    linked,
    notes,
    stats: {
      chars: text.length,
      mermaid: note.mermaid.length,
      callouts: note.callouts.length,
      math: note.math.inline + note.math.block,
      images: images.length,
    },
  };
}
