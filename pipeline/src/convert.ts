import { randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, lstatSync, mkdirSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { DOC_UPLOAD_EXTS } from '@lernquest/shared';
import { codexJson } from './codex.ts';
import { config } from './config.ts';
import { PermanentUploadError } from './errors.ts';
import { FENCE, fill, template } from './generate.ts';
import { MAX_UPLOAD_CHARS, MIN_UPLOAD_CHARS, sanitizePromptData } from './prepare.ts';

export const MAX_DOCUMENT_PAGES = 300;
export const MAX_PAGE_IMAGES = 40;
const BLOCK_MAX_CHARS = 24_000;
const BLOCK_MAX_IMAGES = 8;
const SANDBOX_TIMEOUT_MS = 120_000;

const SANDBOX_CONVERT_PY = `
import json
import os
import re
import subprocess
import sys

src = sys.argv[1]
work = sys.argv[2]
ext = os.path.splitext(src)[1].lower()

def fail(code, detail="", **extra):
    out = {"ok": False, "code": code, "detail": detail}
    out.update(extra)
    with open(os.path.join(work, "result.json"), "w", encoding="utf-8") as f:
        json.dump(out, f)
    sys.exit(0)

pdf_path = src
if ext != ".pdf":
    try:
        r = subprocess.run(
            [
                "libreoffice", "--headless", "--nologo", "--nodefault", "--nofirststartwizard",
                "-env:UserInstallation=file:///tmp/lo_profile",
                "--convert-to", "pdf", "--outdir", work, src,
            ],
            capture_output=True, text=True, timeout=90
        )
    except subprocess.TimeoutExpired:
        fail("timeout", "LibreOffice timeout")
    pdf_path = os.path.join(work, "source.pdf")
    combined = (r.stdout or "") + "\\n" + (r.stderr or "")
    if r.returncode != 0 or not os.path.exists(pdf_path) or os.path.getsize(pdf_path) == 0:
        if re.search(r"password|encrypt|protected", combined, re.I):
            fail("encrypted", combined[-300:])
        fail("corrupt", combined[-300:])

info = subprocess.run(["pdfinfo", pdf_path], capture_output=True, text=True, timeout=20)
info_err = (info.stderr or "") + "\\n" + (info.stdout or "")
if info.returncode != 0:
    if re.search(r"incorrect password|encrypted", info_err, re.I):
        fail("encrypted", info_err[-300:])
    fail("corrupt", info_err[-300:])

m = re.search(r"^Pages:\\s+(\\d+)", info.stdout or "", re.M)
if not m:
    fail("corrupt", "Keine Seitenzahl gefunden")
pages = int(m.group(1))
if pages <= 0:
    fail("empty", "0 Seiten")
if pages > 300:
    fail("too_many_pages", f"{pages} Seiten", pages=pages)

txt = subprocess.run(["pdftotext", "-layout", pdf_path, "-"], capture_output=True, timeout=45)
if txt.returncode != 0:
    err = txt.stderr.decode("utf-8", "replace")
    if re.search(r"incorrect password|encrypted", err, re.I):
        fail("encrypted", err[-300:])
    fail("corrupt", err[-300:])

raw_text = txt.stdout.decode("utf-8", "replace")
parts = raw_text.split("\\f")
if len(parts) == pages + 1 and parts[-1] == "":
    page_texts = parts[:-1]
elif len(parts) == pages:
    page_texts = parts
else:
    page_texts = []
    for p in range(1, pages + 1):
        pr = subprocess.run(["pdftotext", "-layout", "-f", str(p), "-l", str(p), pdf_path, "-"], capture_output=True, timeout=15)
        page_texts.append(pr.stdout.decode("utf-8", "replace") if pr.returncode == 0 else "")

total_chars = sum(len(t) for t in page_texts)
if total_chars > 150000:
    fail("too_many_chars", f"{total_chars} Zeichen", pages=pages, chars=total_chars)

# Maximal 40 Seiten rendern, bevorzugt Seiten mit wenig Text
ranked = sorted(range(1, pages + 1), key=lambda p: (len("".join(page_texts[p - 1].split())), p))
selected = sorted(ranked[:min(pages, 40)])

image_pages = {}
if selected:
    ranges = []
    start = prev = selected[0]
    for p in selected[1:]:
        if p == prev + 1:
            prev = p
        else:
            ranges.append((start, prev))
            start = prev = p
    ranges.append((start, prev))
    for s, e in ranges:
        subprocess.run(
            ["pdftoppm", "-png", "-r", "110", "-f", str(s), "-l", str(e), pdf_path, os.path.join(work, "page")],
            capture_output=True, timeout=60
        )
    for fname in sorted(os.listdir(work)):
        pm = re.match(r"^page-(\\d+)\\.png$", fname)
        if pm:
            pnum = int(pm.group(1))
            if pnum in selected:
                image_pages[str(pnum)] = fname

non_ws = sum(len("".join(t.split())) for t in page_texts)
if non_ws == 0 and not image_pages:
    fail("empty", "Kein Text und keine Seitenbilder")

with open(os.path.join(work, "result.json"), "w", encoding="utf-8") as f:
    json.dump({
        "ok": True,
        "pages": pages,
        "totalChars": total_chars,
        "pageTexts": page_texts,
        "imagePages": image_pages,
    }, f)
`;

export type SandboxExtractionResult = {
  pages: number;
  totalChars: number;
  pageTexts: string[];
  /** Seitennummer (1-basiert) → absoluter Pfad zum PNG */
  imagePaths: Map<number, string>;
};

export type DocumentBlock = {
  startPage: number;
  endPage: number;
  pages: { page: number; text: string; imagePath?: string }[];
  images: string[];
};

/** Teilt Dokumentseiten in Blöcke (max. ca. 24.000 Zeichen und max. 8 Seitenbilder je Block). */
export function chunkDocumentPages(
  pageTexts: string[],
  imagePaths: Map<number, string>,
  maxChars = BLOCK_MAX_CHARS,
  maxImages = BLOCK_MAX_IMAGES,
): DocumentBlock[] {
  const blocks: DocumentBlock[] = [];
  let cur: DocumentBlock['pages'] = [];
  let curChars = 0;
  let curImages = 0;

  for (let i = 0; i < pageTexts.length; i++) {
    const page = i + 1;
    const text = pageTexts[i] ?? '';
    const imagePath = imagePaths.get(page);
    const addChars = text.length;
    const addImg = imagePath ? 1 : 0;

    if (cur.length > 0 && (curChars + addChars > maxChars || curImages + addImg > maxImages)) {
      blocks.push({
        startPage: cur[0]!.page,
        endPage: cur.at(-1)!.page,
        pages: cur,
        images: cur.map((p) => p.imagePath).filter((x): x is string => !!x),
      });
      cur = [];
      curChars = 0;
      curImages = 0;
    }
    cur.push({ page, text, imagePath });
    curChars += addChars;
    curImages += addImg;
  }
  if (cur.length > 0) {
    blocks.push({
      startPage: cur[0]!.page,
      endPage: cur.at(-1)!.page,
      pages: cur,
      images: cur.map((p) => p.imagePath).filter((x): x is string => !!x),
    });
  }
  return blocks;
}

/** Wählt max. 40 Seitennummern, bevorzugt Seiten mit wenig Nicht-Whitespace-Text. */
export function selectPagesForRendering(pageTexts: string[], maxPages = MAX_PAGE_IMAGES): number[] {
  const nonWs = (s: string) => s.replace(/\s+/g, '').length;
  return pageTexts
    .map((t, i) => ({ page: i + 1, len: nonWs(t) }))
    .sort((a, b) => a.len - b.len || a.page - b.page)
    .slice(0, Math.min(pageTexts.length, maxPages))
    .map((x) => x.page)
    .sort((a, b) => a - b);
}

function mapSandboxFailure(code: string, pages?: number, chars?: number): PermanentUploadError {
  switch (code) {
    case 'encrypted':
      return new PermanentUploadError('Die Datei ist passwortgeschützt oder verschlüsselt und kann nicht verarbeitet werden.');
    case 'empty':
      return new PermanentUploadError('Die Datei enthält keinen lesbaren Inhalt.');
    case 'too_many_pages':
      return new PermanentUploadError(`Das Dokument hat ${pages ?? 'über 300'} Seiten (maximal ${MAX_DOCUMENT_PAGES} Seiten erlaubt).`);
    case 'too_many_chars':
      return new PermanentUploadError(`Der Text des Dokuments überschreitet ${MAX_UPLOAD_CHARS.toLocaleString('de-DE')} Zeichen (${(chars ?? 0).toLocaleString('de-DE')} erkannt). Bitte teile es auf.`);
    case 'timeout':
      return new PermanentUploadError('Die Dokumentkonvertierung hat das Zeitlimit überschritten. Bitte teile die Datei in kleinere Abschnitte auf.');
    default:
      return new PermanentUploadError('Die Datei konnte nicht gelesen werden (beschädigt oder nicht unterstütztes Format).');
  }
}

/** Echte Datei (kein Symlink) unterhalb der Größengrenze? */
export function isRegularFile(path: string, maxBytes: number): boolean {
  try {
    const st = lstatSync(path);
    return st.isFile() && st.size <= maxBytes;
  } catch {
    return false;
  }
}

/** Führt Office→PDF + pdftotext + pdftoppm isoliert im Docker-Image `lq-sandbox` aus. */
export async function extractDocumentInSandbox(
  sourceFile: string,
  ext: string,
  workDir: string,
  checkCancelled?: () => void,
): Promise<SandboxExtractionResult> {
  const normalizedExt = ext.toLowerCase();
  if (!(DOC_UPLOAD_EXTS as readonly string[]).includes(normalizedExt)) {
    throw new PermanentUploadError(`Dateiformat ${normalizedExt || '(unbekannt)'} wird nicht unterstützt.`);
  }
  if (!existsSync(sourceFile)) {
    throw new PermanentUploadError('Die hochgeladene Datei wurde nicht gefunden.');
  }

  const sbxDir = join(workDir, 'sandbox');
  const inDir = join(sbxDir, 'in');
  const outDir = join(sbxDir, 'out');
  rmSync(sbxDir, { recursive: true, force: true });
  mkdirSync(inDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  chmodSync(sbxDir, 0o755);
  chmodSync(inDir, 0o755);
  chmodSync(outDir, 0o755);

  const inFile = join(inDir, `source${normalizedExt}`);
  const pyFile = join(inDir, 'convert.py');
  copyFileSync(sourceFile, inFile);
  writeFileSync(pyFile, SANDBOX_CONVERT_PY, 'utf8');
  chmodSync(inFile, 0o444);
  chmodSync(pyFile, 0o444);

  const containerName = `lq-conv-${randomBytes(6).toString('hex')}`;
  const args = [
    'run', '--rm',
    '--name', containerName,
    '--network', 'none',
    '--read-only',
    '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges',
    '--user', '1000:1000',
    '--memory=1536m',
    '--cpus=2',
    '--pids-limit=128',
    '--tmpfs', '/tmp:rw,noexec,nosuid,size=512m',
    '-v', `${inDir}:/in:ro`,
    '-v', `${outDir}:/work:rw`,
    '-w', '/work',
    config.sandboxImage,
    config.pythonBin, '-I', '/in/convert.py', `/in/source${normalizedExt}`, '/work',
  ];

  await new Promise<void>((resolve, reject) => {
    const child = spawn(config.dockerBin, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin', LANG: 'C.UTF-8' },
    });
    const stderrChunks: Buffer[] = [];
    child.stderr.on('data', (d: Buffer) => stderrChunks.push(d));
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      spawnSync(config.dockerBin, ['rm', '-f', containerName], { stdio: 'ignore' });
      child.kill('SIGTERM');
    }, SANDBOX_TIMEOUT_MS);

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Docker-Konvertierung fehlgeschlagen: ${err.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (timedOut) return reject(mapSandboxFailure('timeout'));
      if (code !== 0) {
        const stderr = Buffer.concat(stderrChunks).toString('utf8').trim();
        return reject(new Error(`Sandbox-Konvertierung Exit ${code}: ${stderr.slice(-300)}`));
      }
      resolve();
    });
  });

  checkCancelled?.();
  const resultFile = join(outDir, 'result.json');
  // Ausgabe des Containers ist nicht vertrauenswürdig: nur echte Dateien, keine Symlinks auf Host-Pfade
  if (!isRegularFile(resultFile, 20 * 1024 * 1024)) {
    throw new Error('Sandbox-Konvertierung lieferte kein Ergebnis');
  }

  const parsed = JSON.parse(readFileSync(resultFile, 'utf8')) as
    | { ok: false; code: string; detail?: string; pages?: number; chars?: number }
    | { ok: true; pages: number; totalChars: number; pageTexts: string[]; imagePages: Record<string, string> };

  if (!parsed.ok) {
    throw mapSandboxFailure(parsed.code, parsed.pages, parsed.chars);
  }
  if (parsed.pages > MAX_DOCUMENT_PAGES) {
    throw mapSandboxFailure('too_many_pages', parsed.pages);
  }
  if (parsed.totalChars > MAX_UPLOAD_CHARS) {
    throw mapSandboxFailure('too_many_chars', parsed.pages, parsed.totalChars);
  }

  const imagePaths = new Map<number, string>();
  for (const [pStr, fname] of Object.entries(parsed.imagePages)) {
    const p = Number(pStr);
    const full = join(outDir, fname);
    if (Number.isInteger(p) && p >= 1 && p <= parsed.pages && /^page-\d+\.png$/.test(fname) && isRegularFile(full, 30 * 1024 * 1024)) {
      imagePaths.set(p, full);
    }
  }
  return {
    pages: parsed.pages,
    totalChars: parsed.totalChars,
    pageTexts: parsed.pageTexts,
    imagePaths,
  };
}

