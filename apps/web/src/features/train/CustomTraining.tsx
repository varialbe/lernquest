import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { moduleInfo, QUESTION_TYPES, type ModuleId, type QuestionType, type UnitNode, type UserModuleDto } from '@lernquest/shared';
import { useTrainT } from '../../i18n/features/train.ts';
import { Icon } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Button } from '../../components/ui.tsx';
import { moduleColor } from '../../lib/theme.ts';
import {
  buildCustomHref,
  CUSTOM_QUESTION_COUNTS,
  type DifficultyBand,
} from './logic.ts';

const TYPE_LABEL_KEYS: Record<QuestionType, 'Single Choice' | 'Multiple Choice' | 'Wahr / Falsch' | 'Lückentext' | 'Code-Ausgabe' | 'Rechnen' | 'Diagramm' | 'Schätzen'> = {
  single: 'Single Choice',
  multi: 'Multiple Choice',
  truefalse: 'Wahr / Falsch',
  cloze: 'Lückentext',
  code_output: 'Code-Ausgabe',
  calc: 'Rechnen',
  diagram: 'Diagramm',
  estimate: 'Schätzen',
};

const BANDS: { id: DifficultyBand; label: 'Leicht' | 'Mittel' | 'Schwer'; range: string }[] = [
  { id: 'easy', label: 'Leicht', range: '1–2' },
  { id: 'medium', label: 'Mittel', range: '3' },
  { id: 'hard', label: 'Schwer', range: '4–5' },
];

