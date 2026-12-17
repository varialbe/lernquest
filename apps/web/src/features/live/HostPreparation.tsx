import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { moduleInfo, type ClientQuestion, type LevelResponse, type ModuleId } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Button, Card, Pill, Segmented, Spinner } from '../../components/ui.tsx';
import { useLiveT } from '../../i18n/features/live.ts';
import { api } from '../../lib/api.ts';
import { usePath } from '../../lib/queries.ts';
import { moduleColor } from '../../lib/theme.ts';
import { LiveDiagram } from './LiveDiagram.tsx';
import { DEFAULT_DURATION_SEC, DURATION_OPTIONS, PRESET_SHORTEST_PATH_ID, PRESET_SHORTEST_PATH_LEVEL } from './live.ts';

type Mode = 'preset' | 'custom';

function isLiveEligible(q: ClientQuestion): boolean {
  return q.type !== 'estimate' && q.options.length >= 2;
}

export function HostPreparation({
  busy,
  error,
  onCreateRoom,
}: {
  busy: boolean;
  error: string | null;
  onCreateRoom: (questionIds: string[], durationSec: number) => void;
}) {
  const t = useLiveT();
  const [mode, setMode] = useState<Mode>('preset');
  const [durationSec, setDurationSec] = useState<number>(DEFAULT_DURATION_SEC);

  // Vorbereitete Runde (Standard: ds-15-l3-q07)
  const presetLevelQuery = useQuery({
    queryKey: ['live-level-preview', PRESET_SHORTEST_PATH_LEVEL],
    queryFn: () => api<LevelResponse>(`/api/free/levels/${PRESET_SHORTEST_PATH_LEVEL}`),
    staleTime: 60_000,
  });
  const presetQuestion = useMemo(
    () => presetLevelQuery.data?.questions.find((q) => q.id === PRESET_SHORTEST_PATH_ID) ?? null,
    [presetLevelQuery.data],
  );

  // Eigene Auswahl über Modul / Vorlesung / Level
  const { data: pathData, isLoading: pathLoading } = usePath();
  const availableModules = pathData?.modules ?? [];
  const [selectedModule, setSelectedModule] = useState<ModuleId | null>(null);
  const effectiveModule = selectedModule && availableModules.some((m) => m.id === selectedModule)
    ? selectedModule
    : (availableModules[0]?.id ?? null);
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [selectedLevelId, setSelectedLevelId] = useState<string>('');
  const [customIds, setCustomIds] = useState<string[]>([]);
  const [questionCache, setQuestionCache] = useState<Record<string, ClientQuestion>>({});

  useEffect(() => {
    if (availableModules.length && !availableModules.some((m) => m.id === 'ds' || m.units.some((u) => u.id === 'ds-15'))) {
      setMode('custom');
    }
  }, [availableModules]);

  const units = useMemo(
    () => (effectiveModule ? pathData?.modules.find((m) => m.id === effectiveModule)?.units ?? [] : []),
    [pathData, effectiveModule],
  );

  useEffect(() => {
    if (!units.length) return;
    if (!units.some((u) => u.id === selectedUnitId)) {
      setSelectedUnitId(units[0]!.id);
    }
  }, [units, selectedUnitId]);

  const activeUnit = useMemo(
    () => units.find((u) => u.id === selectedUnitId) ?? units[0],
    [units, selectedUnitId],
  );
  const levels = activeUnit?.levels ?? [];

  useEffect(() => {
    if (!levels.length) return;
    if (!levels.some((l) => l.id === selectedLevelId)) {
      const preferred = levels.find((l) => l.id === PRESET_SHORTEST_PATH_LEVEL) ?? levels[0]!;
      setSelectedLevelId(preferred.id);
    }
  }, [levels, selectedLevelId]);

  const customLevelQuery = useQuery({
    queryKey: ['live-level-preview', selectedLevelId],
    queryFn: () => api<LevelResponse>(`/api/free/levels/${selectedLevelId}`),
    enabled: mode === 'custom' && Boolean(selectedLevelId),
    staleTime: 60_000,
  });

  useEffect(() => {
    const list = [...(presetLevelQuery.data?.questions ?? []), ...(customLevelQuery.data?.questions ?? [])];
    if (!list.length) return;
    setQuestionCache((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const q of list) {
        if (!next[q.id]) {
          next[q.id] = q;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [presetLevelQuery.data, customLevelQuery.data]);

  const levelQuestions = customLevelQuery.data?.questions ?? [];
  const eligibleQuestions = useMemo(() => levelQuestions.filter(isLiveEligible), [levelQuestions]);
  const hasFilteredEstimates = levelQuestions.length > eligibleQuestions.length;

  const activeIds = mode === 'preset' ? [PRESET_SHORTEST_PATH_ID] : customIds;
  const canStart = activeIds.length >= 1 && activeIds.length <= 10 && !busy;

  const toggleQuestion = (id: string) => {
    setCustomIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 10) return prev;
      return [...prev, id];
    });
  };

  const addAllFromLevel = () => {
    setCustomIds((prev) => {
      const next = [...prev];
      for (const q of eligibleQuestions) {
        if (next.length >= 10) break;
        if (!next.includes(q.id)) next.push(q.id);
      }
      return next;
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-primary/25 bg-primary-soft text-primary">
              <Icon name="live" size={18} />
            </span>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {t('Live-Challenge')}
            </h1>
          </div>
          <p className="mt-1 text-base text-muted">{t('Hörsaal-Modus für Beamer und Smartphones')}</p>
        </div>

        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'preset', label: t('Vorbereitete Runde') },
            { value: 'custom', label: t('Eigene Fragen wählen') },
          ]}
        />
      </div>

      {mode === 'preset' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="flex flex-col justify-between gap-4 lg:col-span-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone="primary">
                  {t('Vorlesung {num}', { num: units.find((u) => u.id === 'ds-15')?.number ?? 15 })}
                  {' · '}
                  {presetLevelQuery.data?.level.unitTitle ?? t('Gerichtete Graphen und Wege')}
                </Pill>
              </div>
              <h2 className="font-display text-xl font-bold text-ink">{t('Kürzeste Wege')}</h2>
              <p className="text-base leading-relaxed text-muted">
                {t('Direkt einsatzbereit für die Demo oder Vorlesung – mit animiertem kürzestem Weg bei der Auflösung.')}
              </p>

              <div className="pt-2">
                <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted">
                  {t('Rundenzeit')}
                </span>
                <div className="flex flex-wrap gap-2">
                  {DURATION_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDurationSec(sec)}
                      aria-pressed={durationSec === sec}
                      className={`rounded-[10px] border px-3 py-1.5 font-mono text-sm font-semibold transition-colors ${
                        durationSec === sec
                          ? 'border-primary bg-primary-soft text-primary-text'
                          : 'border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink'
                      }`}
                    >
                      {t('{sec} s', { sec })}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-line pt-4">
              {error && (
                <p role="alert" className="rounded-[10px] border border-error/30 bg-error-soft px-3 py-2 text-sm font-medium text-error-text">
                  {error}
                </p>
              )}
              <Button
                size="lg"
                full
                disabled={!canStart}
                onClick={() => onCreateRoom(activeIds, durationSec)}
              >
                <Icon name="play" size={18} />
                {busy ? t('Raum wird erstellt …') : t('Live-Raum öffnen')}
              </Button>
            </div>
          </Card>

          <Card tone="muted" className="lg:col-span-7">
            {presetLevelQuery.isLoading ? (
              <Spinner label={t('Aufgaben werden geladen …')} />
            ) : presetQuestion ? (
              <div className="space-y-3">
                <div className="text-base font-semibold text-ink">
                  <Markdown text={presetQuestion.prompt} />
                </div>
                {presetQuestion.context && (
                  <LiveDiagram context={presetQuestion.context} prompt={presetQuestion.prompt} />
                )}
              </div>
            ) : (
              <p className="text-sm text-muted">{t('Live-Vorschau konnte nicht geladen werden.')}</p>
            )}
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-7">
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('Modul')}
                  </span>
                  {availableModules.length > 0 && effectiveModule && (
                    <Segmented
                      value={effectiveModule}
                      onChange={(m) => setSelectedModule(m)}
                      options={availableModules.map((m) => ({ value: m.id, label: moduleInfo(m.id).short, color: moduleColor(m.id) }))}
                    />
                  )}
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('Rundenzeit')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {DURATION_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setDurationSec(sec)}
                        aria-pressed={durationSec === sec}
                        className={`rounded-[9px] border px-2.5 py-1 font-mono text-sm font-semibold transition-colors ${
                          durationSec === sec
                            ? 'border-primary bg-primary-soft text-primary-text'
                            : 'border-line bg-surface-2 text-muted hover:text-ink'
                        }`}
                      >
                        {t('{sec} s', { sec })}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {pathLoading ? (
                <Spinner size="sm" label={t('Aufgaben werden geladen …')} />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-muted">
                    <span>{t('Vorlesung')}</span>
                    <select
                      value={activeUnit?.id ?? ''}
                      onChange={(e) => setSelectedUnitId(e.target.value)}
                      className="h-10 rounded-[10px] border border-line bg-surface-2 px-3 text-sm font-medium text-ink outline-none focus:border-primary"
                    >
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {`${String(u.number).padStart(2, '0')} · ${u.title}`}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-muted">
                    <span>{t('Level')}</span>
                    <select
                      value={selectedLevelId}
                      onChange={(e) => setSelectedLevelId(e.target.value)}
                      className="h-10 rounded-[10px] border border-line bg-surface-2 px-3 text-sm font-medium text-ink outline-none focus:border-primary"
                    >
                      {levels.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.title}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <span className="text-xs text-muted">
                  {hasFilteredEstimates ? t('Schätzfragen werden im Live-Modus ausgeblendet.') : t('Modul, Vorlesung und bis zu 10 Fragen auswählen.')}
                </span>
                <button
                  type="button"
                  onClick={addAllFromLevel}
                  disabled={eligibleQuestions.length === 0 || customIds.length >= 10}
                  className="rounded-[9px] border border-line bg-surface-2 px-3 py-1 text-xs font-semibold text-ink transition-colors hover:border-line-strong disabled:opacity-45"
                >
                  {t('Alle aus diesem Level')}
                </button>
              </div>

              {customLevelQuery.isLoading ? (
                <Spinner size="sm" label={t('Aufgaben werden geladen …')} />
              ) : (
                <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
                  {eligibleQuestions.map((q, idx) => {
                    const selected = customIds.includes(q.id);
                    const disabled = !selected && customIds.length >= 10;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleQuestion(q.id)}
                        aria-pressed={selected}
                        className={`flex w-full items-start justify-between gap-3 rounded-[12px] border p-3 text-left transition-colors ${
                          selected
                            ? 'border-primary bg-primary-soft'
                            : 'border-line bg-surface-2/60 hover:border-line-strong'
                        } disabled:cursor-not-allowed disabled:opacity-45`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs text-muted">{t('Frage {num}', { num: idx + 1 })}</span>
                            {q.context?.type === 'mermaid' && <Pill tone="primary">{t('Diagramm')}</Pill>}
                            {q.context?.type === 'code' && <Pill>{t('Code')}</Pill>}
                            {q.context?.type === 'table' && <Pill>{t('Tabelle')}</Pill>}
                          </div>
                          <div className="line-clamp-2 text-sm font-medium text-ink">
                            <MathText text={q.prompt} />
                          </div>
                        </div>
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border ${
                            selected
                              ? 'border-primary bg-primary text-on-primary'
                              : 'border-line-strong bg-surface text-transparent'
                          }`}
                        >
                          <Icon name="check" size={14} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-5">
            <Card className="flex flex-1 flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-ink">
                    {t('Ausgewählte Fragen ({count}/10)', { count: customIds.length })}
                  </h2>
                  {customIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCustomIds([])}
                      className="text-xs font-semibold text-muted hover:text-ink"
                    >
                      {t('Auswahl leeren')}
                    </button>
                  )}
                </div>

                {customIds.length === 0 ? (
                  <p className="rounded-[12px] border border-dashed border-line bg-surface-2/50 p-4 text-sm text-muted">
                    {t('Keine Fragen ausgewählt.')}
                  </p>
                ) : (
                  <ol className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                    {customIds.map((id, idx) => {
                      const q = questionCache[id];
                      return (
                        <li
                          key={id}
                          className="flex items-center justify-between gap-2 rounded-[10px] border border-line bg-surface-2 px-3 py-2 text-sm"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-muted">{idx + 1}.</span>
                            <span className="truncate font-medium text-ink">
                              {q ? <MathText text={q.prompt} /> : <span>{t('Vorbereitete Frage')}</span>}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleQuestion(id)}
                            aria-label={t('Frage entfernen')}
                            className="shrink-0 rounded-[6px] p-1 text-muted hover:bg-surface hover:text-error-text"
                          >
                            <Icon name="x" size={14} />
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              <div className="space-y-2 border-t border-line pt-4">
                {error && (
                  <p role="alert" className="rounded-[10px] border border-error/30 bg-error-soft px-3 py-2 text-sm font-medium text-error-text">
                    {error}
                  </p>
                )}
                {customIds.length === 0 && (
                  <p className="text-xs text-muted">{t('Mindestens eine Frage auswählen.')}</p>
                )}
                <Button
                  size="lg"
                  full
                  disabled={!canStart}
                  onClick={() => onCreateRoom(activeIds, durationSec)}
                >
                  <Icon name="play" size={18} />
                  {busy ? t('Raum wird erstellt …') : t('Live-Raum öffnen')}
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
