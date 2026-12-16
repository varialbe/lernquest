import { motion } from 'motion/react';
import { Icon } from '../../components/icons.tsx';
import type { useLabJavaT } from '../../i18n/features/labJava.ts';
import type { JavaLabStep } from './simulation.ts';

type Translate = ReturnType<typeof useLabJavaT>;

const SOURCE_VALUES = [1, 2, 3, 4];

function StageTile({
  title,
  active,
  status,
  reducedMotion,
}: {
  title: string;
  active: boolean;
  status?: 'error' | 'success';
  reducedMotion: boolean | null;
}) {
  return (
    <motion.div
      initial={reducedMotion ? false : { y: 3, opacity: 0.8 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: reducedMotion ? 0 : 0.18 }}
      className={`flex min-h-12 items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 ${
        status === 'error'
          ? 'border-error/45 bg-error/10 text-error'
          : active
            ? 'border-primary bg-primary/10 text-primary'
            : status === 'success'
              ? 'border-success/45 bg-success/10 text-success'
              : 'border-line bg-bg text-muted'
      }`}
    >
      <span className="truncate font-mono text-[13px] font-bold">{title}</span>
      {status === 'error' ? (
        <Icon name="x" size={14} className="shrink-0" />
      ) : status === 'success' ? (
        <Icon name="check" size={14} className="shrink-0" />
      ) : (
        <span
          aria-hidden
          className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-primary' : 'bg-muted/40'}`}
        />
      )}
    </motion.div>
  );
}

