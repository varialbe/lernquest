import type { GraphData } from './graph.ts';

export type PresetId = 'lecture' | 'detour' | 'unreachable' | 'social';

export interface GraphPreset {
  id: PresetId;
  titleKey: 'Aus der Vorlesung' | 'Umweg' | 'Nicht erreichbar' | 'Kleines soziales Netzwerk';
  subtitleKey:
    | 'Zwei kürzeste Wege von s nach t (Länge 2)'
    | 'Direkte Abzweigung führt in eine Sackgasse'
    | 'Kein gerichteter Pfad von s nach t'
    | 'Ungerichtete Freundschaften – kürzester Weg über Kontakte';
  graph: GraphData;
}

export const LECTURE_GRAPH: GraphData = {
  directed: true,
  startId: 's',
  targetId: 't',
  nodes: [
    { id: 's', label: 's', x: 110, y: 220 },
    { id: 'a', label: 'a', x: 355, y: 105 },
    { id: 'b', label: 'b', x: 355, y: 335 },
    { id: 't', label: 't', x: 605, y: 220 },
  ],
  edges: [
    { id: 'e_s_a', from: 's', to: 'a' },
    { id: 'e_s_b', from: 's', to: 'b' },
    { id: 'e_a_b', from: 'a', to: 'b' },
    { id: 'e_a_t', from: 'a', to: 't' },
    { id: 'e_b_t', from: 'b', to: 't' },
  ],
};

export const GRAPH_PRESETS: GraphPreset[] = [
  {
    id: 'lecture',
    titleKey: 'Aus der Vorlesung',
    subtitleKey: 'Zwei kürzeste Wege von s nach t (Länge 2)',
    graph: LECTURE_GRAPH,
  },
  {
    id: 'detour',
    titleKey: 'Umweg',
    subtitleKey: 'Direkte Abzweigung führt in eine Sackgasse',
    graph: {
      directed: true,
      startId: 's',
      targetId: 't',
      nodes: [
        { id: 's', label: 's', x: 95, y: 220 },
        { id: 'a', label: 'a', x: 280, y: 110 },
        { id: 'b', label: 'b', x: 465, y: 110 },
        { id: 'c', label: 'c', x: 255, y: 335 },
        { id: 'd', label: 'd', x: 465, y: 335 },
        { id: 't', label: 't', x: 625, y: 220 },
      ],
      edges: [
        { id: 'e_s_a', from: 's', to: 'a' },
        { id: 'e_b_a', from: 'b', to: 'a' },
        { id: 'e_b_t', from: 'b', to: 't' },
        { id: 'e_s_c', from: 's', to: 'c' },
        { id: 'e_c_d', from: 'c', to: 'd' },
        { id: 'e_d_b', from: 'd', to: 'b' },
      ],
    },
  },
  {
    id: 'unreachable',
    titleKey: 'Nicht erreichbar',
    subtitleKey: 'Kein gerichteter Pfad von s nach t',
    graph: {
      directed: true,
      startId: 's',
      targetId: 't',
      nodes: [
        { id: 's', label: 's', x: 105, y: 220 },
        { id: 'a', label: 'a', x: 280, y: 115 },
        { id: 'b', label: 'b', x: 280, y: 325 },
        { id: 'c', label: 'c', x: 470, y: 115 },
        { id: 't', label: 't', x: 600, y: 265 },
      ],
      edges: [
        { id: 'e_s_a', from: 's', to: 'a' },
        { id: 'e_s_b', from: 's', to: 'b' },
        { id: 'e_a_b', from: 'a', to: 'b' },
        { id: 'e_t_b', from: 't', to: 'b' },
        { id: 'e_c_a', from: 'c', to: 'a' },
        { id: 'e_c_t', from: 'c', to: 't' },
      ],
    },
  },
  {
    id: 'social',
    titleKey: 'Kleines soziales Netzwerk',
    subtitleKey: 'Ungerichtete Freundschaften – kürzester Weg über Kontakte',
    graph: {
      directed: false,
      startId: 'Ada',
      targetId: 'Finn',
      nodes: [
        { id: 'Ada', label: 'Ada', x: 105, y: 220 },
        { id: 'Ben', label: 'Ben', x: 270, y: 110 },
        { id: 'Clara', label: 'Clara', x: 270, y: 330 },
        { id: 'Dino', label: 'Dino', x: 455, y: 110 },
        { id: 'Eva', label: 'Eva', x: 455, y: 330 },
        { id: 'Finn', label: 'Finn', x: 615, y: 220 },
      ],
      edges: [
        { id: 'e_Ada_Ben', from: 'Ada', to: 'Ben' },
        { id: 'e_Ada_Clara', from: 'Ada', to: 'Clara' },
        { id: 'e_Ben_Clara', from: 'Ben', to: 'Clara' },
        { id: 'e_Ben_Dino', from: 'Ben', to: 'Dino' },
        { id: 'e_Clara_Eva', from: 'Clara', to: 'Eva' },
        { id: 'e_Dino_Finn', from: 'Dino', to: 'Finn' },
        { id: 'e_Eva_Finn', from: 'Eva', to: 'Finn' },
      ],
    },
  },
];

export function getPreset(id: PresetId): GraphPreset {
  return GRAPH_PRESETS.find((p) => p.id === id) ?? GRAPH_PRESETS[0]!;
}