export function CustomTraining({
  defaultModule,
  modules,
  unitsByModule,
}: {
  defaultModule: ModuleId | null;
  modules: UserModuleDto[];
  unitsByModule: Record<ModuleId, UnitNode[]>;
}) {
  const t = useTrainT();
  const [, navigate] = useLocation();
  const [mod, setMod] = useState<ModuleId>(defaultModule ?? modules[0]?.id ?? '');
  const [allUnits, setAllUnits] = useState(true);
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [allTypes, setAllTypes] = useState(true);
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>([...QUESTION_TYPES]);
  const [bands, setBands] = useState<DifficultyBand[]>(['easy', 'medium', 'hard']);
  const [count, setCount] = useState<number>(10);

  // Wenn im Header das Modul gewechselt wird, nachführen
  useEffect(() => {
    setMod(defaultModule ?? modules[0]?.id ?? '');
    setAllUnits(true);
    setSelectedUnits([]);
  }, [defaultModule, modules]);

  const units = unitsByModule[mod] ?? [];

  const toggleUnit = (id: string) => {
    if (allUnits) {
      setAllUnits(false);
      setSelectedUnits([id]);
      return;
    }
    setSelectedUnits((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (units.length > 0 && next.length === units.length) {
        setAllUnits(true);
        return [];
      }
      return next;
    });
  };

  const toggleType = (qt: QuestionType) => {
    if (allTypes) {
      setAllTypes(false);
      setSelectedTypes([qt]);
      return;
    }
    setSelectedTypes((prev) => {
      const next = prev.includes(qt) ? prev.filter((x) => x !== qt) : [...prev, qt];
      if (next.length === QUESTION_TYPES.length) {
        setAllTypes(true);
        return [...QUESTION_TYPES];
      }
      return next;
    });
  };

  const toggleBand = (b: DifficultyBand) => {
    setBands((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]));
  };

  const hasUnits = allUnits || selectedUnits.length > 0;
  const hasTypes = allTypes || selectedTypes.length > 0;
  const hasBands = bands.length > 0;
  const valid = hasUnits && hasTypes && hasBands && units.length > 0;

  const start = () => {
    if (!valid) return;
    navigate(
      buildCustomHref({
        module: mod,
        unitIds: selectedUnits,
        allUnits,
        types: selectedTypes,
        allTypes,
        bands,
        count,
      }),
    );
  };

  return (
    <section
      aria-labelledby="train-custom-heading"
      className="rounded-[16px] border border-line bg-surface p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Icon name="filter" size={18} className="text-primary-text" />
            <h2 id="train-custom-heading" className="font-display text-lg font-bold text-ink">
              {t('Freies Training')}
            </h2>
          </div>
          <p className="mt-0.5 text-[13px] text-muted">
            {t('Themen, Fragetypen und Schwierigkeit frei zusammenstellen')}
          </p>
        </div>
        <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-[10px] border border-line bg-surface-2 p-0.5" role="group" aria-label={t('Fach auswählen')}>
          {modules.map(({ id: m }) => {
            const active = mod === m;
            return (
              <button
                key={m}
                type="button"
                aria-pressed={active}
                title={moduleInfo(m).name}
                aria-label={moduleInfo(m).name}
                onClick={() => {
                  setMod(m);
                  setAllUnits(true);
                  setSelectedUnits([]);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[13px] font-semibold transition-colors ${
                  active ? 'bg-elevated text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]' : 'text-muted hover:text-ink'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: moduleColor(m) }} aria-hidden />
                {moduleInfo(m).short}
              </button>
            );
          })}
        </div>
      </div>

      {/* Kapitel */}
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-muted">{t('Kapitel')}</span>
          <button
            type="button"
            onClick={() => {
              setAllUnits(true);
              setSelectedUnits([]);
            }}
            className={`text-[13px] font-semibold transition-colors ${allUnits ? 'text-primary-text' : 'text-muted hover:text-ink'}`}
          >
            {allUnits ? t('Alle') : `${t('Alle')} (${units.length})`}
          </button>
        </div>
        <div className="flex max-h-[84px] flex-wrap gap-1.5 overflow-y-auto pr-1">
          <button
            type="button"
            aria-pressed={allUnits}
            onClick={() => {
              setAllUnits(true);
              setSelectedUnits([]);
            }}
            className={`rounded-[8px] border px-2.5 py-1 text-[13px] font-medium transition-colors ${
              allUnits
                ? 'border-primary/40 bg-primary-soft text-primary-text'
                : 'border-line bg-surface-2 text-muted hover:text-ink'
            }`}
          >
            {t('Alle')}
          </button>
          {units.map((u) => {
            const active = !allUnits && selectedUnits.includes(u.id);
            return (
              <button
                key={u.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleUnit(u.id)}
                title={u.title}
                className={`max-w-[200px] truncate rounded-[8px] border px-2.5 py-1 text-[13px] font-medium transition-colors ${
                  active
                    ? 'border-primary/40 bg-primary-soft text-primary-text'
                    : 'border-line bg-surface-2 text-muted hover:text-ink'
                }`}
              >
                <span className="font-mono text-[12px]">{t('Kapitel {n}', { n: u.number })}</span>{' '}
                <MathText text={u.title} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Fragetypen */}
      <div className="mt-3.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-muted">{t('Fragetypen')}</span>
          <button
            type="button"
            onClick={() => {
              setAllTypes(true);
              setSelectedTypes([...QUESTION_TYPES]);
            }}
            className={`text-[13px] font-semibold transition-colors ${allTypes ? 'text-primary-text' : 'text-muted hover:text-ink'}`}
          >
            {t('Alle')}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUESTION_TYPES.map((qt) => {
            const active = !allTypes && selectedTypes.includes(qt);
            return (
              <button
                key={qt}
                type="button"
                aria-pressed={active}
                onClick={() => toggleType(qt)}
                className={`rounded-[8px] border px-2.5 py-1 text-[13px] font-medium transition-colors ${
                  active
                    ? 'border-primary/40 bg-primary-soft text-primary-text'
                    : 'border-line bg-surface-2 text-muted hover:text-ink'
                }`}
              >
                {t(TYPE_LABEL_KEYS[qt])}
              </button>
            );
          })}
        </div>
      </div>

      {/* Schwierigkeit & Anzahl */}
      <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <span className="mb-1.5 block text-[13px] font-semibold text-muted">{t('Schwierigkeit')}</span>
          <div className="flex flex-wrap gap-1.5">
            {BANDS.map((b) => {
              const active = bands.includes(b.id);
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleBand(b.id)}
                  className={`rounded-[8px] border px-2.5 py-1 text-[13px] font-medium transition-colors ${
                    active
                      ? 'border-primary/40 bg-primary-soft text-primary-text'
                      : 'border-line bg-surface-2 text-muted hover:text-ink'
                  }`}
                >
                  {t(b.label)} <span className="font-mono text-[12px] opacity-75">({b.range})</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-[13px] font-semibold text-muted">{t('Anzahl Fragen')}</span>
          <div className="flex flex-wrap gap-1.5">
            {CUSTOM_QUESTION_COUNTS.map((n) => {
              const active = count === n;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCount(n)}
                  className={`min-w-[42px] rounded-[8px] border px-2.5 py-1 font-mono text-[13px] font-semibold transition-colors ${
                    active
                      ? 'border-primary/40 bg-primary-soft text-primary-text'
                      : 'border-line bg-surface-2 text-muted hover:text-ink'
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {!valid && (
        <p className="mt-3 text-[13px] font-medium text-error-text">
          {t('Mindestens ein Kapitel, einen Fragetyp und eine Schwierigkeitsstufe wählen.')}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-muted">{t('Ohne XP & Coins — gezielt für dein eigenes Tempo')}</p>
        <Button variant="secondary" size="md" disabled={!valid} onClick={start} className="shrink-0">
          <Icon name="play" size={16} />
          <span>{t('Training starten')}</span>
        </Button>
      </div>
    </section>
  );
}
