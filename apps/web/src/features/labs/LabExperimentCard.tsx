import { Link } from 'wouter';
import { motion, useReducedMotion } from 'motion/react';
import { Icon } from '../../components/icons.tsx';
import { moduleColor } from '../../lib/theme.ts';
import { useLabsHubT } from '../../i18n/features/labsHub.ts';

type Experiment = 'graph' | 'java' | 'cache';

const experimentDetails = {
  graph: {
    module: 'DS',
    href: '/labs/graph',
    title: 'Finde den kürzesten Weg',
    description: 'Finde Wege im Graphen mit der Breitensuche.',
  },
  java: {
    module: 'EIP',
    href: '/labs/java',
    title: 'Verfolge ein Java-Programm',
    description: 'Verfolge Stack, Heap und Laufzeit Schritt für Schritt.',
  },
  cache: {
    module: 'ERA',
    href: '/labs/cache',
    title: 'Warum macht ein Cache Programme schneller?',
    description: 'Erkunde Cache-Treffer und nachgeladene Speicherblöcke.',
  },
} as const satisfies Record<Experiment, { module: 'DS' | 'EIP' | 'ERA'; href: string; title: string; description: string }>;

export function LabExperimentCard({ experiment, size = 'regular' }: { experiment: Experiment; size?: 'large' | 'regular' }) {
  const t = useLabsHubT();
  const detail = experimentDetails[experiment];
  const color = moduleColor(detail.module);
  const large = size === 'large';

  return (
    <Link
      href={detail.href}
      className={`group relative isolate flex min-w-0 overflow-hidden rounded-[16px] border border-line bg-surface p-4 outline-none transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${large ? 'min-h-[190px] md:min-h-[310px] md:p-5' : 'min-h-[148px] md:min-h-0 md:p-4'}`}
      aria-label={`${t(detail.title)} · ${detail.module}`}
      aria-description={t(detail.description)}
    >
      <div className={`relative z-10 flex min-w-0 flex-col items-start ${large ? 'w-[56%]' : 'w-[58%]'}`}>
        <span className={`inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 font-mono text-xs font-semibold ${large ? 'mb-3' : 'mb-1.5 md:mb-1'}`} style={{ color }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
          {detail.module}
        </span>
        <h2 className={`max-w-[18rem] font-display font-bold leading-tight text-ink ${large ? 'text-2xl md:text-[1.7rem]' : 'text-lg md:text-xl'}`}>
          {t(detail.title)}
        </h2>
        {large && <p className="mt-2 hidden max-w-[19rem] text-[13px] leading-5 text-muted sm:block">{t(detail.description)}</p>}
        <span className={`mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-ink ${large ? 'pt-4' : 'pt-3 md:pt-2'}`}>
          {t('Experiment öffnen')}
          <Icon name="arrowRight" size={17} className="transition-transform duration-200 group-hover:translate-x-0.5" />
        </span>
      </div>
      <div className={`pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 ${large ? 'w-[42%] max-w-[310px]' : 'w-[40%] max-w-[220px]'}`} aria-hidden="true">
        {experiment === 'graph' && <GraphPreview color={color} />}
        {experiment === 'java' && <JavaPreview color={color} />}
        {experiment === 'cache' && <CachePreview color={color} />}
      </div>
    </Link>
  );
}

function GraphPreview({ color }: { color: string }) {
  const reduced = useReducedMotion();
  return (
    <svg viewBox="0 0 260 160" className="h-auto w-full overflow-visible">
      <path d="M38 81 86 43 136 80 190 44M38 81l48 39 50-40 54 42M86 43l0 77M136 80l0 42M190 44v77" fill="none" stroke="var(--c-border-strong)" strokeWidth="2" />
      <motion.path d="M38 81 86 43 136 80 190 44" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeDasharray="5 5" animate={reduced ? { opacity: 1 } : { opacity: [0.55, 1, 0.55] }} transition={reduced ? { duration: 0 } : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }} />
      {[
        [38, 81, 's'], [86, 43, '1'], [136, 80, '2'], [190, 44, 't'], [86, 120, '3'], [190, 122, '4'],
      ].map(([x, y, label]) => (
        <g key={label}>
          <circle cx={x as number} cy={y as number} r="15" fill="var(--c-surface)" stroke={label === 's' || label === 't' ? color : 'var(--c-border-strong)'} strokeWidth="2" />
          <text x={x as number} y={(y as number) + 4} textAnchor="middle" fill="var(--c-text)" fontFamily="var(--font-mono)" fontSize="11" fontWeight="600">{label}</text>
        </g>
      ))}
      <motion.circle cx="136" cy="80" r="4" fill={color} animate={reduced ? { opacity: 1 } : { opacity: [0, 1, 0] }} transition={reduced ? { duration: 0 } : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }} />
    </svg>
  );
}

