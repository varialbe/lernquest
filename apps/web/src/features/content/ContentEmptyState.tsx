import { useEffect, useRef, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { EngineStatus } from '@lernquest/shared';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { EmptyState } from '../../components/ui.tsx';
import { useContentT } from '../../i18n/features/content.ts';
import { useSpaces } from '../../lib/queries.ts';
import { hasActiveUpload } from '../engine/engineModel.ts';
import { useUploads } from '../engine/queries.ts';
import { canUploadContent } from './permissions.ts';

export function ContentEmptyState({
  title,
  description,
  engine,
  icon = <Icon name="book" size={24} />,
  className,
}: {
  title: ReactNode;
  description: ReactNode;
  engine?: EngineStatus;
  icon?: ReactNode;
  className?: string;
}) {
  const t = useContentT();
  const { data: spaceData } = useSpaces(Boolean(engine?.canUpload));
  const queryClient = useQueryClient();
  const { data: uploadData } = useUploads();
  const processing = hasActiveUpload(uploadData?.uploads ?? []);
  const wasProcessing = useRef(false);
  useEffect(() => {
    // Verarbeitung gerade fertig geworden: Lernpfad, Wissen usw. neu laden
    if (wasProcessing.current && !processing) void queryClient.invalidateQueries();
    wasProcessing.current = processing;
  }, [processing, queryClient]);
  const canUpload = canUploadContent(engine, spaceData?.spaces);
  const uploadHint = canUpload
    ? null
    : engine?.reason === 'limit'
      ? t('Dein tägliches Uploadlimit ist erreicht. Morgen kannst du wieder Stoff hochladen.')
      : engine?.reason === 'no_invite'
        ? t('Uploads sind für dein Konto aktuell nicht freigeschaltet. Bitte eine uploadberechtigte Person aus deinem Wissensbereich, Inhalte einzustellen.')
        : t('Nur die Besitzerperson eines Wissensbereichs kann Stoff hochladen. Bitte die Besitzerperson, Inhalte einzustellen.');

  if (processing) {
    return (
      <EmptyState
        icon={icon}
        title={t('Stoff wird gerade verarbeitet')}
        description={t('Das dauert meist 30 bis 60 Minuten. Deine Lerninhalte erscheinen hier automatisch.')}
        className={className}
        action={
          <Link
            href="/stoff"
            className="inline-flex min-h-[46px] items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-4 font-semibold text-ink hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {t('Fortschritt ansehen')}
            <Icon name="arrowRight" size={17} />
          </Link>
        }
      />
    );
  }

  return (
    <EmptyState
      icon={icon}
      title={title}
      description={
        <>
          {description}
          {!canUpload && uploadHint && <span className="mt-2 block">{uploadHint}</span>}
        </>
      }
      className={className}
      action={canUpload ? (
        <Link
          href="/stoff"
          className="inline-flex min-h-[46px] items-center gap-2 rounded-[10px] border border-primary-dark/30 bg-primary px-4 font-semibold text-on-primary transition-[transform,filter] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Icon name="arrowRight" size={17} />
          {t('Stoff hochladen')}
        </Link>
      ) : undefined}
    />
  );
}