export function StreamView({
  step,
  t,
  reducedMotion,
}: {
  step: JavaLabStep;
  t: Translate;
  reducedMotion: boolean | null;
}) {
  const flow = step.flow;
  const stage = flow?.stage;
  const itemStates = step.streamItems ?? ['pending', 'pending', 'pending', 'pending'];

  const tile = (key: 'source' | 'filter' | 'map' | 'output', title: string) => {
    const active = stage === key || (key === 'filter' && stage === 'discarded');
    const status =
      key === 'filter' && stage === 'discarded'
        ? 'error'
        : key === 'filter' && flow?.passed
          ? 'success'
          : key === 'map' && (stage === 'map' || stage === 'output')
            ? 'success'
            : key === 'source' && flow
              ? 'success'
              : key === 'output' && stage === 'output'
                ? 'success'
                : undefined;
    return <StageTile key={key} title={title} active={active} status={status} reducedMotion={reducedMotion} />;
  };

  const flowBadgeText = () => {
    if (!flow) return '';
    if (flow.stage === 'discarded') return t('wird verworfen');
    if (flow.stage === 'output') return t('gesammelt');
    if (flow.stage === 'map') return `${flow.inputValue} × ${flow.inputValue} → ${t('abgebildet')}`;
    if (flow.stage === 'filter') return flow.passed ? t('passiert weiter') : t('wird verworfen');
    return t('angefordert');
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5" aria-label={t('Quelle')}>
          {SOURCE_VALUES.map((val, idx) => {
            const state = itemStates[idx] ?? 'pending';
            return (
              <span
                key={val}
                className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 font-mono text-[13px] font-bold tabular-nums transition-colors ${
                  state === 'active'
                    ? 'border-primary bg-primary/15 text-primary'
                    : state === 'collected'
                      ? 'border-success/50 bg-success/10 text-success'
                      : state === 'discarded'
                        ? 'border-error/40 bg-error/10 text-error line-through opacity-75'
                        : 'border-line bg-bg text-muted'
                }`}
              >
                {val}
              </span>
            );
          })}
        </div>
        <div className="flex items-center gap-2 text-[13px]">
          <span className="hidden font-semibold text-muted sm:inline">{t('Ergebnisliste')}</span>
          <code className="rounded-lg border border-line bg-bg px-2.5 py-1 font-mono text-[13px] font-bold text-ink">
            {step.variables.result ?? '[]'}
          </code>
        </div>
      </div>

      <div
        className="grid grid-cols-2 gap-1.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-1"
        aria-label={t('Ein Wert nach dem anderen')}
      >
        {tile('source', t('Quelle'))}
        <Icon name="chevronRight" size={14} className="hidden text-muted sm:block" />
        {tile('filter', 'filter')}
        <Icon name="chevronRight" size={14} className="hidden text-muted sm:block" />
        {tile('map', 'map')}
        <Icon name="chevronRight" size={14} className="hidden text-muted sm:block" />
        {tile('output', t('Ergebnis'))}
      </div>

      <div className="flex min-h-[60px] items-center justify-center rounded-xl border border-line bg-bg px-3 py-1.5">
        {flow ? (
          <motion.div
            key={`${flow.sourceIndex}-${flow.stage}`}
            initial={reducedMotion ? false : { x: -12, opacity: 0.55 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
            className={`flex items-center gap-3 rounded-lg border px-3 py-1.5 ${
              flow.stage === 'discarded'
                ? 'border-error/45 bg-error/10 text-error'
                : flow.stage === 'output'
                  ? 'border-success/45 bg-success/10 text-success'
                  : 'border-primary/45 bg-primary/10 text-primary'
            }`}
          >
            <span className="font-mono text-xl font-bold tabular-nums">{flow.value}</span>
            <span className="text-sm font-semibold">{flowBadgeText()}</span>
          </motion.div>
        ) : (
          <span className="text-sm text-muted">{t('Kein Element angefordert')}</span>
        )}
      </div>
    </div>
  );
}

export function RecursionView({
  step,
  t,
  reducedMotion,
}: {
  step: JavaLabStep;
  t: Translate;
  reducedMotion: boolean | null;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 py-2">
      <div className="flex items-center justify-between text-[13px]">
        <span className="font-semibold text-muted">{t('Aufrufstapel')}</span>
        <span className="font-mono tabular-nums text-muted">
          {step.stack.length} {t('Frames aktiv')}
        </span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col-reverse justify-start gap-1.5 overflow-y-auto rounded-xl border border-line bg-bg p-2">
        {step.stack.length ? (
          step.stack.map((frame, index) => {
            const active = index === step.stack.length - 1;
            const returning = frame.phase === 'returning';
            const phase =
              frame.phase === 'waiting'
                ? t('wartet')
                : returning
                  ? t('kehrt zurück')
                  : t('aktiv');
            return (
              <motion.div
                layout={!reducedMotion}
                initial={reducedMotion ? false : { y: -6, opacity: 0.6 }}
                animate={{ y: 0, opacity: 1 }}
                key={`${frame.method}-${index}`}
                transition={{ duration: reducedMotion ? 0 : 0.18 }}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-[13px] ${
                  returning
                    ? 'border-success/50 bg-success/10 text-success'
                    : active
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-line bg-surface text-ink'
                }`}
              >
                <span className="font-bold">{frame.method}</span>
                <span className="text-[13px] text-muted">
                  n = {frame.values.n}
                  {frame.returnValue !== undefined ? ` · ${t('Ergebnis')} ${frame.returnValue}` : ''} · {phase}
                </span>
              </motion.div>
            );
          })
        ) : (
          <p className="m-auto text-center text-sm text-muted">{t('Kein aktiver Methodenaufruf')}</p>
        )}
      </div>
    </div>
  );
}

