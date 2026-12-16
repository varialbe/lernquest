#!/usr/bin/env node
/**
 * Erzeugt die kompakten statischen Demo-Daten unter `apps/web/src/features/demo/fixtures/*.json`
 * direkt aus den echten Inhalten in `content/` und `wissen/`.
 *
 * Aufruf: `node apps/web/scripts/gen-demo.mjs`
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../../..');
const CONTENT_DIR = resolve(ROOT, 'content');
const WISSEN_DIR = resolve(ROOT, 'wissen');
const OUT_DIR = resolve(import.meta.dirname, '../src/features/demo/fixtures');

mkdirSync(OUT_DIR, { recursive: true });

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeJson(name, data) {
  const target = resolve(OUT_DIR, name);
  writeFileSync(target, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  return target;
}

/** 1. Kompakte Modul- und Unit-Übersicht für DS, EIP, ERA (DE + EN). */
function buildDemoPath() {
  const modules = {};
  for (const mod of ['ds', 'eip', 'era']) {
    const dir = resolve(CONTENT_DIR, mod);
    const enDir = resolve(dir, 'en');
    const files = readdirSync(dir)
      .filter((f) => f.endsWith('.json') && !f.endsWith('.meta.json'))
      .sort();

    const units = files.map((file, idx) => {
      const deUnit = readJson(resolve(dir, file));
      const enPath = resolve(enDir, file);
      const enUnit = existsSync(enPath) ? readJson(enPath) : null;
      const enLevelById = new Map((enUnit?.levels ?? []).map((l) => [l.id, l]));
      const keepDetails = idx >= files.length - 2;

      return {
        id: deUnit.id,
        module: deUnit.module,
        number: deUnit.number,
        title: {
          de: deUnit.title,
          en: enUnit?.title ?? deUnit.title,
        },
        summary: keepDetails
          ? {
              de: deUnit.summary,
              en: enUnit?.summary ?? deUnit.summary,
            }
          : { de: '', en: '' },
        concepts: keepDetails
          ? {
              de: (deUnit.concepts ?? []).slice(0, 4),
              en: (enUnit?.concepts ?? deUnit.concepts ?? []).slice(0, 4),
            }
          : { de: [], en: [] },
        levels: deUnit.levels.map((lvl) => {
          const enLvl = enLevelById.get(lvl.id);
          return {
            id: lvl.id,
            index: lvl.index,
            kind: lvl.kind,
            title: {
              de: lvl.title,
              en: enLvl?.title ?? lvl.title,
            },
            questionCount: lvl.questions.length,
          };
        }),
      };
    });

    modules[mod.toUpperCase()] = units;
  }
  return { modules };
}

