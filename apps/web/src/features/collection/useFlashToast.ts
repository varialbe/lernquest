import { useCallback, useEffect, useRef, useState } from 'react';

export type ToastState = { msg: string; kind: 'success' | 'error' } | null;

/** Verwaltet zeitgesteuerte Status-Meldungen mit sauberem Timer-Reset. */
export function useFlashToast(durationMs = 2500) {
  const [toast, setToast] = useState<ToastState>(null);
  const timerRef = useRef<number | null>(null);

  const flash = useCallback(
    (msg: string, kind: 'success' | 'error' = 'success') => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      setToast({ msg, kind });
      timerRef.current = window.setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, durationMs);
    },
    [durationMs],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return { toast, flash };
}
