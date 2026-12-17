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
      lecture: t('Nachschlagewerk für deine Fächer'),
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
      lecture: t('Stärken & Lücken nach Unit'),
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
      lecture: t('Themen nach Unit & Level'),
      href: '/lernpfad',
      keywords: ['Lernpfad', 'Learning path', 'units', 'vorlesungen', 'level'],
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
      lecture: t('Tagesziel, Aufgaben & aktuelles Fach'),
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

/** Baut den Suchindex über die Fächer, Units, Level und App-Seiten. */
export function buildSearchCatalog({ knowledge, path, locale, isAdmin = false }: SearchCatalogInput): SearchIndex {
  const inputs: SearchDocInput[] = [];
  const seenUnits = new Set<string>();
  const unitLabel = (num: number) => searchText('Kapitel {num}', { num }, locale);

  // 1. Wissenseinträge aus den geladenen Modulen
  const moduleIds = Object.keys(knowledge) as ModuleId[];
  for (const mod of moduleIds) {
    const data = knowledge[mod];
    if (!data) continue;
    for (const unit of data.units) {
      const unitName = unitLabel(unit.unitNumber);
      const lectureStr = `${unitName} · ${unit.unitTitle}`;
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
            unitName,
            `unit ${unit.unitNumber}`,
            `kapitel ${unit.unitNumber}`,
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

  // 2. Units & Level aus /api/path
  if (path) {
    for (const modNode of path.modules) {
      for (const unit of modNode.units) {
        seenUnits.add(unit.id);
        const unitName = unitLabel(unit.number);
        inputs.push({
          id: `lecture:${unit.id}`,
          itemId: unit.id,
          kind: 'lecture',
          module: modNode.id,
          title: unit.title,
          lecture: unitName,
          unitId: unit.id,
          unitNumber: unit.number,
          href: `/wissen?m=${modNode.id}&u=${encodeURIComponent(unit.id)}`,
          recordRecent: true,
          keywords: [
            modNode.id,
            modNode.name,
            unitName,
            `unit ${unit.number}`,
            `kapitel ${unit.number}`,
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
            lecture: `${unitName} · ${unit.title}`,
            unitId: unit.id,
            unitNumber: unit.number,
            href: level.status === 'locked' ? '/lernpfad' : `/level/${level.id}`,
            locked: level.status === 'locked',
            recordRecent: true,
            keywords: [
              modNode.id,
              unitName,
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

  // Fallback-Units aus Wissen, falls /api/path noch nicht geladen ist
  for (const mod of moduleIds) {
    const data = knowledge[mod];
    if (!data) continue;
    for (const unit of data.units) {
      if (seenUnits.has(unit.unitId)) continue;
      seenUnits.add(unit.unitId);
      const unitName = unitLabel(unit.unitNumber);
      inputs.push({
        id: `lecture:${unit.unitId}`,
        itemId: unit.unitId,
        kind: 'lecture',
        module: mod,
        title: unit.unitTitle,
        lecture: unitName,
        unitId: unit.unitId,
        unitNumber: unit.unitNumber,
        href: `/wissen?m=${mod}&u=${encodeURIComponent(unit.unitId)}`,
        recordRecent: true,
        keywords: [mod, unitName, `unit ${unit.unitNumber}`, `kapitel ${unit.unitNumber}`, `lecture ${unit.unitNumber}`],
        body: unit.overview ?? '',
      });
    }
  }

  // 3. App-Seiten und Aktionen
  inputs.push(...staticPages(locale, isAdmin));

  return createSearchIndex(inputs);
}

const QUICK_TARGET_IDS = [
  'page:graph',
  'page:wissen',
  'page:train',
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
