import { ALL_UPLOAD_EXTS, UPLOAD_LIMITS, type EngineStatus, type SpaceModuleDto, type UploadKind } from '@lernquest/shared';
import { useCallback, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { Button, Card, IconButton, Pill, ProgressBar } from '../../components/ui.tsx';
import { useEngineT } from '../../i18n/features/engine.ts';
import { useLocale } from '../../i18n/index.tsx';
import { apiUpload } from '../../lib/api.ts';
import { EngineIcon } from './EngineIcons.tsx';
import { classifyUploadFile, formatFileSize, remainingUploadsToday } from './engineModel.ts';

type QueuedFile = {
  localId: string;
  file: File;
  kind: UploadKind;
  ext: string;
  status: 'pending' | 'uploading' | 'error';
  progress: number;
  error?: string;
};

export function UploadDropzone({
  selectedModule,
  engine,
  hasAnyModules,
  onFlash,
  onUploaded,
}: {
  selectedModule: SpaceModuleDto | null;
  engine: EngineStatus;
  hasAnyModules: boolean;
  onFlash: (msg: string, kind?: 'info' | 'error' | 'success') => void;
  onUploaded: () => Promise<void> | void;
}) {
  const t = useEngineT();
  const { locale } = useLocale();
  const inputRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState(false);
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [rightsChecked, setRightsChecked] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const uploadingRef = useRef(false);

  const remaining = remainingUploadsToday(engine);

  const runQueue = useCallback(
    async (itemsToSend: QueuedFile[], targetMod: SpaceModuleDto) => {
      if (uploadingRef.current || itemsToSend.length === 0) return;
      uploadingRef.current = true;
      setUploading(true);
      let uploadedCount = 0;

      for (const item of itemsToSend) {
        setQueue((prev) =>
          prev.map((q) => (q.localId === item.localId ? { ...q, status: 'uploading', progress: 0, error: undefined } : q)),
        );

        const fd = new FormData();
        // Reihenfolge gemäß Multipart-Vertrag: moduleId, rights, danach file
        fd.append('moduleId', targetMod.id);
        fd.append('rights', 'true');
        fd.append('file', item.file);

        try {
          await apiUpload('/api/uploads', fd, {
            onProgress: (pct) => {
              setQueue((prev) => prev.map((q) => (q.localId === item.localId ? { ...q, progress: pct } : q)));
            },
          });
          uploadedCount++;
          setQueue((prev) => prev.filter((q) => q.localId !== item.localId));
          await onUploaded();
        } catch (err) {
          const msg = (err as Error).message;
          setQueue((prev) =>
            prev.map((q) => (q.localId === item.localId ? { ...q, status: 'error', progress: 0, error: msg } : q)),
          );
          if ((err as { code?: string }).code === 'limit_reached') {
            onFlash(msg, 'error');
            break;
          }
        }
      }

      uploadingRef.current = false;
      setUploading(false);
      if (uploadedCount > 0) {
        setRightsChecked(false);
        onFlash(t('Datei hochgeladen'), 'success');
      }
    },
    [onFlash, onUploaded, t],
  );

  const addFiles = useCallback(
    (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      const errors: string[] = [];
      const accepted: QueuedFile[] = [];
      const currentPendingCount = queue.length;

      for (const file of incoming) {
        const check = classifyUploadFile(file);
        if (!check.ok) {
          if (check.reason === 'unsupported_ext') {
            errors.push(
              t('„{name}“ wird nicht unterstützt. Erlaubt sind .md, .txt sowie PDF, DOC/DOCX, ODT, RTF und PPT/PPTX/ODP.', {
                name: file.name,
              }),
            );
          } else if (check.reason === 'empty_file') {
            errors.push(t('„{name}“ ist leer.', { name: file.name }));
          } else {
            const limitLabel = formatFileSize(check.maxBytes ?? UPLOAD_LIMITS.docMaxBytes, locale);
            errors.push(t('„{name}“ ist zu groß (max. {limit}).', { name: file.name, limit: limitLabel }));
          }
          continue;
        }
        if (remaining !== null && currentPendingCount + accepted.length >= remaining) {
          errors.push(t('Nicht genügend Kontingent für alle ausgewählten Dateien.'));
          break;
        }
        accepted.push({
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          kind: check.kind,
          ext: check.ext,
          status: 'pending',
          progress: 0,
        });
      }

      setValidationErrors(errors);
      if (accepted.length === 0) return;

      const nextQueue = [...queue, ...accepted];
      const hasDocInQueue = nextQueue.some((item) => item.kind === 'document');
      setQueue(nextQueue);

      // Reine Textdateien starten direkt, sofern ein Fach gewählt ist und keine Dokumente auf Bestätigung warten
      if (!hasDocInQueue && selectedModule && !uploadingRef.current) {
        void runQueue(nextQueue, selectedModule);
      }
    },
    [locale, queue, remaining, runQueue, selectedModule, t],
  );

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  };

  const onFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) addFiles(e.target.files);
    e.target.value = '';
  };

  const removeFromQueue = (localId: string) => {
    setQueue((prev) => prev.filter((item) => item.localId !== localId));
  };

  const hasDocuments = queue.some((item) => item.kind === 'document');
  const canStartManual = Boolean(selectedModule) && queue.length > 0 && !uploading && (!hasDocuments || rightsChecked);

  if (!engine.canUpload && engine.reason === 'no_invite') {
    return (
      <Card>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-line bg-surface-2 text-muted">
            <Icon name="lock" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold text-ink">{t('Eigene Uploads sind nicht freigeschaltet')}</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              {t('Eigene Dateien kannst du nur hochladen, wenn du dich mit einem gültigen Einladungscode registriert hast. Nachträglich lässt sich das leider nicht freischalten.')}
            </p>
            <p className="mt-2 text-sm leading-6 text-muted">
              {t('Du kannst aber jederzeit über einen Einladungslink einem Wissensbereich beitreten und dort mitlernen.')}
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link
                href="/bereich"
                className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-primary bg-primary px-4 text-sm font-semibold text-on-primary transition-[filter] hover:brightness-105"
              >
                {t('Zum Wissensbereich')}
                <Icon name="arrowRight" size={16} />
              </Link>
              {hasAnyModules && (
                <Link
                  href="/lernpfad"
                  className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-2"
                >
                  {t('Zum Lernpfad')}
                </Link>
              )}
            </div>
          </div>
        </div>
      </Card>
    );
  }

  if (!engine.canUpload && engine.reason === 'limit') {
    return (
      <Card>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-warning/30 bg-warning-soft text-warning-text">
            <Icon name="clock" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold text-ink">{t('Tageslimit erreicht')}</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              {t('Du hast heute bereits {limit} Dateien hochgeladen. Morgen ab Mitternacht kannst du wieder neuen Stoff hochladen.', {
                limit: engine.uploadLimit ?? 3,
              })}
            </p>
            <p className="mt-1.5 text-sm text-muted">
              {t('Fehlgeschlagene Dateien kannst du trotzdem erneut versuchen, ohne dass es auf dein Tageslimit zählt.')}
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <section aria-labelledby="engine-upload-heading">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <EngineIcon name="upload" size={18} className="text-primary-text" />
            <h2 id="engine-upload-heading" className="font-display text-lg font-bold text-ink">
              {t('2. Dateien hochladen')}
            </h2>
          </div>
          <Pill tone="success">{t('.md und .txt empfohlen')}</Pill>
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ALL_UPLOAD_EXTS.join(',')}
          onChange={onFileInputChange}
          className="sr-only"
          aria-label={t('Dateien auswählen')}
        />

        <div
          role="button"
          tabIndex={0}
          aria-label={t('Dateien hierher ziehen oder antippen')}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={onDrop}
          className={`mt-3 flex min-h-[164px] cursor-pointer flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-5 py-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            dragging ? 'border-primary bg-primary-soft/60' : 'border-line-strong bg-surface-2/40 hover:border-primary/60 hover:bg-surface-2'
          }`}
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-line bg-surface text-primary-text">
            <EngineIcon name="upload" size={22} />
          </span>
          <p className="mt-3 font-display text-base font-semibold text-ink">
            {t('Dateien hierher ziehen oder antippen')}
          </p>
          <p className="mt-1 max-w-lg text-sm text-muted">
            {t('Auch PDF, DOC, DOCX, ODT, RTF, PPT, PPTX, ODP werden unterstützt (Text bis 1 MB, Dokumente bis 20 MB).')}
          </p>
          <p className="mt-1 text-xs text-muted">{t('Du kannst mehrere Dateien nacheinander auswählen.')}</p>
        </div>

        {validationErrors.length > 0 && (
          <div role="alert" className="mt-3 space-y-1 rounded-[12px] border border-error/30 bg-error-soft px-3.5 py-2.5 text-sm text-error-text">
            {validationErrors.map((err, idx) => (
              <p key={idx}>{err}</p>
            ))}
          </div>
        )}

        {queue.length > 0 && (
          <div className="mt-4 space-y-3 rounded-[14px] border border-line bg-surface-2/60 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">
                {hasDocuments ? t('Wartende Dokumente') : t('Wartende Dateien')}
              </h3>
              {!selectedModule && (
                <span className="text-xs font-medium text-warning-text">
                  {t('Bitte wähle zuerst ein Fach aus oder lege eines an.')}
                </span>
              )}
            </div>

            <div className="space-y-2">
              {queue.map((item) => (
                <div key={item.localId} className="rounded-[12px] border border-line bg-surface px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EngineIcon name="file" size={16} className="shrink-0 text-muted" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{item.file.name}</p>
                        <p className="text-xs text-muted">
                          {item.kind === 'document' ? t('Dokument') : t('Text')} · {formatFileSize(item.file.size, locale)}
                        </p>
                      </div>
                    </div>
                    {item.status !== 'uploading' && (
                      <IconButton label={t('Aus Liste entfernen')} size="sm" onClick={() => removeFromQueue(item.localId)}>
                        <Icon name="x" size={14} />
                      </IconButton>
                    )}
                  </div>
                  {item.status === 'uploading' && (
                    <div className="mt-2 space-y-1">
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span>{t('Wird hochgeladen … {pct} %', { pct: item.progress })}</span>
                      </div>
                      <ProgressBar value={item.progress / 100} height={6} color="var(--c-primary)" />
                    </div>
                  )}
                  {item.status === 'error' && item.error && (
                    <p className="mt-1.5 text-xs font-medium text-error-text">{item.error}</p>
                  )}
                </div>
              ))}
            </div>

            {hasDocuments && (
              <div className="space-y-3 rounded-[12px] border border-warning/30 bg-warning-soft p-3 text-sm text-ink">
                <div className="flex items-start gap-2">
                  <Icon name="alert" size={18} className="mt-0.5 shrink-0 text-warning-text" />
                  <p className="leading-5">
                    {t('Hinweis zu Dokumenten: Die Umwandlung dauert länger und die Qualität der Fragen kann niedriger sein als bei .md oder .txt.')}
                  </p>
                </div>
                <label className="flex cursor-pointer items-start gap-2.5 text-sm leading-5">
                  <input
                    type="checkbox"
                    checked={rightsChecked}
                    onChange={(e) => setRightsChecked(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--c-primary)]"
                  />
                  <span>
                    {t('Das Werk gehört mir oder ich darf es hier verwenden. LernQuest prüft das nicht.')}{' '}
                    <Link href="/agb" className="font-semibold text-primary-text underline underline-offset-2">
                      {t('Nutzungsbedingungen (/agb)')}
                    </Link>
                  </span>
                </label>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                disabled={!canStartManual}
                onClick={() => {
                  if (!selectedModule) {
                    onFlash(t('Bitte wähle zuerst ein Fach aus oder lege eines an.'), 'error');
                    return;
                  }
                  const retryItems = queue.map((q) => ({ ...q, status: 'pending' as const, error: undefined }));
                  setQueue(retryItems);
                  void runQueue(retryItems, selectedModule);
                }}
              >
                <EngineIcon name="upload" size={16} />
                {t('Hochladen starten')}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}