function JavaPreview({ color }: { color: string }) {
  const reduced = useReducedMotion();
  return (
    <svg viewBox="0 0 220 132" className="h-auto w-full overflow-visible">
      <rect x="12" y="10" width="124" height="112" rx="10" fill="var(--c-bg)" stroke="var(--c-border)" />
      {[0, 1, 2, 3].map((line) => <rect key={line} x="25" y={28 + line * 20} width={[64, 83, 52, 72][line]} height="5" rx="2.5" fill={line === 1 ? color : 'var(--c-border-strong)'} opacity={line === 1 ? 0.85 : 0.7} />)}
      <motion.rect x="20" y="39" width="108" height="20" rx="5" fill={color} opacity={reduced ? 0.1 : 0.08} animate={reduced ? { opacity: 0.1 } : { opacity: [0.04, 0.16, 0.04] }} transition={reduced ? { duration: 0 } : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }} />
      <path d="M150 39h35M150 67h49M150 95h35" stroke="var(--c-border-strong)" strokeWidth="2" strokeLinecap="round" />
      <rect x="149" y="27" width="49" height="20" rx="6" fill="var(--c-surface-2)" stroke="var(--c-border)" />
      <rect x="149" y="55" width="49" height="20" rx="6" fill="var(--c-surface-2)" stroke="var(--c-border)" />
      <rect x="149" y="83" width="49" height="20" rx="6" fill="var(--c-surface-2)" stroke="var(--c-border)" />
      <text x="173.5" y="41" fill="var(--c-text)" fontFamily="var(--font-mono)" fontSize="9" textAnchor="middle">main()</text>
      <text x="173.5" y="69" fill="var(--c-text)" fontFamily="var(--font-mono)" fontSize="9" textAnchor="middle">stack</text>
      <text x="173.5" y="97" fill="var(--c-text)" fontFamily="var(--font-mono)" fontSize="9" textAnchor="middle">heap</text>
    </svg>
  );
}

function CachePreview({ color }: { color: string }) {
  const reduced = useReducedMotion();
  return (
    <svg viewBox="0 0 220 132" className="h-auto w-full overflow-visible">
      <text x="16" y="23" fill="var(--c-muted)" fontFamily="var(--font-mono)" fontSize="9">CACHE</text>
      {[0, 1, 2].map((row) => (
        <g key={row}>
          <rect x="16" y={32 + row * 27} width="108" height="20" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" />
          <rect x="23" y={38 + row * 27} width="28" height="8" rx="3" fill={row === 1 ? color : 'var(--c-border-strong)'} opacity={row === 1 ? 0.8 : 0.65} />
          <rect x="59" y={38 + row * 27} width="53" height="8" rx="3" fill="var(--c-border-strong)" opacity="0.55" />
        </g>
      ))}
      <path d="M136 55h28m-7-7 7 7-7 7M164 86h-28m7-7-7 7 7 7" fill="none" stroke="var(--c-muted)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="169" y="31" width="36" height="72" rx="8" fill="var(--c-bg)" stroke="var(--c-border-strong)" />
      {[0, 1, 2].map((row) => <rect key={row} x="177" y={40 + row * 19} width="20" height="7" rx="3" fill={row === 1 ? color : 'var(--c-border-strong)'} opacity={row === 1 ? 0.85 : 0.6} />)}
      <motion.circle cx="105" cy="48" r="3" fill={color} animate={reduced ? { opacity: 1 } : { opacity: [0, 1, 0] }} transition={reduced ? { duration: 0 } : { duration: 2.1, repeat: Infinity, ease: 'easeInOut' }} />
    </svg>
  );
}
