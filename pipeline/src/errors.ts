/** Fehler bei der Upload-Verarbeitung, der direkt mit nutzertauglicher Meldung fehlschlagen soll (kein Auto-Retry). */
export class PermanentUploadError extends Error {
  readonly userMessage: string;
  constructor(userMessage: string, internalDetail?: string) {
    super(internalDetail ?? userMessage);
    this.name = 'PermanentUploadError';
    this.userMessage = userMessage;
  }
}

/** Upload, Fach oder Konto wurde während des Laufs gelöscht. */
export class UploadCancelledError extends Error {
  constructor(uploadId: string) {
    super(`Upload ${uploadId} wurde während der Verarbeitung gelöscht`);
    this.name = 'UploadCancelledError';
  }
}
