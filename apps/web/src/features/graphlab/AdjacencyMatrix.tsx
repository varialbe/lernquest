import { useMemo } from 'react';
import { buildAdjacencyMatrix, type GraphData } from './graph.ts';

export interface AdjacencyMatrixProps {
  graph: GraphData;
  hoveredEdgeId: string | null;
  hoveredPair: { from: string; to: string } | null;
  onHoverCell: (pair: { from: string; to: string } | null, edgeId: string | null) => void;
  onToggleCell?: (from: string, to: string) => void;
  title: string;
  subtitle: string;
}

function shortHeader(label: string): string {
  return label.length > 4 ? `${label.slice(0, 3)}…` : label;
}

export function AdjacencyMatrix({
  graph,
  hoveredEdgeId,
  hoveredPair,
  onHoverCell,
  onToggleCell,
  title,
  subtitle,
}: AdjacencyMatrixProps) {
  const { nodeIds, labels, matrix, edgeIds } = useMemo(() => buildAdjacencyMatrix(graph), [graph]);

  const activeEdge = useMemo(
    () => (hoveredEdgeId ? graph.edges.find((e) => e.id === hoveredEdgeId) ?? null : null),
    [graph.edges, hoveredEdgeId],
  );

  const isCellHovered = (r: number, c: number) => {
    const u = nodeIds[r]!;
    const v = nodeIds[c]!;
    if (hoveredPair) {
      if (hoveredPair.from === u && hoveredPair.to === v) return true;
      if (!graph.directed && hoveredPair.from === v && hoveredPair.to === u) return true;
    }
    if (activeEdge) {
      if (activeEdge.from === u && activeEdge.to === v) return true;
      if (!graph.directed && activeEdge.from === v && activeEdge.to === u) return true;
    }
    return false;
  };

  return (
    <section className="rounded-[14px] border border-line bg-surface p-2.5">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-ink">{title}</h3>
        <span className="text-xs text-muted">{subtitle}</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center font-mono text-xs tabular-nums">
          <thead>
            <tr>
              <th className="h-6 w-6 border-b border-r border-line text-[11px] font-normal text-muted" aria-hidden>
                →
              </th>
              {labels.map((lbl, c) => {
                const colActive =
                  hoveredPair?.to === nodeIds[c] ||
                  activeEdge?.to === nodeIds[c] ||
                  (!graph.directed && (hoveredPair?.from === nodeIds[c] || activeEdge?.from === nodeIds[c]));
                return (
                  <th
                    key={nodeIds[c]}
                    title={lbl}
                    className={`h-6 min-w-6 border-b border-line px-1 font-bold transition-colors ${
                      colActive ? 'bg-primary-soft text-primary' : 'text-ink'
                    }`}
                  >
                    {shortHeader(lbl)}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {matrix.map((row, r) => {
              const rowActive =
                hoveredPair?.from === nodeIds[r] ||
                activeEdge?.from === nodeIds[r] ||
                (!graph.directed && (hoveredPair?.to === nodeIds[r] || activeEdge?.to === nodeIds[r]));
              return (
                <tr key={nodeIds[r]}>
                  <th
                    scope="row"
                    title={labels[r]}
                    className={`h-6 min-w-6 border-r border-line px-1 font-bold transition-colors ${
                      rowActive ? 'bg-primary-soft text-primary' : 'text-ink'
                    }`}
                  >
                    {shortHeader(labels[r]!)}
                  </th>
                  {row.map((val, c) => {
                    const edgeId = edgeIds[r]![c] ?? null;
                    const highlighted = isCellHovered(r, c);
                    const from = nodeIds[r]!;
                    const to = nodeIds[c]!;
                    const cellContent = (
                      <button
                        type="button"
                        disabled={!onToggleCell}
                        onClick={() => onToggleCell?.(from, to)}
                        onMouseEnter={() => onHoverCell({ from, to }, edgeId)}
                        onMouseLeave={() => onHoverCell(null, null)}
                        onFocus={() => onHoverCell({ from, to }, edgeId)}
                        onBlur={() => onHoverCell(null, null)}
                        aria-label={`${labels[r]} ${graph.directed ? '→' : '–'} ${labels[c]}: ${val}`}
                        className={`flex h-6 w-full items-center justify-center rounded-[5px] font-mono text-[13px] font-bold transition-colors ${
                          highlighted
                            ? 'bg-primary text-on-primary ring-2 ring-primary/40'
                            : val === 1
                              ? 'bg-primary-soft text-primary-text hover:bg-primary/25'
                              : 'text-muted/65 hover:bg-surface-2 hover:text-ink'
                        } ${onToggleCell ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        {val}
                      </button>
                    );
                    return (
                      <td key={to} className="p-0.5">
                        {cellContent}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
