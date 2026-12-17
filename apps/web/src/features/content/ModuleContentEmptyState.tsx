import type { ReactNode } from 'react';
import { moduleInfo, type EngineStatus, type ModuleId, type UserModuleDto } from '@lernquest/shared';
import { Segmented } from '../../components/ui.tsx';
import { useContentT } from '../../i18n/features/content.ts';
import { moduleColor } from '../../lib/theme.ts';
import { ContentEmptyState } from './ContentEmptyState.tsx';

export function ModuleContentEmptyState({
  modules,
  selectedModule,
  onSelectModule,
  title,
  description,
  engine,
  icon,
}: {
  modules: readonly UserModuleDto[];
  selectedModule: ModuleId | null;
  onSelectModule: (module: ModuleId) => void;
  title: ReactNode;
  description: ReactNode;
  engine?: EngineStatus;
  icon?: ReactNode;
}) {
  const t = useContentT();
  return (
    <div className="space-y-4">
      {modules.length > 1 && selectedModule && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-muted">{t('Fach')}</span>
          <Segmented
            value={selectedModule}
            onChange={onSelectModule}
            ariaLabel={t('Fach auswählen')}
            options={modules.map((module) => ({
              value: module.id,
              label: moduleInfo(module.id).short,
              ariaLabel: moduleInfo(module.id).name,
              color: moduleColor(module.id),
            }))}
          />
        </div>
      )}
      <ContentEmptyState title={title} description={description} engine={engine} icon={icon} />
    </div>
  );
}
