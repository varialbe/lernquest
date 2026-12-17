import { type KnowledgeModuleResponse, type ModuleId, type PathResponse } from '@lernquest/shared';
import type { Locale } from '../../i18n/index.tsx';
import { searchText } from '../../i18n/features/search.ts';
import { entryHref } from '../../lib/knowledge.ts';
import { createSearchIndex, type IndexedSearchDoc, type SearchDocInput, type SearchIndex } from './engine.ts';

export type SearchCatalogInput = {
  knowledge: Partial<Record<ModuleId, KnowledgeModuleResponse>>;
  path?: PathResponse;
  locale: Locale;
  isAdmin?: boolean;
};

function staticLabs(locale: Locale): SearchDocInput[] {
  const t = (key: Parameters<typeof searchText>[0]) => searchText(key, {}, locale);
  return [
    {
      id: 'lab:graph',
      itemId: 'lab:graph',
      kind: 'lab',
      module: null,
      title: t('Graph-Labor'),
      lecture: t('Kürzeste Wege, BFS & Adjazenzmatrix'),
      href: '/labs/graph',
      recordRecent: true,
      keywords: [
        'lab',
        'labor',
        'graph',
        'graphen',
        'dijkstra',
        'bfs',
        'breitensuche',
        'adjazenzmatrix',
        'kürzeste wege',
        'shortest path',
        'adjacency matrix',
        'Graph-Labor',
        'Graph lab',
      ],
    },
    {
      id: 'lab:cache',
      itemId: 'lab:cache',
      kind: 'lab',
      module: null,
      title: t('Cache-Labor'),
      lecture: t('Cache-Zugriffe, 3C-Misses & LRU/FIFO'),
      href: '/labs/cache',
      recordRecent: true,
      keywords: [
        'lab',
        'labor',
        'cache',
        '3c',
        'hit',
        'miss',
        'compulsory',
        'conflict',
        'capacity',
        'lru',
        'fifo',
        'assoziativ',
        'direct-mapped',
        'tag',
        'index',
        'offset',
        'Cache-Labor',
        'Cache lab',
      ],
    },
    {
      id: 'lab:java',
      itemId: 'lab:java',
      kind: 'lab',
      module: null,
      title: t('Java-Labor'),
      lecture: t('Stack, Heap, Insertion Sort & Streams'),
      href: '/labs/java',
      recordRecent: true,
      keywords: [
        'lab',
        'labor',
        'java',
        'stack',
        'heap',
        'insertion sort',
        'streams',
        'aufrufstapel',
        'call stack',
        'rekursion',
        'recursion',
        'Java-Labor',
        'Java lab',
      ],
    },
  ];
}

