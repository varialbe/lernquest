import { beforeEach, describe, expect, it } from 'vitest';
import { UPLOAD_LIMITS, type UploadDto } from '@lernquest/shared';
import {
  buildInviteUrl,
  classifyUploadFile,
  clearPendingJoinToken,
  consumePendingJoinToken,
  fileExtension,
  formatFileSize,
  hasActiveUpload,
  isSupportedExtension,
  isUploadRunning,
  peekPendingJoinToken,
  remainingUploadsToday,
  savePendingJoinToken,
  sortUploads,
} from '../src/features/engine/engineModel.ts';

function makeUpload(overrides: Partial<UploadDto> = {}): UploadDto {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    spaceId: 'space-1',
    moduleId: 'XKQPWMNB',
    filename: 'vorlesung-01.md',
    kind: 'text',
    size: 4096,
    rightsConfirmedAt: 1700000000000,
    status: 'done',
    progress: 100,
    unitId: 'xkqpwmnb-01',
    error: null,
    attempts: 1,
    notBefore: null,
    startedAt: 1700000001000,
    finishedAt: 1700000050000,
    createdAt: 1700000000000,
    ...overrides,
  };
}

describe('engineModel', () => {
  it('detects extensions and validates text vs document files', () => {
    expect(fileExtension('VL01_Intro.MD')).toBe('.md');
    expect(fileExtension('notes')).toBe('');
    expect(isSupportedExtension('slides.PPTX')).toBe(true);
    expect(isSupportedExtension('archive.zip')).toBe(false);

    expect(classifyUploadFile({ name: 'notes.md', size: 1200 })).toEqual({ ok: true, kind: 'text', ext: '.md' });
    expect(classifyUploadFile({ name: 'slides.pdf', size: 5 * 1024 * 1024 })).toEqual({ ok: true, kind: 'document', ext: '.pdf' });
    expect(classifyUploadFile({ name: 'empty.txt', size: 0 })).toEqual({ ok: false, reason: 'empty_file', ext: '.txt', kind: 'text' });
    expect(classifyUploadFile({ name: 'huge.txt', size: UPLOAD_LIMITS.textMaxBytes + 1 })).toEqual({
      ok: false,
      reason: 'too_large',
      ext: '.txt',
      maxBytes: UPLOAD_LIMITS.textMaxBytes,
      kind: 'text',
    });
    expect(classifyUploadFile({ name: 'huge.pdf', size: UPLOAD_LIMITS.docMaxBytes + 1 })).toEqual({
      ok: false,
      reason: 'too_large',
      ext: '.pdf',
      maxBytes: UPLOAD_LIMITS.docMaxBytes,
      kind: 'document',
    });
    expect(classifyUploadFile({ name: 'script.py', size: 200 })).toEqual({ ok: false, reason: 'unsupported_ext', ext: '.py' });
  });

  it('formats sizes and computes remaining daily quota', () => {
    expect(formatFileSize(512, 'de')).toBe('512 B');
    expect(formatFileSize(2048, 'de')).toBe('2 KB');
    expect(formatFileSize(2.5 * 1024 * 1024, 'en')).toBe('2.5 MB');

    expect(remainingUploadsToday({ canUpload: true, uploadLimit: 3, uploadsToday: 1, reason: null })).toBe(2);
    expect(remainingUploadsToday({ canUpload: true, uploadLimit: 3, uploadsToday: 5, reason: 'limit' })).toBe(0);
    expect(remainingUploadsToday({ canUpload: true, uploadLimit: null, uploadsToday: 10, reason: null })).toBeNull();
  });

  it('identifies active uploads and sorts running items first then newest', () => {
    expect(isUploadRunning('queued')).toBe(true);
    expect(isUploadRunning('generating')).toBe(true);
    expect(isUploadRunning('done')).toBe(false);
    expect(isUploadRunning('failed')).toBe(false);

    const oldDone = makeUpload({ id: 'a', status: 'done', createdAt: 100 });
    const newDone = makeUpload({ id: 'b', status: 'done', createdAt: 300 });
    const active = makeUpload({ id: 'c', status: 'checking', createdAt: 200 });

    expect(hasActiveUpload([oldDone, newDone])).toBe(false);
    expect(hasActiveUpload([oldDone, active])).toBe(true);
    expect(sortUploads([oldDone, newDone, active]).map((u) => u.id)).toEqual(['c', 'b', 'a']);
  });

  it('builds invite URLs cleanly', () => {
    expect(buildInviteUrl('tok_123', 'https://dev.lernquest.app/')).toBe('https://dev.lernquest.app/join/tok_123');
  });

  describe('pending join token sessionStorage', () => {
    const store = new Map<string, string>();
    beforeEach(() => {
      store.clear();
      (globalThis as { sessionStorage?: Storage }).sessionStorage = {
        get length() {
          return store.size;
        },
        clear: () => store.clear(),
        getItem: (k: string) => store.get(k) ?? null,
        key: (i: number) => [...store.keys()][i] ?? null,
        removeItem: (k: string) => {
          store.delete(k);
        },
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      };
    });

    it('saves, peeks, consumes and clears pending join tokens', () => {
      expect(peekPendingJoinToken()).toBeNull();
      savePendingJoinToken('  abc-123  ');
      expect(peekPendingJoinToken()).toBe('abc-123');
      expect(consumePendingJoinToken()).toBe('abc-123');
      expect(peekPendingJoinToken()).toBeNull();
      savePendingJoinToken('xyz');
      clearPendingJoinToken();
      expect(peekPendingJoinToken()).toBeNull();
    });
  });
});
