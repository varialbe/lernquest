import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const envFile = resolve(ROOT, '.env');
// Tests (Vitest) laden die echte .env nie – sonst gingen z. B. Telegram-Nachrichten raus
if (existsSync(envFile) && !process.env.VITEST) process.loadEnvFile(envFile);
process.env.TZ ??= 'Europe/Berlin';
process.env.DATABASE_PATH ??= resolve(ROOT, 'data/lernquest.db');

const env = (k: string, d: string) => process.env[k]?.trim() || d;
const engineDataDir = resolve(ROOT, env('ENGINE_DATA_DIR', 'data/engine'));

export const config = {
  root: ROOT,
  dataDir: resolve(ROOT, 'data'),
  engineDataDir,
  contentDir: resolve(ROOT, env('CONTENT_DIR', join(engineDataDir, 'content'))),
  promptsDir: resolve(ROOT, 'pipeline/prompts'),
  schemaFile: resolve(ROOT, 'pipeline/schemas/unit-output.schema.json'),
  bonusSchemaFile: resolve(ROOT, 'pipeline/schemas/bonus-output.schema.json'),
  knowledgeSchemaFile: resolve(ROOT, 'pipeline/schemas/knowledge-output.schema.json'),
  translationFieldsSchemaFile: resolve(ROOT, 'pipeline/schemas/translation-fields.schema.json'),
  prereqSchemaFile: resolve(ROOT, 'pipeline/schemas/prereq-output.schema.json'),
  markdownSchemaFile: resolve(ROOT, 'pipeline/schemas/markdown-output.schema.json'),
  /** Wissenssammlung: <ENGINE_DATA_DIR>/wissen/<modul>/<unit-id>.json */
  knowledgeDir: resolve(ROOT, env('KNOWLEDGE_DIR', join(engineDataDir, 'wissen'))),
  uploadsDir: join(engineDataDir, 'uploads'),
  /** Arbeitsordner für Codex/Uploads außerhalb von $HOME */
  engineWorkDir: resolve(ROOT, env('ENGINE_WORK_DIR', join(tmpdir(), 'lq-work'))),
  studiumRepo: env('STUDIUM_REPO', resolve(process.env.HOME ?? '~', 'studium')),
  studiumDirs: env('STUDIUM_DIRS', 'DS/01_Vorlesungen,EIP/01_Vorlesungen,ERA/01_Vorlesungen').split(',').map((s) => s.trim()),
  lernquestRepo: env('LERNQUEST_REPO', ROOT),
  regenerateOnModify: env('REGENERATE_ON_MODIFY', 'false') === 'true',
  /** Im Engine-Branch dauerhaft deaktiviert, damit nie nach GitHub gepusht wird */
  gitPush: false,
  codexBin: env('CODEX_BIN', 'codex'),
  codexModel: env('CODEX_MODEL', 'gpt-6-luna'),
  /** Für hochgeladene Nutzerinhalte gilt ausschließlich gpt-6-luna */
  engineCodexModel: 'gpt-6-luna',
  codexConvertEffort: env('CODEX_CONVERT_EFFORT', 'medium'),
  codexEffort: env('CODEX_EFFORT', 'xhigh'),
  codexReviewEffort: env('CODEX_REVIEW_EFFORT', 'high'),
  /** Blind-Test (Frage ohne Lernmaterial lösen) */
  codexBlindEffort: env('CODEX_BLIND_EFFORT', 'high'),
  dockerBin: env('DOCKER_BIN', 'docker'),
  sandboxImage: env('LQ_SANDBOX_IMAGE', 'lq-sandbox:latest'),
  /** Python für die Prüfskripte im Container */
  pythonBin: env('PYTHON_BIN', 'python3'),
  /** Blind-Test + Prüfskripte + Reparatur nach jeder Generierung */
  qualityGate: env('QUALITY_GATE', 'true') === 'true',
  codexTimeoutMs: Number(env('CODEX_TIMEOUT_MIN', '30')) * 60_000,
  workerPollMs: Number(env('WORKER_POLL_MS', '3000')),
  workerMaxConcurrent: 2,
  workerRateLimitCooldownMs: 20 * 60_000,
  workerFailedWorkRetentionMs: 7 * 24 * 60 * 60_000,
  host: env('PIPELINE_HOST', '127.0.0.1'),
  port: Number(env('PIPELINE_PORT', '3461')),
  token: env('PIPELINE_TOKEN', ''),
  promptVersion: 'v4-engine',
  questionsPerLevel: 11,
  bonusQuestions: 10,
  /** Praxis-Level (Bonus) für neue Units mitgenerieren */
  generateBonus: env('GENERATE_BONUS', 'true') === 'true',
  /** Wissenssammlung für neue Units mitgenerieren */
  generateKnowledge: env('GENERATE_KNOWLEDGE', 'true') === 'true',
  /** fehlende Wissenssammlungen, die ein normaler Lauf nebenbei nachholt */
  knowledgeCatchUp: Number(env('KNOWLEDGE_CATCH_UP', '3')),
  generateTranslations: env('GENERATE_TRANSLATIONS', 'true') === 'true',
  translateCatchUp: Number(env('TRANSLATE_CATCH_UP', env('KNOWLEDGE_CATCH_UP', '3'))),
  maxAttempts: 3,
};

/** Modul aus Pfad (erster Ordner), z. B. "DS/01_Vorlesungen/x.md" -> "DS" */
export const moduleOf = (path: string) => path.split('/')[0]!.toUpperCase();
