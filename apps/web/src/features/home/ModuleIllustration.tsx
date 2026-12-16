import type { ModuleId } from '@lernquest/shared';
import { motion, useReducedMotion } from 'motion/react';
import { moduleColor, moduleTextColor } from '../../lib/theme.ts';

/**
 * Fachliche, dezent animierte SVG-Illustration je Modul:
 * - DS: gerichteter Graph G = (V, E)
 * - EIP: Java-Ausdruck mit hervorgehobenen Variablen
 * - ERA: vereinfachter CPU-Datenpfad (PC -> ALU -> MEM)
 */
export function ModuleIllustration({ module, className = '' }: { module: ModuleId; className?: string }) {
  const reduced = useReducedMotion();
  const accent = moduleColor(module);
  const accentText = moduleTextColor(module);
  const soft = `color-mix(in oklab, ${accent} 16%, var(--c-surface-2))`;

  if (module === 'DS') {
    return (
      <svg
        viewBox="0 0 220 132"
        className={`block h-auto w-full select-none ${className}`}
        aria-hidden="true"
      >
        <defs>
          <marker id="ds-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--c-border-strong)" />
          </marker>
          <marker id="ds-arrow-accent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1 L 9 5 L 1 9 z" fill={accent} />
          </marker>
        </defs>

        <rect x="1" y="1" width="218" height="130" rx="12" fill="var(--c-surface-2)" stroke="var(--c-border)" strokeWidth="1" />
        <text x="12" y="20" fill="var(--c-muted)" fontSize="10" fontFamily="var(--font-mono)" fontWeight="600">
          G = (V, E)
        </text>

        {/* Sekundäre gerichtete Kanten */}
        <line x1="48" y1="62" x2="86" y2="92" stroke="var(--c-border-strong)" strokeWidth="1.75" markerEnd="url(#ds-arrow-muted)" />
        <line x1="114" y1="46" x2="102" y2="85" stroke="var(--c-border-strong)" strokeWidth="1.75" markerEnd="url(#ds-arrow-muted)" />
        <line x1="115" y1="98" x2="165" y2="74" stroke="var(--c-border-strong)" strokeWidth="1.75" markerEnd="url(#ds-arrow-muted)" />

        {/* Hervorgehobener Pfad v1 -> v2 -> v4 */}
        <motion.g
          animate={reduced ? undefined : { opacity: [0.72, 1, 0.72] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        >
          <line x1="50" y1="48" x2="100" y2="36" stroke={accent} strokeWidth="2.2" markerEnd="url(#ds-arrow-accent)" />
          <line x1="131" y1="38" x2="168" y2="57" stroke={accent} strokeWidth="2.2" markerEnd="url(#ds-arrow-accent)" />
        </motion.g>

        {/* Aktiver Knoten-Halo */}
        {!reduced && (
          <motion.circle
            cx="118"
            cy="33"
            r="17"
            fill="none"
            stroke={accent}
            strokeWidth="1.5"
            animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.45, 0.12, 0.45] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '118px 33px' }}
          />
        )}

        {/* Knoten */}
        {[
          { x: 38, y: 52, label: 'v₁', active: true },
          { x: 118, y: 33, label: 'v₂', active: true },
          { x: 99, y: 100, label: 'v₃', active: false },
          { x: 180, y: 66, label: 'v₄', active: true },
        ].map((n) => (
          <g key={n.label}>
            <circle
              cx={n.x}
              cy={n.y}
              r="14"
              fill={n.active ? soft : 'var(--c-surface)'}
              stroke={n.active ? accent : 'var(--c-border-strong)'}
              strokeWidth={n.active ? '1.75' : '1.25'}
            />
            <text
              x={n.x}
              y={n.y + 4}
              textAnchor="middle"
              fill={n.active ? accentText : 'var(--c-text)'}
              fontSize="11"
              fontFamily="var(--font-mono)"
              fontWeight="600"
            >
              {n.label}
            </text>
          </g>
        ))}
      </svg>
    );
  }

  if (module === 'EIP') {
    return (
      <svg
        viewBox="0 0 220 132"
        aria-hidden="true"
        className={`block h-auto w-full select-none ${className}`}
      >
        <rect x="1" y="1" width="218" height="130" rx="12" fill="var(--c-surface-2)" stroke="var(--c-border)" strokeWidth="1" />
        <line x1="1" y1="26" x2="219" y2="26" stroke="var(--c-border)" strokeWidth="1" />
        <circle cx="14" cy="14" r="3" fill="var(--c-border-strong)" />
        <circle cx="24" cy="14" r="3" fill="var(--c-border-strong)" />
        <text x="36" y="17.5" fill="var(--c-muted)" fontSize="10" fontFamily="var(--font-mono)" fontWeight="500">
          Main.java
        </text>

        {/* Zeile 1: Deklaration */}
        <text x="14" y="48" fill="var(--c-muted)" fontSize="11.5" fontFamily="var(--font-mono)">
          int
        </text>
        <text x="41" y="48" fill="var(--c-text)" fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="600">
          x = 4, n = 3;
        </text>

        {/* Zeile 2: Ausdruck mit hervorgehobenen Variablen */}
        <text x="14" y="76" fill="var(--c-muted)" fontSize="11.5" fontFamily="var(--font-mono)">
          int
        </text>
        <text x="41" y="76" fill="var(--c-text)" fontSize="11.5" fontFamily="var(--font-mono)">
          r =
        </text>

        <motion.g
          animate={reduced ? undefined : { opacity: [0.8, 1, 0.8] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="69" y="61" width="20" height="20" rx="5" fill={soft} stroke={accent} strokeWidth="1.25" />
          <text x="79" y="75.5" textAnchor="middle" fill={accentText} fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">
            x
          </text>
        </motion.g>

        <text x="95" y="76" fill="var(--c-muted)" fontSize="11.5" fontFamily="var(--font-mono)">
          *
        </text>

        <motion.g
          animate={reduced ? undefined : { opacity: [1, 0.8, 1] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="108" y="61" width="20" height="20" rx="5" fill="var(--c-primary-soft)" stroke="var(--c-primary)" strokeWidth="1.25" />
          <text x="118" y="75.5" textAnchor="middle" fill="var(--c-primary-text)" fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">
            n
          </text>
        </motion.g>

        <text x="134" y="76" fill="var(--c-text)" fontSize="11.5" fontFamily="var(--font-mono)">
          + 1;
        </text>

        {/* Variablen-Zustand unten */}
        <rect x="12" y="96" width="52" height="22" rx="6" fill="var(--c-surface)" stroke={accent} strokeWidth="1" />
        <text x="38" y="111" textAnchor="middle" fill={accentText} fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="600">
          x → 4
        </text>

        <rect x="70" y="96" width="52" height="22" rx="6" fill="var(--c-surface)" stroke="var(--c-primary)" strokeWidth="1" />
        <text x="96" y="111" textAnchor="middle" fill="var(--c-primary-text)" fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="600">
          n → 3
        </text>

        <rect x="148" y="96" width="58" height="22" rx="6" fill={soft} stroke={accent} strokeWidth="1.25" />
        <text x="177" y="111" textAnchor="middle" fill={accentText} fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="700">
          r = 13
        </text>
      </svg>
    );
  }

  // ERA: Vereinfachter Datenpfad
  return (
    <svg
      viewBox="0 0 220 132"
      aria-hidden="true"
      className={`block h-auto w-full select-none ${className}`}
    >
      <defs>
        <marker id="era-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
          <path d="M 1 1 L 9 5 L 1 9 z" fill={accent} />
        </marker>
        <marker id="era-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--c-border-strong)" />
        </marker>
      </defs>

      <rect x="1" y="1" width="218" height="130" rx="12" fill="var(--c-surface-2)" stroke="var(--c-border)" strokeWidth="1" />
      <text x="12" y="20" fill="var(--c-muted)" fontSize="10" fontFamily="var(--font-mono)" fontWeight="600">
        DATAPATH · 32-BIT
      </text>

      {/* Hauptbus PC -> ALU -> MEM */}
      <line x1="56" y1="62" x2="82" y2="62" stroke={accent} strokeWidth="2" markerEnd="url(#era-arrow)" />
      <line x1="136" y1="62" x2="162" y2="62" stroke={accent} strokeWidth="2" markerEnd="url(#era-arrow)" />

      {/* Rückführung MEM -> Reg -> PC */}
      <path d="M 184 84 L 184 108 L 35 108 L 35 88" fill="none" stroke="var(--c-border-strong)" strokeWidth="1.5" markerEnd="url(#era-arrow-muted)" />
      <rect x="92" y="99" width="38" height="17" rx="5" fill="var(--c-surface)" stroke="var(--c-border-strong)" strokeWidth="1" />
      <text x="111" y="111" textAnchor="middle" fill="var(--c-muted)" fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="600">
        Reg
      </text>

      {/* Signalimpuls entlang des Datenpfads */}
      {!reduced && (
        <motion.circle
          cx="58"
          cy="62"
          r="3.5"
          fill={accent}
          animate={{ x: [0, 106], opacity: [0, 1, 1, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}

      {/* PC */}
      <rect x="14" y="40" width="42" height="44" rx="8" fill="var(--c-surface)" stroke="var(--c-border-strong)" strokeWidth="1.25" />
      <text x="35" y="66" textAnchor="middle" fill="var(--c-text)" fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">
        PC
      </text>

      {/* ALU */}
      <rect x="85" y="32" width="51" height="60" rx="9" fill={soft} stroke={accent} strokeWidth="1.75" />
      <text x="110.5" y="58" textAnchor="middle" fill={accentText} fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">
        ALU
      </text>
      <text x="110.5" y="74" textAnchor="middle" fill="var(--c-muted)" fontSize="9.5" fontFamily="var(--font-mono)">
        + / &amp;
      </text>

      {/* MEM */}
      <rect x="164" y="40" width="42" height="44" rx="8" fill="var(--c-surface)" stroke="var(--c-border-strong)" strokeWidth="1.25" />
      <text x="185" y="66" textAnchor="middle" fill="var(--c-text)" fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">
        MEM
      </text>
    </svg>
  );
}
