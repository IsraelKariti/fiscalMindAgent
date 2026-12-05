import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReport } from './report.js';
import { freshEnv, providerHasKey, runStatus, startRun, stopRun } from './runner.js';
import { LLM_MODEL_OPTIONS, providerForModel } from '../src/llm/modelCatalog.js';

/**
 * Optional: serves the evals report on its own port (default 3211 - the app's
 * web process is on PORT, the GUI on GUI_PORT; no clash). Every page load
 * rebuilds report.html from evals/results/latest.json, so a run in progress
 * can be watched by refreshing. `npx tsx evals/serve.ts` -> http://127.0.0.1:3211
 * The report itself is a plain file (evals/results/report.html) and opens without this server.
 *
 * Served this way the page can also START a run (evals/runner.ts): pick a
 * model, run a stage or chosen cases, follow the progress, stop it.
 *   GET  /api/run        the status of the run (idle when none)
 *   POST /api/run        { stage, model, cases?: string[] } starts one (409 while one is going)
 *   POST /api/run/stop   stops it
 * The server listens on 127.0.0.1 only, and a POST must come from this page
 * (Origin check): another site open in the browser cannot start a paid run.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RESULTS = path.join(HERE, 'results');
const PORT = Number(process.env.EVALS_PORT ?? 3211);
const ORIGINS = new Set([`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`]);
const STAGES = fs.readdirSync(path.join(HERE, 'cases')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));

/** What the page needs for its Run control: every catalog model, and whether a run can call it now. */
function runnerOptions(): { models: Array<{ id: string; provider: string; available: boolean }>; maxSpendUsd: number } {
  const env = freshEnv();
  return {
    models: LLM_MODEL_OPTIONS.map((id) => ({ id, provider: providerForModel(id), available: providerHasKey(providerForModel(id), env) })),
    maxSpendUsd: Number(env.EVALS_MAX_SPEND_USD ?? '30'),
  };
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk: Buffer) => {
      body += chunk.toString('utf8');
      if (body.length > 100_000) reject(new Error('body too large'));
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

async function api(req: http.IncomingMessage, res: http.ServerResponse, name: string): Promise<void> {
  const send = (code: number, body: unknown): void => {
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'GET' && name === 'api/run') return send(200, runStatus());
  if (req.method !== 'POST') return send(405, { error: 'method not allowed' });
  if (!ORIGINS.has(req.headers.origin ?? '')) return send(403, { error: 'a run can be started from the report page only' });
  if (name === 'api/run/stop') return send(200, stopRun());
  if (name !== 'api/run') return send(404, { error: 'not found' });
  try {
    const body = JSON.parse(await readBody(req)) as { stage?: unknown; model?: unknown; cases?: unknown };
    const stage = typeof body.stage === 'string' ? body.stage : '';
    const model = typeof body.model === 'string' ? body.model : '';
    if (!STAGES.includes(stage)) return send(400, { error: `unknown stage "${stage}"` });
    if (!(LLM_MODEL_OPTIONS as readonly string[]).includes(model)) return send(400, { error: `unknown model "${model}"` });
    if (!providerHasKey(providerForModel(model))) return send(400, { error: `no API key for ${providerForModel(model)} — set ${providerForModel(model) === 'anthropic' ? 'EVALS_ANTHROPIC_API_KEY' : `EVALS_${providerForModel(model).toUpperCase()}_API_KEY`} in .env` });
    const cases = Array.isArray(body.cases) && body.cases.length > 0 ? body.cases.filter((x): x is string => typeof x === 'string') : null;
    if (runStatus().state === 'running') return send(409, { error: 'a run is already going' });
    return send(200, startRun({ stage, model, cases }));
  } catch (err) {
    return send(400, { error: err instanceof Error ? err.message : String(err) });
  }
}

http
  .createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://x');
      const name = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'report.html';
      if (name.startsWith('api/')) return api(req, res, name);
      if (name === 'report.html') {
        const wanted = url.searchParams.get('run');
        const src = path.join(RESULTS, wanted ? path.basename(wanted) : 'latest.json');
        if (!fs.existsSync(src)) {
          res.writeHead(404);
          res.end(`no results file: ${src}`);
          return;
        }
        // Every results file, newest first: the page's run picker (?run=<name>).
        const runFiles = fs
          .readdirSync(RESULTS)
          .filter((f) => f.endsWith('.json'))
          .map((f) => ({ f, at: fs.statSync(path.join(RESULTS, f)).mtimeMs }))
          .sort((a, b) => b.at - a.at)
          .map((x) => x.f);
        await buildReport(src, path.join(RESULTS, 'report.html'), { runFiles, runner: runnerOptions() });
      }
      // A case's test document (evals/files/), linked and embedded by the case view as ../files/<name>.
      if (name.startsWith('files/')) {
        const doc = path.join(HERE, 'files', path.basename(name));
        if (!fs.existsSync(doc)) {
          res.writeHead(404);
          res.end('not found');
          return;
        }
        const type = doc.endsWith('.pdf') ? 'application/pdf' : doc.endsWith('.png') ? 'image/png' : /\.jpe?g$/.test(doc) ? 'image/jpeg' : 'application/octet-stream';
        res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
        fs.createReadStream(doc).pipe(res);
        return;
      }
      const file = path.join(RESULTS, path.basename(name));
      if (!fs.existsSync(file)) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': name.endsWith('.json') ? 'application/json' : 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    })().catch((err: unknown) => {
      res.writeHead(500);
      res.end(err instanceof Error ? err.message : String(err));
    });
  })
  .listen(PORT, '127.0.0.1', () => console.log(`evals report: http://127.0.0.1:${PORT}/`));
