import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../../components/icons.tsx';
import { Mascot } from '../../../components/Pet.tsx';
import { Button, Pill } from '../../../components/ui.tsx';
import { useDemoT } from '../../../i18n/features/demo.ts';
import { useDemo } from '../DemoProvider.tsx';

export function Scene8Closing() {
  const t = useDemoT();
  const { setScene, resetDemo } = useDemo();
  const [qrSvg, setQrSvg] = useState<string>('');

  const appUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://lernquest.app/';
    const base = import.meta.env.BASE_URL ?? '/';
    return new URL(base, window.location.origin).toString();
  }, []);

  const displayUrl = useMemo(() => appUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''), [appUrl]);

  useEffect(() => {
    let alive = true;
    QRCode.toString(appUrl, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' })
      .then((svg) => {
        if (alive) setQrSvg(svg);
      })
      .catch(() => {
        if (alive) setQrSvg('');
      });
    return () => {
      alive = false;
    };
  }, [appUrl]);

  const highlights = [
    { icon: 'book' as const, label: t('Drei Fächer: DS · EIP · ERA') },
    { icon: 'graph' as const, label: t('Wissensgraph mit Voraussetzungen') },
    { icon: 'flask' as const, label: t('Interaktive Graph-, Cache- & Java-Labs') },
    { icon: 'cards' as const, label: t('Karteikarten & gezieltes Training') },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1140px] flex-col justify-center">
      <div className="grid grid-cols-1 items-center gap-6 rounded-[18px] border border-line bg-surface p-6 sm:p-8 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-4 lg:col-span-7">
          <div className="flex items-center gap-3">
            <Mascot pose="cheer" size={64} />
            <Pill tone="primary">{t('Jetzt selbst ausprobieren')}</Pill>
          </div>

          <h1 className="font-display text-3xl font-bold leading-[1.12] tracking-tight text-ink sm:text-4xl lg:text-[2.6rem]">
            {t('Aus Vorlesungen werden spielbare Lernwelten.')}
          </h1>

          <p className="text-base text-muted">
            {t('Aus Vorlesungsmitschriften und den dazugehörigen Folien werden interaktive Übungen, Karteikarten und Lernpfade.')}
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {highlights.map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-2.5 rounded-[12px] border border-line bg-surface-2 px-3 py-2.5 text-sm font-medium text-ink"
              >
                <Icon name={item.icon} size={17} className="shrink-0 text-primary-text" />
                <span>{item.label}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                resetDemo();
                setScene(1);
              }}
            >
              <Icon name="reset" size={16} />
              {t('Von vorn starten')}
            </Button>
            <a
              href={appUrl}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border border-primary/35 bg-primary-soft px-4 text-[15px] font-semibold text-primary-text transition-colors hover:brightness-110"
            >
              <span className="font-mono text-sm">{displayUrl}</span>
              <Icon name="arrowRight" size={16} />
            </a>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3 lg:col-span-5">
          <div
            role="img"
            aria-label={t('QR-Code scannen oder Link im Browser öffnen:')}
            className="flex aspect-square w-full max-w-[260px] items-center justify-center rounded-[18px] border border-line bg-white p-4 shadow-elevated sm:max-w-[300px] [&_svg]:h-full [&_svg]:w-full"
            dangerouslySetInnerHTML={qrSvg ? { __html: qrSvg } : undefined}
          />
          <p className="text-center text-sm text-muted">
            {t('QR-Code scannen oder Link im Browser öffnen:')}
          </p>
        </div>
      </div>
    </div>
  );
}