/** 2. Demo-Wissensgraph-Ausschnitt rund um `ds-15-k19` (Distanz) in DE + EN. */
function buildDemoKnowledgeDs() {
  const prereqs = readJson(resolve(WISSEN_DIR, 'ds/_voraussetzungen.json'));
  const requiresMap = prereqs.requires ?? {};
  const aliases = prereqs.aliases ?? {};

  // Transitive Hülle ab ds-15-k19 (essential + background, inkl. Alias-Ziele), plus ausgewählte Begriffe aus ds-15
  const selectedIds = new Set(['ds-15-k19', 'ds-15-k01', 'ds-15-k17', 'ds-15-k20', 'ds-15-k22']);
  const queue = [...selectedIds];
  while (queue.length > 0) {
    const id = queue.shift();
    const canon = aliases[id];
    if (canon && !selectedIds.has(canon)) {
      selectedIds.add(canon);
      queue.push(canon);
    }
    for (const link of requiresMap[id] ?? []) {
      if (link.type === 'essential' || link.type === 'background') {
        if (!selectedIds.has(link.id)) {
          selectedIds.add(link.id);
          queue.push(link.id);
        }
        const linkCanon = aliases[link.id];
        if (linkCanon && !selectedIds.has(linkCanon)) {
          selectedIds.add(linkCanon);
          queue.push(linkCanon);
        }
      }
    }
  }

  const unitIds = [...new Set([...selectedIds].map((id) => id.slice(0, 5)))].sort();

  const buildForLocale = (locale) => {
    const units = [];
    for (const unitId of unitIds) {
      const deUnit = readJson(resolve(WISSEN_DIR, 'ds', `${unitId}.json`));
      const enUnitPath = resolve(WISSEN_DIR, 'ds/en', `${unitId}.json`);
      const enPrereqPath = resolve(WISSEN_DIR, 'ds/en', `${unitId}.prereqs.json`);
      const enUnit = locale === 'en' && existsSync(enUnitPath) ? readJson(enUnitPath) : null;
      const enPrereqs = locale === 'en' && existsSync(enPrereqPath) ? readJson(enPrereqPath) : null;

      const enEntryById = new Map((enUnit?.entries ?? []).map((e) => [e.id, e]));
      const enWhyByEdge = new Map(
        (enPrereqs?.translations ?? []).map((tr) => [`${tr.entryId}->${tr.id}:${tr.type}`, tr.why]),
      );

      const entries = deUnit.entries
        .filter((e) => selectedIds.has(e.id))
        .map((e) => {
          const localized = enEntryById.get(e.id) ?? e;
          const links = (requiresMap[e.id] ?? [])
            .filter((l) => selectedIds.has(l.id))
            .map((l) => ({
              id: l.id,
              type: l.type,
              why:
                locale === 'en'
                  ? enWhyByEdge.get(`${e.id}->${l.id}:${l.type}`) ?? l.why
                  : l.why,
              legacy: Boolean(l.legacy),
              locked: Boolean(l.locked),
            }));
          return {
            ...localized,
            requires: links,
          };
        });

      units.push({
        unitId: deUnit.unitId,
        unitNumber: deUnit.unitNumber,
        unitTitle: enUnit?.unitTitle ?? deUnit.unitTitle,
        overview: enUnit?.overview ?? deUnit.overview ?? null,
        entries,
      });
    }

    return {
      module: 'DS',
      units,
      aliases: prereqs.aliases ?? {},
    };
  };

  return {
    targetEntryId: 'ds-15-k19',
    de: buildForLocale('de'),
    en: buildForLocale('en'),
  };
}

/** 3. Demo-Frage `ds-15-l3-q07` + Level-Metadaten + Grundlagen-Begriffe (DE + EN). */
function buildDemoQuiz() {
  const deUnit = readJson(resolve(CONTENT_DIR, 'ds/15-gerichtete-graphen-und-wege.json'));
  const enUnit = readJson(resolve(CONTENT_DIR, 'ds/en/15-gerichtete-graphen-und-wege.json'));

  const deLevel = deUnit.levels.find((l) => l.id === 'ds-15-l3');
  const enLevel = enUnit.levels.find((l) => l.id === 'ds-15-l3');
  const deQuestion = deLevel?.questions.find((q) => q.id === 'ds-15-l3-q07');
  const enQuestion = enLevel?.questions.find((q) => q.id === 'ds-15-l3-q07');

  if (!deLevel || !deQuestion || !enLevel || !enQuestion) {
    throw new Error('ds-15-l3-q07 nicht in content/ds/ gefunden');
  }

  return {
    unit: {
      id: deUnit.id,
      number: deUnit.number,
      title: { de: deUnit.title, en: enUnit.title },
    },
    level: {
      id: deLevel.id,
      index: deLevel.index,
      kind: deLevel.kind,
      title: { de: deLevel.title, en: enLevel.title },
      unitId: deUnit.id,
      unitTitle: { de: deUnit.title, en: enUnit.title },
      module: 'DS',
    },
    question: {
      de: deQuestion,
      en: enQuestion,
    },
  };
}

const pathData = buildDemoPath();
const knowledgeDsData = buildDemoKnowledgeDs();
const quizData = buildDemoQuiz();

writeJson('demo-path.json', pathData);
writeJson('demo-knowledge-ds.json', knowledgeDsData);
writeJson('demo-quiz.json', quizData);

console.log(
  'Demo-Daten erzeugt:',
  `DS=${pathData.modules.DS.length}`,
  `EIP=${pathData.modules.EIP.length}`,
  `ERA=${pathData.modules.ERA.length}`,
  `Wissen-DS-Einträge=${knowledgeDsData.de.units.reduce((n, u) => n + u.entries.length, 0)}`,
  `Frage=${quizData.question.de.id}`,
);
