import { useQueryClient } from '@tanstack/react-query';
import { type ModuleId } from '@lernquest/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { Page } from '../../components/Shell.tsx';
import { Pill, Spinner, Toast } from '../../components/ui.tsx';
import { useEngineT } from '../../i18n/features/engine.ts';
import { savedModule, useMe } from '../../lib/queries.ts';
import { hasActiveUpload, remainingUploadsToday } from './engineModel.ts';
import { useSpaces, useUploads } from './queries.ts';
import { SubjectManager } from './SubjectManager.tsx';
import { UploadDropzone } from './UploadDropzone.tsx';
import { UploadsList } from './UploadsList.tsx';

export default function StoffPage() {
  const t = useEngineT();
  const qc = useQueryClient();
  const { data: me, isLoading: meLoading } = useMe();
  const { data: spacesData, isLoading: spacesLoading } = useSpaces();
  const { data: uploadsData, isLoading: uploadsLoading } = useUploads();

  const ownSpace = useMemo(() => spacesData?.spaces.find((s) => s.isOwner) ?? null, [spacesData]);
  const ownModules = ownSpace?.modules ?? [];

  const [selectedMod, setSelectedMod] = useState<ModuleId | null>(() => savedModule());
  const activeMod = useMemo(() => {
    if (selectedMod) {
      const hit = ownModules.find((m) => m.id === selectedMod);
      if (hit) return hit;
    }
    return ownModules[0] ?? null;
  }, [ownModules, selectedMod]);

  const [toast, setToast] = useState<{ msg: string; kind: 'info' | 'error' | 'success' } | null>(null);
  const flash = useCallback((msg: string, kind: 'info' | 'error' | 'success' = 'info') => {
    setToast({ msg, kind });
    setTimeout(() => setToast((curr) => (curr?.msg === msg ? null : curr)), 3200);
  }, []);

  // Wenn laufende Verarbeitung endet, Lernpfad und Konto-Module neu laden
  const uploads = uploadsData?.uploads ?? [];
  const wasActiveRef = useRef(false);
  useEffect(() => {
    const active = hasActiveUpload(uploads);
    if (wasActiveRef.current && !active) {
      void Promise.all([
        qc.invalidateQueries({ queryKey: ['path'] }),
        qc.invalidateQueries({ queryKey: ['me'] }),
        qc.invalidateQueries({ queryKey: ['spaces'] }),
        qc.invalidateQueries({ queryKey: ['discover'] }),
        qc.invalidateQueries({ queryKey: ['knowledge'] }),
        qc.invalidateQueries({ queryKey: ['cards'] }),
        qc.invalidateQueries({ queryKey: ['mastery'] }),
      ]);
    }
    wasActiveRef.current = active;
  }, [uploads, qc]);

  const handleSelectModule = useCallback((id: ModuleId) => {
    setSelectedMod(id);
    try {
      localStorage.setItem('lq.module', id);
    } catch {
      /* privater Modus */
    }
  }, []);

  const handleUploaded = useCallback(async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['uploads'] }),
      qc.invalidateQueries({ queryKey: ['me'] }),
      qc.invalidateQueries({ queryKey: ['spaces'] }),
    ]);
  }, [qc]);

  if (meLoading || spacesLoading || !me) {
    return (
      <Page width="wide" title={t('Mein Stoff')}>
        <Spinner />
      </Page>
    );
  }

  const engine = me.engine;
  const remaining = remainingUploadsToday(engine);
  const quotaPill =
    engine.uploadLimit === null ? (
      <Pill tone="primary">{t('Unbegrenztes Kontingent')}</Pill>
    ) : remaining === 0 ? (
      <Pill tone="warning">{t('Tageskontingent ausgeschöpft ({limit} von {limit})', { limit: engine.uploadLimit })}</Pill>
    ) : (
      <Pill tone="neutral">{t('Noch {remaining} von {limit} heute', { remaining: remaining ?? 0, limit: engine.uploadLimit })}</Pill>
    );

  return (
    <Page width="wide" title={t('Mein Stoff')}>
      <Toast message={toast?.msg ?? null} kind={toast?.kind} />

      <div className="space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-muted">{t('LERNEN / EIGENER STOFF')}</p>
            <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">{t('Mein Stoff')}</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted sm:text-base">
              {t('Lade deine eigenen Vorlesungsnotizen oder Folien hoch und lerne daraus.')}
            </p>
          </div>
          {engine.reason !== 'no_invite' && <div className="pt-1">{quotaPill}</div>}
        </header>

        <div className="flex flex-col gap-1.5 rounded-[14px] border border-line bg-surface px-4 py-3 text-sm text-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <span className="inline-flex items-center gap-2">
            <Icon name="info" size={16} className="shrink-0 text-primary-text" />
            <span>
              {t('Hochgeladener Stoff wird mit KI (OpenAI) verarbeitet.')}{' '}
              <Link href="/datenschutz" className="font-semibold text-primary-text underline underline-offset-2">
                {t('Datenschutz')}
              </Link>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm">
            <Icon name="clock" size={15} className="shrink-0" />
            <span>{t('Die Erstellung dauert meist 30 bis 60 Minuten. Du kannst die Seite danach einfach schließen.')}</span>
          </span>
        </div>

        {(engine.canUpload || ownModules.length > 0) && (
          <SubjectManager
            modules={ownModules}
            selectedModuleId={activeMod?.id ?? null}
            onSelectModule={handleSelectModule}
            canManage={engine.canUpload}
            onFlash={flash}
          />
        )}

        <UploadDropzone
          selectedModule={activeMod}
          engine={engine}
          hasAnyModules={me.modules.length > 0}
          onFlash={flash}
          onUploaded={handleUploaded}
        />

        {(engine.canUpload || uploads.length > 0) && (
          <UploadsList uploads={uploads} isLoading={uploadsLoading} onFlash={flash} />
        )}
      </div>
    </Page>
  );
}