/** Konvertiert ein Dokument (PDF/Office) im Docker-Container und strukturiert es blockweise per Codex in Markdown. */
export async function convertDocumentToMarkdown(opts: {
  sourceFile: string;
  filename: string;
  workDir: string;
  log: (msg: string) => void;
  checkCancelled?: () => void;
  onExtracted?: (pages: number, images: number) => void;
}): Promise<{ markdown: string; pages: number; tokens: number }> {
  const ext = extname(opts.filename).toLowerCase() || extname(opts.sourceFile).toLowerCase();
  opts.checkCancelled?.();
  opts.log(`  → Dokument-Konvertierung in lq-sandbox (${ext})`);
  const extracted = await extractDocumentInSandbox(opts.sourceFile, ext, opts.workDir, opts.checkCancelled);
  opts.onExtracted?.(extracted.pages, extracted.imagePaths.size);
  opts.log(`  ✓ Extrahiert: ${extracted.pages} Seite(n), ${extracted.totalChars} Zeichen, ${extracted.imagePaths.size} Seitenbilder`);

  const nonWsChars = extracted.pageTexts.reduce((n, t) => n + t.replace(/\s+/g, '').length, 0);
  if (nonWsChars < MIN_UPLOAD_CHARS && extracted.imagePaths.size === 0) {
    throw new PermanentUploadError('Die Datei enthält zu wenig Inhalt (mindestens ca. 400 Zeichen nötig).');
  }

  const blocks = chunkDocumentPages(extracted.pageTexts, extracted.imagePaths);
  const markdownBlocks: string[] = [];
  let tokens = 0;

  for (const [idx, block] of blocks.entries()) {
    opts.checkCancelled?.();
    let imgCounter = 0;
    const pagesData = block.pages
      .map((p) => {
        const imgTag = p.imagePath ? `\n[Seitenbild ${++imgCounter} beigefügt]\n` : '';
        const cleanText = sanitizePromptData(p.text.trimEnd());
        return `### Seite ${p.page}${imgTag}\n${FENCE}text\n${cleanText}\n${FENCE}`;
      })
      .join('\n\n');

    const prompt = fill(template('structure-markdown.md'), {
      FILE: opts.filename,
      BLOCK_INDEX: String(idx + 1),
      BLOCK_TOTAL: String(blocks.length),
      PAGES_RANGE: block.startPage === block.endPage ? `${block.startPage}` : `${block.startPage}–${block.endPage}`,
      IMAGES_INFO: block.images.length ? `${block.images.length} Seitenbild(er) beigefügt` : 'keine',
      PAGES_DATA: pagesData,
    });

    const res = await codexJson({
      prompt,
      effort: config.codexConvertEffort,
      workDir: opts.workDir,
      images: block.images,
      label: `convert-block-${idx + 1}`,
      log: opts.log,
      schema: config.markdownSchemaFile,
      untrusted: true,
    });
    tokens += res.tokens;
    const md = ((res.data as { markdown?: string })?.markdown ?? '').trim();
    if (md) markdownBlocks.push(md);
  }

  const markdown = markdownBlocks.join('\n\n').trim();
  if (markdown.length < MIN_UPLOAD_CHARS) {
    throw new PermanentUploadError('Die Datei enthält zu wenig verwertbaren Inhalt (mindestens ca. 400 Zeichen nötig).');
  }
  if (markdown.length > MAX_UPLOAD_CHARS) {
    throw new PermanentUploadError(`Der aufbereitete Inhalt überschreitet ${MAX_UPLOAD_CHARS.toLocaleString('de-DE')} Zeichen (${markdown.length.toLocaleString('de-DE')}). Bitte teile das Dokument auf.`);
  }
  return { markdown, pages: extracted.pages, tokens };
}
