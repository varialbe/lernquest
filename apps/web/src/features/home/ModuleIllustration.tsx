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
  const seed = Array.from(module).reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7);
  const layouts = [
    [{ x: 38, y: 52 }, { x: 118, y: 33 }, { x: 99, y: 100 }, { x: 180, y: 66 }],
    [{ x: 44, y: 37 }, { x: 92, y: 86 }, { x: 148, y: 41 }, { x: 177, y: 98 }],
    [{ x: 42, y: 96 }, { x: 84, y: 42 }, { x: 138, y: 92 }, { x: 179, y: 44 }],
    [{ x: 43, y: 65 }, { x: 91, y: 35 }, { x: 137, y: 101 }, { x: 178, y: 62 }],
  ] as const;
  const points = layouts[seed % layouts.length]!;
  const edges = seed % 2 === 0 ? [[0, 1], [1, 3], [0, 2], [2, 3]] : [[0, 2], [2, 1], [1, 3], [0, 3]];
  const activeMask = 5 | ((seed >>> 3) & 10);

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

      {edges.map(([from, to], index) => {
        const a = points[from]!;
        const b = points[to]!;
        return <line key={`${from}-${to}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--c-border-strong)" strokeWidth="1.75" markerEnd={`url(#${arrowMutedId})`} opacity={index === seed % edges.length ? 0.45 : 1} />;
      })}

      <motion.g
        animate={reduced ? undefined : { opacity: [0.72, 1, 0.72] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        {edges.slice(0, 2).map(([from, to]) => {
          const a = points[from]!;
          const b = points[to]!;
          return <line key={`${from}-${to}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={accent} strokeWidth="2.2" markerEnd={`url(#${arrowAccentId})`} />;
        })}
      </motion.g>

      {!reduced && (
        <motion.circle
          cx={points[seed % points.length]!.x}
          cy={points[seed % points.length]!.y}
          r="17"
          fill="none"
          stroke={accent}
          strokeWidth="1.5"
          animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.45, 0.12, 0.45] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: `${points[seed % points.length]!.x}px ${points[seed % points.length]!.y}px` }}
        />
      )}

      {points.map((point, index) => {
        const active = Boolean(activeMask & (1 << index));
        const n = { ...point, label: String(index + 1), active };
        return (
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
        );
      })}
    </svg>
  );
}