export function ArrayView({
  step,
  t,
  reducedMotion,
}: {
  step: JavaLabStep;
  t: Translate;
  reducedMotion: boolean | null;
}) {
  const array = step.array;
  if (!array) return null;
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <span className="font-semibold text-muted">
          {t('Sortiertes Präfix')}: 0–{array.sortedThrough}
        </span>
        {array.keyValue !== undefined && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-0.5 font-mono text-[13px] font-bold text-primary">
            key = {array.keyValue}
          </span>
        )}
      </div>
      <div className="grid grid-cols-4 gap-2 sm:gap-3" role="img" aria-label={`${t('Array')}: ${array.values.join(', ')}`}>
        {array.values.map((value, index) => {
          const active = array.activeIndices.includes(index);
          const shifted = array.shiftedIndex === index;
          const inserted = array.insertedIndex === index;
          const prefix = index <= array.sortedThrough;
          return (
            <div key={index} className="flex min-w-0 flex-col items-center gap-1">
              <span className="font-mono text-[13px] tabular-nums text-muted">[{index}]</span>
              <motion.div
                animate={
                  reducedMotion
                    ? undefined
                    : shifted
                      ? { x: [8, 0], scale: [1.03, 1] }
                      : inserted
                        ? { y: [-8, 0], scale: [1.05, 1] }
                        : { scale: active ? 1.02 : 1 }
                }
                transition={{ duration: reducedMotion ? 0 : 0.2 }}
                className={`flex h-13 w-full items-center justify-center rounded-xl border font-mono text-xl font-bold tabular-nums transition-colors ${
                  inserted
                    ? 'border-success bg-success/15 text-success'
                    : active
                      ? 'border-primary bg-primary/10 text-primary'
                      : prefix
                        ? 'border-success/40 bg-success/10 text-success'
                        : 'border-line bg-bg text-ink'
                }`}
              >
                {value}
              </motion.div>
            </div>
          );
        })}
      </div>
      <p className="text-center font-mono text-[13px] text-muted">
        i = {step.variables.i ?? '–'} · j = {step.variables.j ?? '–'} · key = {step.variables.key ?? '–'}
      </p>
    </div>
  );
}

export function ReferencesView({
  step,
  t,
  reducedMotion,
}: {
  step: JavaLabStep;
  t: Translate;
  reducedMotion: boolean | null;
}) {
  const object = step.heap[0];
  const hasSecond = Boolean(step.variables.second);

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-2 px-3 py-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.35fr)] items-center gap-2">
        <div className="rounded-xl border border-line bg-bg p-2.5">
          <div className="mb-1 flex items-center justify-between text-[13px] font-semibold text-muted">
            <span>{t('Stack')}</span>
            <span className="font-mono">{t('main')}</span>
          </div>
          {(['first', 'second'] as const).map((name) => {
            const val = step.variables[name];
            return (
              <div
                key={name}
                className="flex items-center justify-between gap-2 border-t border-line py-1.5 font-mono text-[13px]"
              >
                <span className="text-ink">{name}</span>
                <span className={`font-bold ${val ? 'text-primary' : 'text-muted'}`}>
                  {val ? val.replace('ref ', '') : '—'}
                </span>
              </div>
            );
          })}
        </div>

        <svg width="36" height="58" viewBox="0 0 36 58" className="shrink-0 overflow-visible" aria-hidden>
          <path
            d="M 2 16 C 16 16, 20 29, 32 29"
            fill="none"
            stroke="var(--c-primary)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M 27 25 L 33 29 L 27 33"
            fill="none"
            stroke="var(--c-primary)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {hasSecond && (
            <>
              <path
                d="M 2 44 C 16 44, 20 29, 32 29"
                fill="none"
                stroke="var(--c-primary)"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </>
          )}
        </svg>

        <motion.div
          layout={!reducedMotion}
          className="rounded-xl border border-primary/45 bg-primary/5 p-2.5"
          transition={{ duration: reducedMotion ? 0 : 0.18 }}
        >
          <div className="mb-1 flex items-center justify-between gap-1 text-[13px] font-semibold text-muted">
            <span>
              {t('Heap')} · <span className="font-mono">{object?.type ?? 'int[]'}</span>
            </span>
            <span className="font-mono font-bold text-primary">{object?.id ?? '#1'}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            {(object?.values ?? []).map((value, index) => (
              <motion.div
                key={index}
                animate={
                  reducedMotion
                    ? undefined
                    : object?.changedIndex === index
                      ? { scale: [1.06, 1] }
                      : undefined
                }
                className={`flex h-11 flex-col items-center justify-center rounded-lg border font-mono text-base font-bold tabular-nums ${
                  object?.changedIndex === index
                    ? 'border-success bg-success/15 text-success'
                    : 'border-line bg-surface text-ink'
                }`}
                transition={{ duration: reducedMotion ? 0 : 0.18 }}
              >
                <span>{value}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>

      <p className="text-center text-[13px] font-medium text-muted">
        {t('Array-Referenz')}: {hasSecond ? t('Beide verweisen auf #1') : t('Nur first verweist auf #1')}
      </p>
    </div>
  );
}
