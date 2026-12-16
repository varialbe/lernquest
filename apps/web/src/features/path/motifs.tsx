import type { MotifId } from './logic.ts';

/** Kompaktes fachliches SVG-Motiv je Vorlesungsthema (12 technische Motive, ohne feste Hex-Farben). */
export function UnitMotif({
  motif,
  accentColor,
  muted = false,
}: {
  motif: MotifId;
  accentColor: string;
  muted?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] border border-line bg-surface-2/80"
      style={{
        color: muted ? 'var(--c-muted)' : accentColor,
        backgroundColor: muted ? undefined : `color-mix(in oklab, ${accentColor} 10%, var(--c-surface-2))`,
        borderColor: muted ? undefined : `color-mix(in oklab, ${accentColor} 24%, var(--c-border))`,
      }}
    >
      <svg width="24" height="24" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        {renderMotifShape(motif)}
      </svg>
    </span>
  );
}

function renderMotifShape(motif: MotifId) {
  switch (motif) {
    case 'graph':
      return (
        <>
          <line x1="8.5" y1="8.5" x2="19.5" y2="8.5" opacity="0.6" />
          <line x1="7.5" y1="10" x2="13" y2="19" opacity="0.6" />
          <line x1="20.5" y1="10" x2="15" y2="19" opacity="0.6" />
          <circle cx="7" cy="8.5" r="2.6" fill="currentColor" fillOpacity="0.16" />
          <circle cx="21" cy="8.5" r="2.6" fill="currentColor" fillOpacity="0.16" />
          <circle cx="14" cy="20.5" r="2.6" fill="currentColor" fillOpacity="0.16" />
        </>
      );
    case 'set':
      return (
        <>
          <circle cx="11" cy="14" r="6.2" fill="currentColor" fillOpacity="0.1" />
          <circle cx="17" cy="14" r="6.2" fill="currentColor" fillOpacity="0.1" />
          <circle cx="14" cy="14" r="1.4" fill="currentColor" stroke="none" />
        </>
      );
    case 'logic':
      return (
        <>
          <path d="M5.5 9h5.5l2.5 5-2.5 5H5.5" />
          <path d="M16 14h6.5m-2.5-2.5L22.5 14 20 16.5" />
          <circle cx="7.5" cy="14" r="1.6" fill="currentColor" fillOpacity="0.2" />
        </>
      );
    case 'tree':
      return (
        <>
          <path d="M14 8.5v3.5m0 0H8.5v4m5.5-4h5.5v4" opacity="0.65" />
          <circle cx="14" cy="6.5" r="2.2" fill="currentColor" fillOpacity="0.18" />
          <circle cx="8.5" cy="19" r="2.2" fill="currentColor" fillOpacity="0.14" />
          <circle cx="19.5" cy="19" r="2.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.5 21.2v1.3m11-1.3v1.3" opacity="0.5" />
        </>
      );
    case 'code':
      return (
        <>
          <path d="M10 9.5L5.5 14 10 18.5" />
          <path d="M18 9.5L22.5 14 18 18.5" />
          <path d="M15.5 7.5l-3 13" opacity="0.75" />
        </>
      );
    case 'stream':
      return (
        <>
          <rect x="4.5" y="7.5" width="5" height="5" rx="1.2" fill="currentColor" fillOpacity="0.15" />
          <rect x="11.5" y="11.5" width="5" height="5" rx="1.2" fill="currentColor" fillOpacity="0.22" />
          <rect x="18.5" y="15.5" width="5" height="5" rx="1.2" fill="currentColor" fillOpacity="0.15" />
          <path d="M9.5 10h4.5m4.5 8h4.5" opacity="0.6" />
          <path d="M6.5 17.5h3m7-10h5" opacity="0.5" />
        </>
      );
    case 'loop':
      return (
        <>
          <path d="M20.5 11.5A7 7 0 0 0 8 8.5L6 10.5" />
          <path d="M6 7v3.5h3.5" />
          <path d="M7.5 16.5A7 7 0 0 0 20 19.5l2-2" />
          <path d="M22 21v-3.5h-3.5" />
        </>
      );
    case 'gate':
      return (
        <>
          <path d="M4.5 10.5h4.5m-4.5 7h4.5M19 14h4.5" />
          <path d="M9 7.5h4.5a6.5 6.5 0 0 1 0 13H9z" fill="currentColor" fillOpacity="0.14" />
        </>
      );
    case 'datapath':
      return (
        <>
          <path d="M6 6.5l5 3v8l-5 3z" fill="currentColor" fillOpacity="0.14" />
          <path d="M16 8.5h6v11h-6z" fill="currentColor" fillOpacity="0.12" />
          <path d="M11 14h5m-1.5-2l1.8 2-1.8 2" />
          <path d="M3.5 10.5H6m-2.5 7H6" opacity="0.65" />
        </>
      );
    case 'automaton':
      return (
        <>
          <circle cx="9" cy="15.5" r="3.8" fill="currentColor" fillOpacity="0.14" />
          <circle cx="19.5" cy="15.5" r="3.8" fill="currentColor" fillOpacity="0.14" />
          <circle cx="19.5" cy="15.5" r="1.8" />
          <path d="M11.8 12.2a5.5 5.5 0 0 1 5.2-1.2l1.5 1" />
          <path d="M18.8 9.2v2.9h-2.9" />
          <path d="M15.8 18.2a5 5 0 0 1-3.6 0" opacity="0.65" />
        </>
      );
    case 'memory':
      return (
        <>
          <rect x="6" y="5.5" width="16" height="17" rx="2.2" fill="currentColor" fillOpacity="0.1" />
          <path d="M6 11h16M6 16.5h16M12 5.5v17" opacity="0.7" />
          <circle cx="9" cy="8.3" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="9" cy="13.8" r="0.9" fill="currentColor" stroke="none" />
        </>
      );
    case 'standard':
    default:
      return (
        <>
          <rect x="6" y="6" width="6.5" height="6.5" rx="1.5" fill="currentColor" fillOpacity="0.16" />
          <rect x="15.5" y="6" width="6.5" height="6.5" rx="1.5" fill="currentColor" fillOpacity="0.1" />
          <rect x="6" y="15.5" width="6.5" height="6.5" rx="1.5" fill="currentColor" fillOpacity="0.1" />
          <rect x="15.5" y="15.5" width="6.5" height="6.5" rx="1.5" fill="currentColor" fillOpacity="0.16" />
        </>
      );
  }
}
