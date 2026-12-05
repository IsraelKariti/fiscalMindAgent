import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeCost, getPricingForModel } from '../src/llm/pricing.js';

/**
 * Turns a results JSON (evals/run.ts output) into one self-contained HTML page:
 * evals/results/report.html - a tab per stage, a table of every model, and the
 * cases of the stage. No server: open the file.
 *
 *   npx tsx evals/report.ts                          # evals/results/latest.json -> evals/results/report.html
 *   npx tsx evals/report.ts --in evals/results/run-2026-09-11T09-16-31.json --out /tmp/r.html
 *
 * Cost is recomputed here from the stored tokens with the current LiteLLM price
 * table (src/llm/pricing.ts), so a model priced after the run still gets a
 * cost. run.ts calls buildReport() at the end of every run. The page also gets the case book
 * (evals/caseBook.ts): every case of every stage with its input and the request built for it.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = path.join(HERE, 'report-template.html');

interface ReportRow {
  model: string;
  error: string | null;
  costUsd: number | null;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  cachedTokens: number;
}

export async function buildReport(inFile: string, outFile: string, opts: { runFiles?: string[]; runner?: unknown } = {}): Promise<string> {
  const run = JSON.parse(fs.readFileSync(inFile, 'utf8')) as { models?: string[]; results: ReportRow[]; pricing?: Record<string, unknown>; caseBook?: unknown; runFile?: string; runFiles?: string[]; runner?: unknown };
  for (const r of run.results) {
    if ((r.costUsd === null || r.costUsd === undefined) && !r.error) {
      const pricing = await getPricingForModel(r.model);
      if (pricing) r.costUsd = computeCost(pricing, { inputTokens: r.inputTokens, outputTokens: r.outputTokens, thinkingTokens: r.thinkingTokens, cachedTokens: r.cachedTokens });
    }
  }
  run.pricing = {};
  for (const m of run.models ?? []) run.pricing[m] = await getPricingForModel(m);
  // The case book (every case as written + the request built for it now). stages.ts pulls the platform's
  // modules in, one of which opens a Redis client at import: isolate.ts closes it first, like run.ts does.
  const { quietRedis } = await import('./isolate.js');
  quietRedis();
  const { buildCaseBook } = await import('./caseBook.js');
  run.caseBook = await buildCaseBook();
  run.runFile = path.basename(inFile);
  run.runFiles = opts.runFiles ?? [];
  // Set by serve.ts only: the models a run can be started with from the page (absent = a plain file, no Run control).
  run.runner = opts.runner ?? null;
  const json = JSON.stringify(run).replace(/<\//g, '<\\/');
  const html = fs.readFileSync(TEMPLATE, 'utf8').replace('/*__DATA__*/null', json);
  fs.writeFileSync(outFile, html);
  return outFile;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name: string, fallback: string): string => (args.includes(name) ? args[args.indexOf(name) + 1]! : fallback);
  const inFile = path.resolve(opt('--in', path.join(HERE, 'results', 'latest.json')));
  const outFile = path.resolve(opt('--out', path.join(path.dirname(inFile), 'report.html')));
  console.log(`report: ${await buildReport(inFile, outFile)}`);
  process.exit(0);
}
