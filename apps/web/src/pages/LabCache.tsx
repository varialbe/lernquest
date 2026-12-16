import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/icons.tsx';
import { PublicPage } from '../components/PublicPage.tsx';
import { Page } from '../components/Shell.tsx';
import { BitBreakdown } from '../features/cachelab/BitBreakdown.tsx';
import { CacheTable } from '../features/cachelab/CacheTable.tsx';
import { CompareView } from '../features/cachelab/CompareView.tsx';
import { addressHex, blockOptions, sizeOptions, tagHex, waysOptions } from '../features/cachelab/format.ts';
import {
  cacheGeometry,
  parseAddress,
  patternAddresses,
  simulateTrace,
  type AccessResult,
  type CacheConfig,
  type MissType,
  type PatternName,
} from '../features/cachelab/cache.ts';
import { useLabCacheT } from '../i18n/features/labCache.ts';
import { moduleTextColor } from '../lib/theme.ts';

const initialConfig: CacheConfig = { addressBits: 12, sizeBytes: 64, blockSize: 8, ways: 2, replacement: 'LRU' };
const initialCompareConfig: CacheConfig = { ...initialConfig, ways: 1, replacement: 'FIFO' };

const panel = 'rounded-2xl border border-line bg-surface p-3.5 lg:p-2';
const button =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-bold text-ink transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-8 lg:py-1';
const inputClass =
  'min-h-10 min-w-0 rounded-lg border border-line bg-bg px-3 py-1.5 font-mono text-sm text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary-soft lg:min-h-8 lg:py-1';

function PauseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
      <path d="M9 6v12M15 6v12" />
    </svg>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  options: { value: string | number; label: string }[];
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[13px] font-semibold text-muted">
      <span className="truncate">{label}</span>
      <select
        className={`${inputClass} w-full font-sans font-bold`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

function missText(missType: MissType, t: ReturnType<typeof useLabCacheT>) {
  if (missType === 'compulsory') return t('Erstzugriff · erster Zugriff auf diesen Block');
  if (missType === 'conflict') return t('Konflikt · Set-Konflikt (voll-assoziativ wäre der Block noch da)');
  return t('Kapazität · auch voll-assoziativ gleicher Größe fehlt Platz');
}

function phaseNarration(
  cursor: number,
  addressesLength: number,
  phase: number,
  result: AccessResult | null,
  config: CacheConfig,
  t: ReturnType<typeof useLabCacheT>,
): string {
  if (addressesLength === 0) return t('Noch kein Zugriff');
  if (cursor >= addressesLength || !result) {
    return t('Alle {count} Zugriffe der Folge sind abgeschlossen.', { count: addressesLength });
  }
  if (phase === 0) {
    return result.parts.indexBits === 0
      ? t('Kein Index: voll-assoziativ prüft alle Cache-Zeilen.')
      : t('Index {bits} wählt Set {set}.', { bits: result.parts.indexString, set: result.parts.set });
  }
  if (phase === 1) {
    const geometry = cacheGeometry(config);
    return t('Vergleiche Tag {tag} im Set {set}.', {
      tag: tagHex(result.parts.tag, geometry.tagBits),
      set: result.parts.set,
    });
  }
  if (phase === 2) {
    if (result.hit) {
      return t('Block {block} ist bereits als Treffer in Weg {way} vorhanden.', {
        block: result.parts.blockNumber,
        way: result.way,
      });
    }
    return missText(result.missType!, t);
  }
  if (result.hit) {
    return t('Block {block} bleibt in Weg {way} (Zugriff abgeschlossen).', {
      block: result.parts.blockNumber,
      way: result.way,
    });
  }
  if (result.evictedBlock !== null) {
    return t('Lade Block {block} in Weg {way} (verdrängt Block {evicted}).', {
      block: result.parts.blockNumber,
      way: result.way,
      evicted: result.evictedBlock,
    });
  }
  return t('Lade Block {block} in Weg {way}.', {
    block: result.parts.blockNumber,
    way: result.way,
  });
}

function patternLabel(name: PatternName | 'custom', t: ReturnType<typeof useLabCacheT>) {
  if (name === 'array') return t('Array der Reihe nach');
  if (name === 'jumps') return t('Große Sprünge');
  if (name === 'loop') return t('Schleife');
  if (name === 'ping-pong') return t('Ping-Pong-Konflikt');
  return t('Eigene Folge');
}

export default function LabCache({ publicPage = false }: { publicPage?: boolean }) {
  const t = useLabCacheT();
  const [config, setConfig] = useState<CacheConfig>(initialConfig);
  const [compareConfig, setCompareConfig] = useState<CacheConfig>(initialCompareConfig);
  const [pattern, setPattern] = useState<PatternName | 'custom'>('ping-pong');
  const [addresses, setAddresses] = useState(() => patternAddresses('ping-pong', initialConfig));
  const [cursor, setCursor] = useState(0);
  const [phase, setPhase] = useState(0);
  const [guesses, setGuesses] = useState<(boolean | null)[]>([]);
  const [showPrediction, setShowPrediction] = useState(true);
  const [compare, setCompare] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [addressInput, setAddressInput] = useState('0x000');
  const [addressError, setAddressError] = useState('');

  const updateConfig = useCallback((patch: Partial<CacheConfig>) => {
    const next = { ...config, ...patch };
    if (patch.sizeBytes !== undefined && next.blockSize > next.sizeBytes) next.blockSize = next.sizeBytes;
    const lineCount = next.sizeBytes / next.blockSize;
    if (next.ways > lineCount) next.ways = lineCount;
    setConfig(next);
    setCompareConfig((current) => ({ ...current, addressBits: next.addressBits }));
    if (pattern !== 'custom') setAddresses(patternAddresses(pattern, next));
    else if (patch.addressBits !== undefined) setAddresses((current) => current.filter((address) => address < 2 ** next.addressBits));
    setCursor(0);
    setPhase(0);
    setGuesses([]);
    setPlaying(false);
  }, [config, pattern]);

  const updateCompareConfig = useCallback((patch: Partial<CacheConfig>) => {
    const next = { ...compareConfig, ...patch, addressBits: config.addressBits };
    if (patch.sizeBytes !== undefined && next.blockSize > next.sizeBytes) next.blockSize = next.sizeBytes;
    const lineCount = next.sizeBytes / next.blockSize;
    if (next.ways > lineCount) next.ways = lineCount;
    setCompareConfig(next);
  }, [compareConfig, config.addressBits]);

  const choosePattern = (next: PatternName | 'custom') => {
    setPattern(next);
    if (next !== 'custom') setAddresses(patternAddresses(next, config));
    setCursor(0);
    setPhase(0);
    setGuesses([]);
    setPlaying(false);
  };

  const clearSequence = () => {
    setPattern('custom');
    setAddresses([]);
    setCursor(0);
    setPhase(0);
    setGuesses([]);
    setPlaying(false);
  };

  const appendAddress = (address: number) => {
    setAddresses((current) => [...current, address]);
    setPattern('custom');
    setPhase(0);
    setPlaying(false);
  };

  const addInputAddress = (event: FormEvent) => {
    event.preventDefault();
    try {
      const address = parseAddress(addressInput, config.addressBits);
      appendAddress(address);
      setAddressInput('');
      setAddressError('');
    } catch (error) {
      setAddressError(error instanceof RangeError
        ? t('Adresse passt nicht in {bits} Bit.', { bits: config.addressBits })
        : t('Nutze eine Dezimaladresse oder Hex mit 0x.'));
    }
  };

  const geometry = cacheGeometry(config);
  const currentAddress = addresses[cursor] ?? addresses[cursor - 1] ?? 0;
  const currentResult = useMemo(() => (cursor < addresses.length
    ? simulateTrace([...addresses.slice(0, cursor), addresses[cursor]!], config).accesses.at(-1) ?? null
    : null), [addresses, config, cursor]);
  const visibleCount = Math.min(addresses.length, cursor + (cursor < addresses.length && phase === 3 ? 1 : 0));
  const trace = useMemo(() => simulateTrace(addresses.slice(0, visibleCount), config), [addresses, config, visibleCount]);
  const primaryCompareTrace = useMemo(() => simulateTrace(addresses, config), [addresses, config]);
  const compareTrace = useMemo(() => simulateTrace(addresses, compareConfig), [addresses, compareConfig]);
  const currentGuess = guesses[cursor] ?? null;

  const advance = useCallback((fromAuto = false) => {
    if (cursor >= addresses.length) {
      setPlaying(false);
      return;
    }
    if (!fromAuto && showPrediction && phase === 0 && currentGuess === null) return;
    if (phase < 3) {
      setPhase((value) => Math.min(3, value + 1));
      return;
    }
    setCursor((value) => value + 1);
    setPhase(0);
    if (cursor + 1 >= addresses.length) setPlaying(false);
  }, [addresses.length, currentGuess, cursor, phase, showPrediction]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => advance(true), 650);
    return () => window.clearInterval(timer);
  }, [advance, playing]);

  const goBack = () => {
    setPlaying(false);
    if (phase > 0) setPhase((value) => value - 1);
    else if (cursor > 0) {
      setCursor((value) => value - 1);
      setPhase(3);
    }
  };

  const reset = () => {
    setPlaying(false);
    setCursor(0);
    setPhase(0);
    setGuesses([]);
  };

  const setGuess = (hit: boolean) => setGuesses((current) => {
    const next = [...current];
    next[cursor] = hit;
    return next;
  });

  const stageLabels = [
    t('Index wählen'),
    t('Tag vergleichen'),
    t('Treffer / Fehlzugriff'),
    currentResult?.hit ? t('Treffer bestätigen') : t('Block laden'),
  ];

  const shownMiss = (type: MissType) => trace.accesses.filter((access) => access.missType === type).length;
  const hitRatePct = trace.accesses.length ? Math.round(trace.hitRate * 100) : 0;
  const historyStart = Math.max(0, visibleCount - 5);
  const blockCount = Math.min(12, 2 ** config.addressBits / config.blockSize);
  const activeBlock = cursor < addresses.length ? Math.floor(currentAddress / config.blockSize) : -1;
  const predictionRequired = showPrediction && !playing && cursor < addresses.length && phase === 0 && currentGuess === null;

  const content = (
    <div className="space-y-2 lg:space-y-1">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="text-[13px] font-bold" style={{ color: moduleTextColor('ERA') }}>{t('ERA · Speicherhierarchie')}</span>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">{t('Cache-Zugriffe nachvollziehen')}</h1>
        </div>
        <button
          type="button"
          className={`${button} ${compare ? 'border-primary bg-primary-soft text-primary-text' : ''}`}
          aria-pressed={compare}
          onClick={() => setCompare((value) => !value)}
        >
          {compare ? t('Vergleich schließen') : t('Vergleichsmodus')}
        </button>
      </header>

      <section className={`${panel} lg:py-1.5`} aria-labelledby="cache-config-title">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:gap-2.5">
          <div className="flex items-center justify-between gap-2 lg:hidden">
            <h2 id="cache-config-title" className="font-display text-base font-extrabold text-ink">{t('Konfiguration')}</h2>
            <span className="rounded-md bg-surface-2 px-2 py-0.5 font-mono text-[13px] text-muted">
              {t(geometry.setCount === 1 ? '{count} Set' : '{count} Sets', { count: geometry.setCount })}
            </span>
          </div>
            <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              <SelectField
                label={t('Adressbreite')}
                value={config.addressBits}
                onChange={(value) => updateConfig({ addressBits: Number(value) })}
                options={Array.from({ length: 9 }, (_, index) => ({
                  value: index + 8,
                  label: t('{count} Bit', { count: index + 8 }),
                }))}
              />
              <SelectField
                label={t('Cachegröße')}
                value={config.sizeBytes}
                onChange={(value) => updateConfig({ sizeBytes: Number(value) })}
                options={sizeOptions(t)}
              />
              <SelectField
                label={t('Blockgröße')}
                value={config.blockSize}
                onChange={(value) => updateConfig({ blockSize: Number(value) })}
                options={blockOptions(config, t)}
              />
              <SelectField
                label={t('Assoziativität')}
                value={config.ways}
                onChange={(value) => updateConfig({ ways: Number(value) })}
                options={waysOptions(config, t)}
              />
              <SelectField
                label={t('Ersetzung')}
                value={config.replacement}
                onChange={(value) => updateConfig({ replacement: value as CacheConfig['replacement'] })}
                options={(['LRU', 'FIFO'] as const).map((value) => ({ value, label: t(value) }))}
              />
            </div>
            <div className="hidden shrink-0 items-center lg:flex">
              <span className="inline-flex min-h-8 items-center rounded-lg border border-line bg-surface-2 px-2.5 py-1 font-mono text-[13px] font-bold text-ink">
                {t(geometry.setCount === 1 ? '{count} Set' : '{count} Sets', { count: geometry.setCount })}
              </span>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 items-start gap-2.5 lg:gap-2 lg:grid-cols-[minmax(330px,0.82fr)_minmax(0,1.18fr)]">
          <div className="min-w-0 space-y-2.5 lg:space-y-1.5">
            <section className={panel} aria-label={t('Zugriffsmuster')}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-extrabold text-ink">{t('Folge')}</h2>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[13px] font-bold text-muted">{cursor}/{addresses.length}</span>
                  {addresses.length > 0 && (
                    <button
                      type="button"
                      className="rounded-md border border-line px-2 py-0.5 text-[13px] font-semibold text-muted transition-colors hover:border-primary hover:text-ink"
                      onClick={clearSequence}
                    >
                      {t('Leeren')}
                    </button>
                  )}
                </div>
              </div>

              <SelectField
                label={t('Zugriffsmuster')}
                value={pattern}
                onChange={(value) => choosePattern(value as PatternName | 'custom')}
                options={[
                  { value: 'array', label: t('Array der Reihe nach') },
                  { value: 'jumps', label: t('Große Sprünge') },
                  { value: 'loop', label: t('Schleife') },
                  { value: 'ping-pong', label: t('Ping-Pong-Konflikt') },
                  { value: 'custom', label: t('Eigene Folge') },
                ]}
              />

              {addresses.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1" aria-label={t('Folge')}>
                  {addresses.slice(0, 12).map((address, index) => {
                    const isCurrent = index === cursor;
                    const done = index < visibleCount;
                    const pastAccess = done ? trace.accesses[index] : null;
                    return (
                      <span
                        key={`${index}-${address}`}
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[13px] font-bold ${
                          isCurrent
                            ? 'bg-primary text-on-primary'
                            : pastAccess
                              ? pastAccess.hit
                                ? 'bg-success-soft text-success-text'
                                : 'bg-error-soft text-error-text'
                              : 'bg-surface-2 text-muted'
                        }`}
                      >
                        {addressHex(address, config.addressBits)}
                      </span>
                    );
                  })}
                  {addresses.length > 12 && (
                    <span className="px-1 py-0.5 font-mono text-[13px] text-muted">+{addresses.length - 12}</span>
                  )}
                </div>
              )}

              {compare && (
                <div className="mt-2.5 border-t border-line pt-2.5">
                  <form className="flex gap-2" onSubmit={addInputAddress}>
                    <label className="sr-only" htmlFor="cache-address-compare">{t('Adresse')}</label>
                    <input
                      id="cache-address-compare"
                      className={`${inputClass} flex-1`}
                      value={addressInput}
                      onChange={(event) => setAddressInput(event.target.value)}
                      placeholder={t('Beispiel: 0x34 oder 52')}
                      inputMode="text"
                    />
                    <button type="submit" className={button} aria-label={t('Zur Folge hinzufügen')}>
                      {t('Hinzufügen')}
                    </button>
                  </form>
                  {addressError && <p role="alert" className="mt-1 text-[13px] font-semibold text-error">{addressError}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-1" aria-label={t('Speicherblöcke')}>
                    <span className="mr-1 text-[13px] font-semibold text-muted">{t('Speicherblöcke')}:</span>
                    {Array.from({ length: blockCount }, (_, block) => {
                      const address = block * config.blockSize;
                      return (
                        <button
                          key={block}
                          type="button"
                          className="rounded-md border border-line bg-bg px-2 py-0.5 font-mono text-[13px] font-bold text-ink transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
                          aria-label={t('Block {block} · Adresse {address}', { block, address: addressHex(address, config.addressBits) })}
                          onClick={() => appendAddress(address)}
                        >
                          B{block}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {!compare && (
                <>
                  <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
                    <button
                      type="button"
                      className={button}
                      onClick={goBack}
                      disabled={cursor === 0 && phase === 0}
                      aria-label={t('Vorheriger Schritt')}
                    >
                      <Icon name="chevronLeft" size={16} />
                      <span>{t('Zurück')}</span>
                    </button>
                    <button
                      type="button"
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-extrabold text-on-primary transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-8 lg:py-1"
                      onClick={() => advance()}
                      disabled={cursor >= addresses.length || predictionRequired}
                    >
                      <span>{t('Schritt vor')}</span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                    <button
                      type="button"
                      className={button}
                      onClick={() => setPlaying((value) => !value)}
                      disabled={addresses.length === 0 || (!playing && cursor >= addresses.length)}
                      aria-pressed={playing}
                      aria-label={playing ? t('Pausieren') : t('Automatisch abspielen')}
                    >
                      {playing ? <PauseIcon /> : <Icon name="play" size={16} />}
                      <span>{playing ? t('Pausieren') : t('Abspielen')}</span>
                    </button>
                    <button
                      type="button"
                      className={button}
                      onClick={reset}
                      aria-label={t('Zurücksetzen')}
                    >
                      <Icon name="refresh" size={16} />
                      <span>{t('Zurücksetzen')}</span>
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
                    <span>{t('Schritt {step} von {count}', { step: cursor < addresses.length ? phase + 1 : 0, count: 4 })}</span>
                    <label className="flex cursor-pointer items-center gap-1.5 font-semibold">
                      <input
                        type="checkbox"
                        checked={showPrediction}
                        onChange={(event) => setShowPrediction(event.target.checked)}
                        className="h-4 w-4 accent-primary"
                      />
                      <span>{t('Vorhersage vor dem Zugriff')}</span>
                    </label>
                  </div>

                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4" aria-label={stageLabels[phase]}>
                    {stageLabels.map((label, index) => (
                      <div
                        key={index}
                        className={`flex items-center justify-center rounded-md px-2 py-1 text-center text-[13px] font-bold leading-tight transition-colors duration-200 motion-reduce:transition-none ${
                          index <= phase && cursor < addresses.length
                            ? 'bg-primary-soft text-primary-text'
                            : 'bg-surface-2 text-muted'
                        }`}
                      >
                        <span className="mr-1 font-mono">{index + 1}</span>
                        {label}
                      </div>
                    ))}
                  </div>

                  {showPrediction && !playing && cursor < addresses.length && (
                    <div className="mt-2.5 border-t border-line pt-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-ink">{t('Treffer oder Fehlzugriff?')}</span>
                        <div className="flex flex-1 gap-2 sm:max-w-60">
                          <button
                            type="button"
                            className={`${button} flex-1 ${currentGuess === true ? 'border-success bg-success-soft text-success-text' : ''}`}
                            onClick={() => setGuess(true)}
                            disabled={phase > 0}
                          >
                            {t('Treffer')}
                          </button>
                          <button
                            type="button"
                            className={`${button} flex-1 ${currentGuess === false ? 'border-error bg-error-soft text-error-text' : ''}`}
                            onClick={() => setGuess(false)}
                            disabled={phase > 0}
                          >
                            {t('Fehlzugriff')}
                          </button>
                        </div>
                      </div>
                      {predictionRequired && (
                        <p className="mt-1 text-[13px] text-muted">{t('Wähle Treffer oder Fehlzugriff, bevor du diesen Zugriff startest.')}</p>
                      )}
                      {phase >= 2 && currentResult && currentGuess !== null && (
                        <p className={`mt-1 text-[13px] font-bold ${currentGuess === currentResult.hit ? 'text-success-text' : 'text-error-text'}`}>
                          {currentGuess === currentResult.hit ? t('Vorhersage richtig') : t('Vorhersage daneben')}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          </div>

          <div className="min-w-0 space-y-2.5 lg:space-y-1.5">
            {compare ? (
              <CompareView
                config={config}
                compareConfig={compareConfig}
                onUpdateCompare={updateCompareConfig}
                primaryTrace={primaryCompareTrace}
                compareTrace={compareTrace}
                accessCount={addresses.length}
                t={t}
              />
            ) : (
              <>
                <section className={panel} aria-label={t('Aktuelle Adresse')}>
                  <div className="grid gap-3 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] lg:gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="font-display text-base font-extrabold text-ink">{t('Aktuelle Adresse')}</h2>
                          <p className="text-[13px] text-muted">
                            {cursor < addresses.length
                              ? <><span className="font-mono font-bold text-ink">{cursor + 1}/{addresses.length}</span> · {patternLabel(pattern, t)}</>
                              : patternLabel(pattern, t)}
                          </p>
                        </div>
                        {currentResult && phase >= 2 && (
                          <span className={`rounded-lg px-2.5 py-1 text-sm font-bold ${currentResult.hit ? 'bg-success-soft text-success-text' : 'bg-error-soft text-error-text'}`}>
                            {currentResult.hit ? t('Treffer') : t('Fehlzugriff')}
                          </span>
                        )}
                      </div>

                      <form className="mt-2 flex gap-2" onSubmit={addInputAddress}>
                        <label className="sr-only" htmlFor="cache-address">{t('Adresse')}</label>
                        <input
                          id="cache-address"
                          className={`${inputClass} flex-1`}
                          value={addressInput}
                          onChange={(event) => setAddressInput(event.target.value)}
                          placeholder={t('Beispiel: 0x34 oder 52')}
                          inputMode="text"
                        />
                        <button type="submit" className={button} aria-label={t('Zur Folge hinzufügen')}>
                          {t('Hinzufügen')}
                        </button>
                      </form>
                      {addressError && <p role="alert" className="mt-1 text-[13px] font-semibold text-error">{addressError}</p>}

                      <div className="mt-2 flex flex-wrap items-center gap-1" aria-label={t('Speicherblöcke')}>
                        <span className="mr-1 text-[13px] font-semibold text-muted">{t('Speicherblöcke')}:</span>
                        {Array.from({ length: blockCount }, (_, block) => {
                          const address = block * config.blockSize;
                          const isActive = block === activeBlock;
                          return (
                            <button
                              key={block}
                              type="button"
                              className={`rounded-md border px-2 py-0.5 font-mono text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-primary lg:px-1.5 ${
                                isActive
                                  ? 'border-primary bg-primary-soft text-primary'
                                  : 'border-line bg-bg text-ink hover:border-primary'
                              }`}
                              aria-label={t('Block {block} · Adresse {address}', { block, address: addressHex(address, config.addressBits) })}
                              onClick={() => appendAddress(address)}
                            >
                              B{block}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="border-t border-line pt-2.5 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
                      <BitBreakdown
                        address={currentAddress}
                        config={config}
                        activePhase={cursor < addresses.length ? phase : null}
                        t={t}
                      />
                    </div>
                  </div>
                </section>

                <section className={`${panel} space-y-2 lg:space-y-1.5`} aria-label={t('Cache-Zustand')}>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="flex items-baseline justify-between gap-2 sm:block">
                      <div className="text-[13px] font-semibold text-muted">{t('Trefferquote')}</div>
                      <div className="font-mono text-xl font-bold tabular-nums text-ink">{hitRatePct}%</div>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 sm:block">
                      <div className="text-[13px] font-semibold text-muted">{t('Zugriffe')}</div>
                      <div className="font-mono text-xl font-bold tabular-nums text-ink">{trace.accesses.length}</div>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 sm:block">
                      <div className="text-[13px] font-semibold text-muted">{t('Erstzugriff')}</div>
                      <div className="font-mono text-xl font-bold tabular-nums text-ink">{shownMiss('compulsory')}</div>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 sm:block">
                      <div className="text-[13px] font-semibold text-muted">{t('Konflikt')} / {t('Kapazität')}</div>
                      <div className="font-mono text-xl font-bold tabular-nums text-ink">{shownMiss('conflict')} / {shownMiss('capacity')}</div>
                    </div>
                  </div>

                  <div
                    className={`rounded-lg border-l-2 px-3 py-1.5 text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none ${
                      cursor < addresses.length && phase >= 2 && currentResult
                        ? currentResult.hit
                          ? 'border-l-success bg-success-soft/50 text-success-text'
                          : 'border-l-error bg-error-soft/50 text-error-text'
                        : 'border-l-primary bg-surface-2/70 text-ink'
                    }`}
                  >
                    {phaseNarration(cursor, addresses.length, phase, currentResult, config, t)}
                  </div>

                  <CacheTable
                    state={trace.state}
                    config={config}
                    t={t}
                    highlight={cursor < addresses.length && currentResult ? { phase, result: currentResult } : null}
                  />

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2 lg:pt-1.5">
                    <span className="mr-1 text-[13px] font-bold text-ink">{t('Verlauf')}:</span>
                    {visibleCount === 0 ? (
                      <span className="text-[13px] text-muted">{t('Noch kein Zugriff')}</span>
                    ) : (
                      trace.accesses.slice(historyStart).map((access, index) => {
                        const number = historyStart + index + 1;
                        return (
                          <span
                            key={`${number}-${access.address}`}
                            className={`rounded-md px-2 py-0.5 font-mono text-[13px] font-semibold ${
                              access.hit ? 'bg-success-soft text-success-text' : 'bg-error-soft text-error-text'
                            }`}
                            title={access.missType ? missText(access.missType, t) : t('Treffer')}
                          >
                            {number}. {addressHex(access.address, config.addressBits)} {access.hit ? t('Treffer') : t('Fehlzugriff')}
                          </span>
                        );
                      })
                    )}
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
    </div>
  );

  if (publicPage) {
    return <PublicPage width="full">{content}</PublicPage>;
  }

  return (
    <Page width="full" title={t('Cache-Labor')}>
      {content}
    </Page>
  );
}
