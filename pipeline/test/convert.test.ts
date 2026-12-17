import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { config } from '../src/config.ts';
import { chunkDocumentPages, convertDocumentToMarkdown, extractDocumentInSandbox, selectPagesForRendering } from '../src/convert.ts';
import { PermanentUploadError } from '../src/errors.ts';

const tmp = mkdtempSync(join(tmpdir(), 'lq-convert-test-'));

afterAll(() => {
  rmSync(tmp, { recursive: true, force: true });
});

function buildMinimalDocx(targetPath: string, paragraphs: string[]) {
  const bodyXml = paragraphs
    .map((p) => `<w:p><w:r><w:t>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</w:t></w:r></w:p>`)
    .join('');
  const py = `
import zipfile, sys
with zipfile.ZipFile(sys.argv[1], 'w') as z:
    z.writestr('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
    z.writestr('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
    z.writestr('word/document.xml', '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + sys.argv[2] + '</w:body></w:document>')
`;
  execFileSync('python3', ['-c', py, targetPath, bodyXml]);
}

function buildMinimalPdf(targetPath: string, pageCount: number, opts: { textPerPage?: string; encrypted?: boolean } = {}) {
  const py = `
import sys
count = int(sys.argv[2])
text = sys.argv[3]
encrypted = sys.argv[4] == "1"

objs = []
# 1: Catalog, 2: Pages, 3: Font
kids = " ".join(f"{4 + i * 2} 0 R" for i in range(count))
objs.append("1 0 obj\\n<< /Type /Catalog /Pages 2 0 R >>\\nendobj\\n")
objs.append(f"2 0 obj\\n<< /Type /Pages /Count {count} /Kids [{kids}] >>\\nendobj\\n")
objs.append("3 0 obj\\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\\nendobj\\n")
for i in range(count):
    page_id = 4 + i * 2
    cont_id = 5 + i * 2
    chunks = [text[j:j+80] for j in range(0, max(len(text), 1), 80)]
    ops = ["BT /F1 8 Tf 36 760 Td"]
    for idx, ch in enumerate(chunks[:80]):
        safe = ch.replace("\\\\", "\\\\\\\\").replace("(", "\\\\(").replace(")", "\\\\)")
        ops.append(f"({safe}) Tj 0 -9 Td")
    ops.append("ET")
    stream = "\\n".join(ops)
    objs.append(f"{page_id} 0 obj\\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {cont_id} 0 R >>\\nendobj\\n")
    objs.append(f"{cont_id} 0 obj\\n<< /Length {len(stream)} >>\\nstream\\n{stream}\\nendstream\\nendobj\\n")
if encrypted:
    enc_id = 4 + count * 2
    objs.append(f"{enc_id} 0 obj\\n<< /Filter /Standard /V 1 /R 2 /O (abc) /U (def) /P -4 >>\\nendobj\\n")

pdf = "%PDF-1.4\\n"
offsets = [0]
for o in objs:
    offsets.append(len(pdf.encode("latin1")))
    pdf += o
xref_pos = len(pdf.encode("latin1"))
pdf += f"xref\\n0 {len(objs)+1}\\n0000000000 65535 f \\n"
for off in offsets[1:]:
    pdf += f"{off:010d} 00000 n \\n"
enc_entry = f" /Encrypt {4 + count * 2} 0 R" if encrypted else ""
pdf += f"trailer\\n<< /Size {len(objs)+1} /Root 1 0 R{enc_entry} >>\\nstartxref\\n{xref_pos}\\n%%EOF\\n"
with open(sys.argv[1], "wb") as f:
    f.write(pdf.encode("latin1"))
`;
  execFileSync('python3', ['-c', py, targetPath, String(pageCount), opts.textPerPage ?? '', opts.encrypted ? '1' : '0']);
}