function staticPages(locale: Locale, isAdmin = false): SearchDocInput[] {
  const t = (key: Parameters<typeof searchText>[0]) => searchText(key, {}, locale);
  const pages: SearchDocInput[] = [
    {
      id: 'page:graph',
      itemId: 'page:graph',
      kind: 'page',
      module: null,
      title: t('Wissensgraph'),
      lecture: t('Abhängigkeiten als interaktiver Graph'),
      href: '/wissen?view=graph',
      keywords: ['Wissensgraph', 'Knowledge graph', 'voraussetzungen', 'prerequisites', 'graph', 'grundlagen', 'foundations'],
    },
    {
      id: 'page:wissen',
      itemId: 'page:wissen',
      kind: 'page',
      module: null,
      title: t('Wissenssammlung'),
      lecture: t('Nachschlagewerk für alle drei Module'),
      href: '/wissen',
      keywords: ['Wissen', 'Wissenssammlung', 'Knowledge', 'Knowledge library', 'bibliothek', 'library', 'begriffe', 'lexikon'],
    },
    {
      id: 'page:karten',
      itemId: 'page:karten',
      kind: 'page',
      module: null,
      title: t('Karteikarten'),
      lecture: t('Begriffe mit Spaced Repetition lernen'),
      href: '/karten',
      keywords: ['Karteikarten', 'Flashcards', 'karten', 'cards', 'spaced repetition', 'leitner'],
    },
    {
      id: 'page:train',
      itemId: 'page:train',
      kind: 'page',
      module: null,
      title: t('Training'),
      lecture: t('Schwächen, Wiederholung & Klausur'),
      href: '/train',
      keywords: ['Training', 'üben', 'practice', 'schwächen', 'weaknesses'],
    },
    {
      id: 'page:practice',
      itemId: 'page:practice',
      kind: 'page',
      module: null,
      title: t('Fehler üben'),
      lecture: t('Fällige Fragen direkt wiederholen'),
      href: '/practice',
      keywords: ['Fehler üben', 'Review mistakes', 'wiederholen', 'review', 'fällig', 'due', 'leitner'],
    },
    {
      id: 'page:mastery',
      itemId: 'page:mastery',
      kind: 'page',
      module: null,
      title: t('Kompetenzübersicht'),
      lecture: t('Stärken & Lücken nach Vorlesung'),
      href: '/mastery',
      keywords: ['Kompetenzübersicht', 'Concept mastery', 'konzepte', 'lücken', 'schwächen', 'mastery', 'gaps'],
    },
    {
      id: 'page:klausur',
      itemId: 'page:klausur',
      kind: 'page',
      module: null,
      title: t('Klausur-Check'),
      lecture: t('Prüfungssimulation mit Zeitlimit'),
      href: '/klausur',
      keywords: ['Klausur-Check', 'Exam check', 'klausur', 'prüfung', 'exam', 'timer'],
    },
    {
      id: 'page:lernpfad',
      itemId: 'page:lernpfad',
      kind: 'page',
      module: null,
      title: t('Lernpfad'),
      lecture: t('Themen nach Vorlesung & Level'),
      href: '/lernpfad',
      keywords: ['Lernpfad', 'Learning path', 'units', 'vorlesungen', 'level'],
    },
    {
      id: 'page:labs',
      itemId: 'page:labs',
      kind: 'page',
      module: null,
      title: t('Labs'),
      lecture: t('Alle interaktiven Werkzeuge'),
      href: '/labs',
      keywords: ['Labs', 'labore', 'interaktiv', 'interactive', 'werkzeuge'],
    },
    {
      id: 'page:praxis',
      itemId: 'page:praxis',
      kind: 'page',
      module: null,
      title: t('Praxis-Level'),
      lecture: t('Transfer & Schätzfragen'),
      href: '/praxis',
      keywords: ['Praxis', 'Praxis-Level', 'Real-world practice', 'transfer', 'schätzfragen', 'estimate'],
    },
    {
      id: 'page:community',
      itemId: 'page:community',
      kind: 'page',
      module: null,
      title: t('Community'),
      lecture: t('Duelle, Liga & Live-Challenge'),
      href: '/community',
      keywords: ['Community', 'duelle', 'duels', 'liga', 'league', 'live'],
    },
    {
      id: 'page:duels',
      itemId: 'page:duels',
      kind: 'page',
      module: null,
      title: t('Duelle'),
      lecture: t('Gegen andere antreten'),
      href: '/duels',
      keywords: ['Duelle', 'Duels', '1v1', 'herausforderung', 'challenge'],
    },
    {
      id: 'page:league',
      itemId: 'page:league',
      kind: 'page',
      module: null,
      title: t('Liga'),
      lecture: t('Wochenrangliste & Aufstieg'),
      href: '/league',
      keywords: ['Liga', 'League', 'rangliste', 'leaderboard', 'xp'],
    },
    {
      id: 'page:live-host',
      itemId: 'page:live-host',
      kind: 'page',
      module: null,
      title: t('Live-Challenge'),
      lecture: t('Live-Runde für Hörsaal oder Gruppe hosten'),
      href: '/live/host',
      keywords: ['Live-Challenge', 'Live challenge', 'live', 'host', 'hörsaal', 'quiz'],
    },
    {
      id: 'page:live-join',
      itemId: 'page:live-join',
      kind: 'page',
      module: null,
      title: t('Live beitreten'),
      lecture: t('Per Code einer Live-Runde beitreten'),
      href: '/live',
      keywords: ['Live beitreten', 'Join live', 'live', 'code', 'join'],
    },
    {
      id: 'page:pets',
      itemId: 'page:pets',
      kind: 'page',
      module: null,
      title: t('Sammlung'),
      lecture: t('Pets & Entwicklungsstufen'),
      href: '/pets',
      keywords: ['Sammlung', 'Collection', 'pets', 'begleiter', 'lumo', 'evolution'],
    },
    {
      id: 'page:shop',
      itemId: 'page:shop',
      kind: 'page',
      module: null,
      title: t('Shop'),
      lecture: t('Themes, Rahmen & Power-ups'),
      href: '/shop',
      keywords: ['Shop', 'coins', 'themes', 'rahmen', 'frames', 'streak freeze'],
    },
    {
      id: 'page:profile',
      itemId: 'page:profile',
      kind: 'page',
      module: null,
      title: t('Profil'),
      lecture: t('Fortschritt, Streak & Abzeichen'),
      href: '/profile',
      keywords: ['Profil', 'Profile', 'statistik', 'stats', 'streak', 'abzeichen', 'achievements'],
    },
    {
      id: 'page:settings',
      itemId: 'page:settings',
      kind: 'page',
      module: null,
      title: t('Einstellungen'),
      lecture: t('Sprache, Tagesziel & Konto'),
      href: '/einstellungen',
      keywords: ['Einstellungen', 'Settings', 'sprache', 'language', 'passwort', 'password', 'tagesziel'],
    },
    {
      id: 'page:home',
      itemId: 'page:home',
      kind: 'page',
      module: null,
      title: t('Übersicht'),
      lecture: t('Tagesziel, Aufgaben & aktuelles Modul'),
      href: '/',
      keywords: ['Übersicht', 'Overview', 'home', 'start'],
    },
  ];

  if (isAdmin) {
    pages.push({
      id: 'page:admin',
      itemId: 'page:admin',
      kind: 'page',
      module: null,
      title: t('Admin-Bereich'),
      lecture: t('Verwaltung & Übersicht'),
      href: '/admin',
      keywords: ['Admin', 'Admin-Bereich', 'Admin area'],
    });
  }

  return pages;
}

