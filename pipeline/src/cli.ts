import './config.ts';
import { getDb } from '@lernquest/api/db';
import { startWorker } from './worker.ts';

const [cmd = 'help', ...rest] = process.argv.slice(2);

const DISABLED_STUDIUM_COMMANDS = new Set([
  'run',
  'backfill',
  'dry-run',
  'regenerate',
  'bonus',
  'knowledge',
  'audit',
  'watchdog',
  'telegram-setup',
  'translate',
  'translate-check',
  'proofread',
  'prereqs-migrate',
]);

if (cmd === 'worker') {
  const controller = startWorker(getDb());
  let shuttingDown = false;
  const shutdown = async (sig: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[worker] ${sig} empfangen – fahre sauber herunter…`);
    await controller.stop();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  await new Promise(() => {});
}

if (DISABLED_STUDIUM_COMMANDS.has(cmd)) {
  console.error(`Das Kommando "${cmd}" für das Studium-Repo ist im LernQuest-Engine-Branch deaktiviert (kein GitHub-Sync/Push).`);
  console.error('Starte stattdessen den Upload-Worker mit: node --import tsx src/worker.ts (oder pnpm pipeline worker).');
  process.exit(1);
}

if (cmd === 'wissen-check') {
  const { allContentUnits } = await import('./knowledge.ts');
  const { checkKnowledge } = await import('./prereqs.ts');
  const problems = checkKnowledge(allContentUnits());
  if (problems.length) {
    console.log(`✗ ${problems.length} Problem(e):`);
    for (const x of problems) console.log(`  - ${x}`);
  } else console.log('✓ Wissenssammlung und Voraussetzungen sind für alle Units aktuell.');
  process.exit(problems.length ? 1 : 0);
}
if (cmd === 'prereqs-eval') {
  const { evaluatePrereqs } = await import('./prereq-eval.ts');
  const graphFlag = rest.indexOf('--graph');
  const graphDir = graphFlag >= 0 ? rest[graphFlag + 1] : undefined;
  const report = evaluatePrereqs(graphDir);
  console.log(report.text);
  process.exit(0);
}
if (cmd === 'lint') {
  const { lintAll } = await import('./lint.ts');
  const issues = lintAll();
  if (rest.includes('--json')) console.log(JSON.stringify(issues, null, 1));
  else {
    for (const i of issues) console.log(`✗ ${i.kind} · ${i.file} · ${i.path} · ${i.detail}\n    ${i.text.replace(/\n/g, '⏎')}`);
    const kinds = Object.entries(issues.reduce<Record<string, number>>((acc, i) => ({ ...acc, [i.kind]: (acc[i.kind] ?? 0) + 1 }), {}));
    console.log(issues.length ? `${issues.length} Problem(e): ${kinds.map(([k, n]) => `${k} ${n}`).join(', ')}` : '✓ Keine Formatierungsprobleme.');
  }
  process.exit(rest.includes('--strict') && issues.length ? 1 : 0);
}

console.log(`LernQuest Engine Worker & Werkzeuge

  pnpm pipeline worker              Upload-Worker starten (oder: node --import tsx src/worker.ts)
  pnpm pipeline wissen-check        Wissenssammlungen und Voraussetzungen in ENGINE_DATA_DIR prüfen
  pnpm pipeline lint [--strict]     Formeln/Markdown in ENGINE_DATA_DIR prüfen
  pnpm pipeline prereqs-eval        Graph-Evaluation gegen das Gold-Set`);
process.exit(cmd === 'help' ? 0 : 1);