describe('document conversion helpers and lq-sandbox', () => {
  it('prioritizes pages with little text and caps at 40 pages', () => {
    const pages = Array.from({ length: 60 }, (_, i) => (i === 5 || i === 45 ? 'short' : 'x'.repeat(200 + i)));
    const selected = selectPagesForRendering(pages, 40);
    expect(selected).toHaveLength(40);
    expect(selected).toContain(6);
    expect(selected).toContain(46);
    expect(selected).toEqual([...selected].sort((a, b) => a - b));
  });

  it('chunks pages into blocks respecting char and image limits', () => {
    const pageTexts = ['a'.repeat(15_000), 'b'.repeat(15_000), 'c'.repeat(5_000)];
    const imgs = new Map<number, string>([[1, '/tmp/1.png'], [2, '/tmp/2.png'], [3, '/tmp/3.png']]);
    const blocks = chunkDocumentPages(pageTexts, imgs, 24_000, 8);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]!.startPage).toBe(1);
    expect(blocks[0]!.endPage).toBe(1);
    expect(blocks[1]!.startPage).toBe(2);
    expect(blocks[1]!.endPage).toBe(3);
  });

  it('converts a real docx in Docker lq-sandbox and runs blockwise Codex structuring', async () => {
    const docx = join(tmp, 'sample.docx');
    const longText = 'Vertragsrecht Grundlagen: Ein Kaufvertrag kommt durch Angebot und Annahme nach § 433 BGB zustande. '.repeat(8);
    buildMinimalDocx(docx, ['Kapitel 1: Kaufvertrag', longText]);

    const workDir = join(tmp, 'work-docx');
    mkdirSync(workDir, { recursive: true });
    const extracted = await extractDocumentInSandbox(docx, '.docx', workDir);
    expect(extracted.pages).toBe(1);
    expect(extracted.pageTexts[0]).toContain('Kaufvertrag');
    expect(extracted.imagePaths.size).toBe(1);
    expect(existsSync(extracted.imagePaths.get(1)!)).toBe(true);

    const fakeCodex = join(tmp, 'fake-codex-md');
    writeFileSync(
      fakeCodex,
      `#!/usr/bin/env node
const fs = require('fs');
const a = process.argv;
const out = a[a.indexOf('-o') + 1];
console.log('tokens used\\n321');
fs.writeFileSync(out, JSON.stringify({ markdown: '# Kapitel 1: Kaufvertrag\\n\\n' + ${JSON.stringify(longText)} }));
`,
    );
    chmodSync(fakeCodex, 0o755);
    const prevCodex = config.codexBin;
    config.codexBin = fakeCodex;
    try {
      const conv = await convertDocumentToMarkdown({
        sourceFile: docx,
        filename: 'sample.docx',
        workDir: join(tmp, 'work-docx-2'),
        log: () => {},
      });
      expect(conv.pages).toBe(1);
      expect(conv.tokens).toBe(321);
      expect(conv.markdown).toContain('# Kapitel 1: Kaufvertrag');
    } finally {
      config.codexBin = prevCodex;
    }
  }, 60_000);

  it('rejects corrupt, encrypted, >300-page, and >150k-char documents with PermanentUploadError', async () => {
    const corrupt = join(tmp, 'corrupt.pdf');
    writeFileSync(corrupt, 'not a pdf at all');
    await expect(extractDocumentInSandbox(corrupt, '.pdf', join(tmp, 'w-corrupt'))).rejects.toThrow(PermanentUploadError);

    const tooManyPages = join(tmp, 'many-pages.pdf');
    buildMinimalPdf(tooManyPages, 301, { textPerPage: 'Seite' });
    await expect(extractDocumentInSandbox(tooManyPages, '.pdf', join(tmp, 'w-pages'))).rejects.toThrow(/300 Seiten/);

    const tooManyChars = join(tmp, 'many-chars.pdf');
    buildMinimalPdf(tooManyChars, 30, { textPerPage: 'A'.repeat(6_000) });
    await expect(extractDocumentInSandbox(tooManyChars, '.pdf', join(tmp, 'w-chars'))).rejects.toThrow(/150\.000 Zeichen/);

    const encrypted = join(tmp, 'encrypted.pdf');
    buildMinimalPdf(encrypted, 1, { textPerPage: 'Geheim', encrypted: true });
    await expect(extractDocumentInSandbox(encrypted, '.pdf', join(tmp, 'w-enc'))).rejects.toThrow(/passwortgeschützt|verschlüsselt/i);
  }, 60_000);
});
