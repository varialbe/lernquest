import { useCallback } from 'react';
import { getDeviceLocale, getLocalePreference, useLocale, type Locale } from './index.tsx';

export type FeatureVars = Readonly<Record<string, string | number>>;

function preferredLocale(): Locale {
  const preference = getLocalePreference();
  return preference === 'auto' ? getDeviceLocale() : preference;
}

function interpolate(message: string, vars: FeatureVars): string {
  return Object.entries(vars).reduce(
    (result, [name, value]) => result.replaceAll(`{${name}}`, () => String(value)),
    message,
  );
}

/** Creates typed translation helpers for a German → English feature dictionary. */
export function createFeatureT<const En extends Readonly<Record<string, string>>>(en: En) {
  type Key = keyof En & string;

  function text(key: Key, vars: FeatureVars = {}, locale: Locale = preferredLocale()): string {
    return interpolate(locale === 'en' ? en[key] : key, vars);
  }

  function useT() {
    const { locale } = useLocale();
    return useCallback((key: Key, vars: FeatureVars = {}) => text(key, vars, locale), [locale]);
  }

  return { useT, text };
}
