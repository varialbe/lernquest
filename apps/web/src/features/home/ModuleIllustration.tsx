import type { ModuleId } from '@lernquest/shared';
import { motion, useReducedMotion } from 'motion/react';
import { moduleColor, moduleTextColor } from '../../lib/theme.ts';

/**
 * Dezente, animierte SVG-Illustration eines Wissens-/Pfadgraphen in der Modulfarbe.
 */
export function ModuleIllustration({ module, className = '' }: { module: ModuleId; className?: string }) {
  const reduced = useReducedMotion();
  const accent = moduleColor(module);
  const accentText = moduleTextColor(module);
  const soft = `color-mix(in oklab, ${accent} 16%, var(--c-surface-2))`;
  const arrowMutedId = `mod-arrow-muted-${module}`;
  const arrowAccentId = `mod-arrow-accent-${module}`;

  return (
    <svg
      viewBox="0 0 220 132"
      className={`block h-auto w-full select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <marker id={arrowMutedId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--c-border-strong)" />
        </marker>
        <marker id={arrowAccentId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 1 1 L 9 5 L 1 9 z" fill={accent} />
        </marker>
      </defs>

      <rect x="1" y="1" width="218" height="130" rx="12" fill="var(--c-surface-2)" stroke="var(--c-border)" strokeWidth="1" />

      <line x1="48" y1="62" x2="86" y2="92" stroke="var(--c-border-strong)" strokeWidth="1.75" markerEnd={`url(#${arrowMutedId})`} />
      <line x1="114" y1="46" x2="102" y2="85" stroke="var(--c-border-strong)" strokeWidth="1.75" markerEnd={`url(#${arrowMutedId})`} />
      <line x1="115" y1="98" x2="165" y2="74" stroke="var(--c-border-strong)" strokeWidth="1.75" markerEnd={`url(#${arrowMutedId})`} />

      <motion.g
        animate={reduced ? undefined : { opacity: [0.72, 1, 0.72] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <line x1="50" y1="48" x2="100" y2="36" stroke={accent} strokeWidth="2.2" markerEnd={`url(#${arrowAccentId})`} />
        <line x1="131" y1="38" x2="168" y2="57" stroke={accent} strokeWidth="2.2" markerEnd={`url(#${arrowAccentId})`} />
      </motion.g>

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
