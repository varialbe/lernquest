import { useMutation, useQueryClient } from '@tanstack/react-query';
import { moduleInfo, type UploadDto, type UploadStatus } from '@lernquest/shared';
import { useState } from 'react';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { Button, Card, EmptyState, Modal, Pill, ProgressBar, Skeleton } from '../../components/ui.tsx';
import { useEngineT } from '../../i18n/features/engine.ts';
import { formatDate, useLocale } from '../../i18n/index.tsx';
import { api } from '../../lib/api.ts';
import { buildPathSearch } from '../path/logic.ts';
import { EngineIcon } from './EngineIcons.tsx';
import { formatFileSize, isUploadRunning, sortUploads } from './engineModel.ts';

function statusLabel(status: UploadStatus, t: ReturnType<typeof useEngineT>): string {
  switch (status) {
    case 'queued':
      return t('In der Warteschlange');
    case 'converting':
      return t('Dokument wird gelesen');
    case 'generating':
      return t('Fragen und Übungen werden erstellt');
    case 'checking':
      return t('Qualität wird geprüft');
    case 'knowledge':
      return t('Wissenssammlung wird erstellt');
    case 'done':
      return t('Fertig');
    case 'failed':
      return t('Fehlgeschlagen');
  }
}

export function UploadsList({
  uploads,
  isLoading,
  onFlash,
}: {
  uploads: UploadDto[];
  isLoading: boolean;
  onFlash: (msg: string, kind?: 'info' | 'error' | 'success') => void;
}) {
  const t = useEngineT();
  const { locale } = useLocale();
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState<UploadDto | null>(null);

  const sorted = sortUploads(uploads);
  const anyActive = sorted.some((u) => isUploadRunning(u.status));

  const retryMutation = useMutation({
    mutationFn: (id: string) => api(`/api/uploads/${encodeURIComponent(id)}/retry`, { method: 'POST', body: {} }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['uploads'] }),
        qc.invalidateQueries({ queryKey: ['me'] }),
      ]);
      onFlash(t('Neuer Versuch gestartet'), 'success');
    },
    onError: (err) => onFlash((err as Error).message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api(`/api/uploads/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setConfirmDelete(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['uploads'] }),
        qc.invalidateQueries({ queryKey: ['spaces'] }),
        qc.invalidateQueries({ queryKey: ['me'] }),
        qc.invalidateQueries({ queryKey: ['path'] }),
        qc.invalidateQueries({ queryKey: ['knowledge'] }),
        qc.invalidateQueries({ queryKey: ['cards'] }),
        qc.invalidateQueries({ queryKey: ['mastery'] }),
        qc.invalidateQueries({ queryKey: ['discover'] }),
      ]);
      onFlash(t('Datei gelöscht'), 'success');
    },
    onError: (err) => onFlash((err as Error).message, 'error'),
  });

  return (
    <section aria-labelledby="engine-uploads-heading">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h2 id="engine-uploads-heading" className="font-display text-lg font-bold text-ink">
          {t('Verarbeitung & Uploads')}
        </h2>
        {anyActive && (
          <span className="text-xs text-muted">{t('Aktualisiert automatisch alle 5 Sekunden, solange etwas läuft.')}</span>
        )}
      </div>

      {isLoading && (
        <div className="space-y-2.5">
          {[0, 1].map((i) => (
            <Card key={i}>
              <Skeleton width="55%" height={20} />
              <Skeleton width="35%" height={14} className="mt-2" />
            </Card>
          ))}
        </div>
      )}

      {!isLoading && sorted.length === 0 && (
        <EmptyState
          icon={<EngineIcon name="file" size={22} />}
          title={t('Noch keine Dateien hochgeladen')}
          description={t('Sobald du Notizen oder Folien hochlädst, siehst du hier den aktuellen Schritt.')}
        />
      )}

      {!isLoading && sorted.length > 0 && (
        <div className="space-y-2.5">
          {sorted.map((u) => {
            const mod = moduleInfo(u.moduleId);
            const running = isUploadRunning(u.status);
            const learnHref = `/lernpfad${buildPathSearch(u.moduleId, u.unitId)}`;
            return (
              <Card key={u.id}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill>
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: mod.color }} aria-hidden="true" />
                        <span>{mod.name}</span>
                      </Pill>
                      <Pill tone={u.status === 'done' ? 'success' : u.status === 'failed' ? 'error' : 'primary'}>
                        {statusLabel(u.status, t)}
                      </Pill>
                    </div>
                    <h3 className="mt-2 truncate font-display text-base font-semibold text-ink">{u.filename}</h3>
                    <p className="mt-0.5 text-xs text-muted">
                      {u.kind === 'document' ? t('Dokument') : t('Text')} · {formatFileSize(u.size, locale)} ·{' '}
                      {formatDate(u.createdAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, locale)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {u.status === 'done' && (
                      <Link
                        href={learnHref}
                        className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-primary bg-primary px-3 text-sm font-semibold text-on-primary transition-[filter] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <span>{t('Jetzt lernen')}</span>
                        <Icon name="arrowRight" size={15} />
                      </Link>
                    )}
                    {u.status === 'failed' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={retryMutation.isPending}
                        onClick={() => retryMutation.mutate(u.id)}
                      >
                        <Icon name="refresh" size={14} />
                        {t('Nochmal versuchen')}
                      </Button>
                    )}
                    {!running && (
                      <Button
                        type="button"
                        size="sm"
                        variant="danger-outline"
                        onClick={() => setConfirmDelete(u)}
                      >
                        <EngineIcon name="trash" size={14} />
                        {t('Löschen')}
                      </Button>
                    )}
                  </div>
                </div>

                {running && (
                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-muted">
                      <span>{statusLabel(u.status, t)}</span>
                      <span className="font-mono tabular-nums">{u.progress} %</span>
                    </div>
                    <ProgressBar value={u.progress / 100} height={8} color={mod.color || 'var(--c-primary)'} />
                  </div>
                )}

                {u.status === 'failed' && (
                  <p role="alert" className="mt-3 rounded-[10px] border border-error/25 bg-error-soft px-3 py-2 text-sm text-error-text">
                    {u.error || t('Unbekannter Fehler bei der Verarbeitung.')}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title={t('Datei löschen?')}
        size="sm"
      >
        <p className="text-sm leading-relaxed text-muted">
          {confirmDelete
            ? t(
                'Wenn du „{name}“ löschst, verschwinden auch die daraus erzeugte Unit (Vorlesung), alle Level, Fragen und die Wissenssammlung dazu.',
                { name: confirmDelete.filename },
              )
            : ''}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmDelete(null)}>
            {t('Abbrechen')}
          </Button>
          <Button
            type="button"
            variant="error"
            size="sm"
            disabled={deleteMutation.isPending}
            onClick={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}
          >
            {t('Endgültig löschen')}
          </Button>
        </div>
      </Modal>
    </section>
  );
}