/** Baut den kompletten Suchindex über alle drei Module, Vorlesungen, Level, Labs und Seiten. */
export function buildSearchCatalog({ knowledge, path, locale, isAdmin = false }: SearchCatalogInput): SearchIndex {
  const inputs: SearchDocInput[] = [];
  const seenUnits = new Set<string>();
  const voLabel = (num: number) => searchText('VO {num}', { num }, locale);

  // 1. Wissenseinträge aus den geladenen Modulen
  const moduleIds = Object.keys(knowledge) as ModuleId[];
  for (const mod of moduleIds) {
    const data = knowledge[mod];
    if (!data) continue;
    for (const unit of data.units) {
      const vo = voLabel(unit.unitNumber);
      const lectureStr = `${vo} · ${unit.unitTitle}`;
      for (const entry of unit.entries) {
        inputs.push({
          id: `entry:${entry.id}`,
          itemId: entry.id,
          kind: 'entry',
          entryKind: entry.kind,
          module: mod,
          title: entry.term,
          lecture: lectureStr,
          unitId: unit.unitId,
          unitNumber: unit.unitNumber,
          href: entryHref(entry.id, { module: mod }),
          graphHref: entryHref(entry.id, { module: mod, view: 'graph' }),
          recordRecent: true,
          keywords: [
            mod,
            vo,
            `unit ${unit.unitNumber}`,
            `vorlesung ${unit.unitNumber}`,
            `lecture ${unit.unitNumber}`,
            unit.unitTitle,
            entry.heading ?? '',
            ...entry.related,
          ],
          body: `${entry.short} ${entry.explanation} ${entry.example ?? ''}`,
        });
      }
    }
  }

  // 2. Vorlesungen & Level aus /api/path
  if (path) {
    for (const modNode of path.modules) {
      for (const unit of modNode.units) {
        seenUnits.add(unit.id);
        const vo = voLabel(unit.number);
        inputs.push({
          id: `lecture:${unit.id}`,
          itemId: unit.id,
          kind: 'lecture',
          module: modNode.id,
          title: unit.title,
          lecture: vo,
          unitId: unit.id,
          unitNumber: unit.number,
          href: `/wissen?m=${modNode.id}&u=${encodeURIComponent(unit.id)}`,
          recordRecent: true,
          keywords: [
            modNode.id,
            modNode.name,
            vo,
            `unit ${unit.number}`,
            `vorlesung ${unit.number}`,
            `lecture ${unit.number}`,
            ...unit.concepts,
          ],
          body: unit.summary,
        });

        for (const level of unit.levels) {
          inputs.push({
            id: `level:${level.id}`,
            itemId: level.id,
            kind: 'level',
            module: modNode.id,
            title: level.title,
            lecture: `${vo} · ${unit.title}`,
            unitId: unit.id,
            unitNumber: unit.number,
            href: level.status === 'locked' ? '/lernpfad' : `/level/${level.id}`,
            locked: level.status === 'locked',
            recordRecent: true,
            keywords: [
              modNode.id,
              vo,
              `unit ${unit.number}`,
              unit.title,
              level.kind,
              level.id,
            ],
          });
        }
      }
    }
  }

  // Fallback-Vorlesungen aus Wissen, falls /api/path noch nicht geladen ist
  for (const mod of moduleIds) {
    const data = knowledge[mod];
    if (!data) continue;
    for (const unit of data.units) {
      if (seenUnits.has(unit.unitId)) continue;
      seenUnits.add(unit.unitId);
      const vo = voLabel(unit.unitNumber);
      inputs.push({
        id: `lecture:${unit.unitId}`,
        itemId: unit.unitId,
        kind: 'lecture',
        module: mod,
        title: unit.unitTitle,
        lecture: vo,
        unitId: unit.unitId,
        unitNumber: unit.unitNumber,
        href: `/wissen?m=${mod}&u=${encodeURIComponent(unit.unitId)}`,
        recordRecent: true,
        keywords: [mod, vo, `unit ${unit.unitNumber}`, `vorlesung ${unit.unitNumber}`, `lecture ${unit.unitNumber}`],
        body: unit.overview ?? '',
      });
    }
  }

  // 3. Labs & Seiten/Aktionen
  inputs.push(...staticLabs(locale));
  inputs.push(...staticPages(locale, isAdmin));

  return createSearchIndex(inputs);
}

const QUICK_TARGET_IDS = [
  'page:graph',
  'page:wissen',
  'page:train',
  'lab:graph',
  'lab:cache',
  'lab:java',
  'page:karten',
  'page:klausur',
] as const;

/** Kuratierte Schnellziele für den leeren Suchzustand vor der Eingabe. */
export function getQuickTargets(index: SearchIndex): IndexedSearchDoc[] {
  const out: IndexedSearchDoc[] = [];
  for (const id of QUICK_TARGET_IDS) {
    const doc = index.byId.get(id);
    if (doc) out.push(doc);
  }
  return out;
}
