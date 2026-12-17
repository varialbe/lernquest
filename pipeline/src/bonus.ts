import { BONUS_KIND, LEVEL_TITLES, moduleInfo, Unit, type Question } from '@lernquest/shared';
import { codexJson } from './codex.ts';
import { config } from './config.ts';
import { FENCE, fill, formatHeadings, normalizeQuestion, template, type RawQuestion } from './generate.ts';
import type { Heading } from './obsidian.ts';

type RawBonus = { title: string; questions: RawQuestion[]; review: { checked: number; fixed: number; removed: number; notes: string } };

export type BonusResult = { unit: Unit; dropped: string[]; tokens: number; review: RawBonus['review']; raws: Map<string, RawQuestion> };

/**
 * Praxis-Level (Bonus): Anwendungsfragen aus der echten Welt + Schätzfragen mit Schieberegler.
 * Generieren (CODEX_EFFORT) → Prüfen (CODEX_REVIEW_EFFORT) → als 5. Level an die Unit hängen.
 */
/** Verteilt Schätzfragen gleichmäßig über das Level (sonst kämen sie alle am Ende) und nummeriert die ids neu. */
export function spreadEstimates(qs: Question[], levelId: string): Question[] {
  const est = qs.filter((q) => q.type === 'estimate');
  const rest = qs.filter((q) => q.type !== 'estimate');
  const slots = new Set(est.map((_, j) => Math.floor(((j + 1) * qs.length) / (est.length + 1))));
  const out = qs.map((_, i) => (slots.has(i) ? est.shift() : rest.shift()) ?? est.shift() ?? rest.shift()!);
  return out.map((q, i) => ({ ...q, id: `${levelId}-q${String(i + 1).padStart(2, '0')}` }));
}

export type BonusOptions = {
  targetQuestions?: number;
  minQuestions?: number;
  minEstimates?: number;
  untrusted?: boolean;
  checkCancelled?: () => void;
};

export async function generateBonus(
  unit: Unit,
  note: { text: string; headings: Heading[] } | null,
  workDir: string,
  log: (m: string) => void,
  opts: BonusOptions = {},
): Promise<BonusResult> {
  const mod = unit.module;
  const headings = note?.headings ?? [];
  const targetQuestions = opts.targetQuestions ?? config.bonusQuestions;
  const minQuestions = opts.minQuestions ?? 8;
  const minEstimates = opts.minEstimates ?? 2;
  const estimateCount = Math.max(minEstimates, Math.round(targetQuestions * 0.35));
  const appCount = Math.max(1, targetQuestions - estimateCount);
  const untrusted = opts.untrusted ?? false;
  const vars = {
    MODULE: mod,
    MODULE_NAME: moduleInfo(mod).name,
    FILE: unit.source.file,
    UNIT_TITLE: unit.title,
    UNIT_SUMMARY: unit.summary,
    CONCEPTS: unit.concepts.join(', '),
    KEY_FACTS: unit.keyFacts.map((f) => `- ${f}`).join('\n'),
    HEADINGS: formatHeadings(headings),
    QUESTIONS: String(targetQuestions),
    APP_COUNT: String(appCount),
    ESTIMATE_COUNT: String(estimateCount),
    MIN_QUESTIONS: String(minQuestions),
    MIN_ESTIMATES: String(minEstimates),
    SOURCE: note ? `${FENCE}markdown\n${note.text.slice(0, 60_000)}\n${FENCE}` : '_(Lernmaterial nicht mehr verfügbar – nutze Zusammenfassung und Kernaussagen)_',
  };

  opts.checkCancelled?.();
  log(`  → Praxis-Level (effort ${config.codexEffort})`);
  const draft = await codexJson({ prompt: fill(template('generate-bonus.md'), vars), effort: config.codexEffort, workDir, label: 'bonus-generate', log, schema: config.bonusSchemaFile, untrusted });
  opts.checkCancelled?.();
  log(`  → Praxis-Review (effort ${config.codexReviewEffort})`);
  const reviewed = await codexJson({
    prompt: fill(template('review-bonus.md'), { ...vars, LEVEL_JSON: JSON.stringify(draft.data, null, 1) }),
    effort: config.codexReviewEffort,
    workDir,
    label: 'bonus-review',
    log,
    schema: config.bonusSchemaFile,
    untrusted,
  });

  const raw = reviewed.data as RawBonus;
  const dropped: string[] = [];
  const qs: Question[] = [];
  const raws = new Map<string, RawQuestion>();
  for (const rq of raw.questions ?? []) {
    if (!['single', 'multi', 'truefalse', 'estimate'].includes(rq.type)) {
      dropped.push(`bonus: Typ ${rq.type} im Praxis-Level nicht vorgesehen`);
      continue;
    }
    const qid = `${unit.id}-l5-q${String(qs.length + 1).padStart(2, '0')}`;
    const r = normalizeQuestion(rq, qid, { file: unit.source.file, headings, knownFiles: [unit.source.file], fallbackConcept: unit.concepts[0] ?? unit.title });
    if (r.ok) {
      qs.push(r.question);
      raws.set(r.question.prompt, rq);
    } else dropped.push(`bonus: ${r.error}`);
    if (qs.length === 12) break;
  }
  if (qs.length < minQuestions) throw new Error(`Praxis-Level hat nur ${qs.length} gültige Fragen (mind. ${minQuestions}): ${dropped.slice(0, 3).join(' | ')}`);

  const level = { id: `${unit.id}-l5`, index: 5, kind: BONUS_KIND, title: raw.title?.trim().slice(0, 80) || LEVEL_TITLES.bonus, questions: spreadEstimates(qs, `${unit.id}-l5`) };
  const next = Unit.parse({ ...unit, levels: [...unit.levels.slice(0, 4), level] });
  return { unit: next, dropped, tokens: draft.tokens + reviewed.tokens, review: raw.review, raws };
}
