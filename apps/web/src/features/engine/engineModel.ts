import {
  ALL_UPLOAD_EXTS,
  DOC_UPLOAD_EXTS,
  TEXT_UPLOAD_EXTS,
  UPLOAD_LIMITS,
  type EngineStatus,
  type UploadDto,
  type UploadKind,
  type UploadStatus,
} from '@lernquest/shared';

export const PENDING_JOIN_KEY = 'lq.pendingJoin';

export type FileValidationResult =
  | { ok: true; kind: UploadKind; ext: string }
  | { ok: false; reason: 'unsupported_ext' | 'empty_file' | 'too_large'; ext: string; maxBytes?: number; kind?: UploadKind };

/** Ermittelt die kleingeschriebene Dateiendung inkl. Punkt (z. B. '.md'). */
export function fileExtension(filename: string): string {
  const base = filename.trim().split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return '';
  return base.slice(dot).toLowerCase();
}

/** Prüft Format und Größenlimit einer hochzuladenden Datei. */
export function classifyUploadFile(file: { name: string; size: number }): FileValidationResult {
  const ext = fileExtension(file.name);
  const isText = (TEXT_UPLOAD_EXTS as readonly string[]).includes(ext);
  const isDoc = (DOC_UPLOAD_EXTS as readonly string[]).includes(ext);
  if (!isText && !isDoc) {
    return { ok: false, reason: 'unsupported_ext', ext };
  }
  const kind: UploadKind = isText ? 'text' : 'document';
  const maxBytes = isText ? UPLOAD_LIMITS.textMaxBytes : UPLOAD_LIMITS.docMaxBytes;
  if (file.size <= 0) {
    return { ok: false, reason: 'empty_file', ext, kind };
  }
  if (file.size > maxBytes) {
    return { ok: false, reason: 'too_large', ext, maxBytes, kind };
  }
  return { ok: true, kind, ext };
}

export function isSupportedExtension(filename: string): boolean {
  return (ALL_UPLOAD_EXTS as readonly string[]).includes(fileExtension(filename));
}

export function formatFileSize(bytes: number, locale: 'de' | 'en'): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  const mb = kb / 1024;
  return `${new Intl.NumberFormat(locale === 'de' ? 'de-DE' : 'en-US', { maximumFractionDigits: 1 }).format(mb)} MB`;
}

export function isUploadRunning(status: UploadStatus): boolean {
  return status !== 'done' && status !== 'failed';
}

export function hasActiveUpload(uploads: readonly Pick<UploadDto, 'status'>[]): boolean {
  return uploads.some((u) => isUploadRunning(u.status));
}

export function remainingUploadsToday(engine: EngineStatus | undefined): number | null {
  if (!engine || engine.uploadLimit === null) return null;
  return Math.max(0, engine.uploadLimit - engine.uploadsToday);
}

/** Sortiert laufende Uploads nach Aktualität oben, ansonsten neueste zuerst. */
export function sortUploads(uploads: readonly UploadDto[]): UploadDto[] {
  return [...uploads].sort((a, b) => {
    const aActive = isUploadRunning(a.status) ? 1 : 0;
    const bActive = isUploadRunning(b.status) ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;
    return b.createdAt - a.createdAt;
  });
}

export function buildInviteUrl(token: string, origin: string): string {
  const cleanOrigin = origin.replace(/\/$/, '');
  return `${cleanOrigin}/join/${encodeURIComponent(token)}`;
}

export function savePendingJoinToken(token: string): void {
  const clean = token.trim();
  if (!clean) return;
  try {
    sessionStorage.setItem(PENDING_JOIN_KEY, clean);
  } catch {
    /* sessionStorage im privaten Modus ggf. gesperrt */
  }
}

export function peekPendingJoinToken(): string | null {
  try {
    const raw = sessionStorage.getItem(PENDING_JOIN_KEY)?.trim();
    return raw || null;
  } catch {
    return null;
  }
}

export function consumePendingJoinToken(): string | null {
  const token = peekPendingJoinToken();
  clearPendingJoinToken();
  return token;
}

export function clearPendingJoinToken(): void {
  try {
    sessionStorage.removeItem(PENDING_JOIN_KEY);
  } catch {
    /* ignorieren */
  }
}
