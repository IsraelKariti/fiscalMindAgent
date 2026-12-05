import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

/**
 * Starts evals/run.ts as a child process for the report server (evals/serve.ts)
 * and follows it through its console lines: the "Run" control of the page. One
 * run at a time. The child is the same command a terminal run is
 * (`node --import tsx evals/run.ts --stages .. --models .. [--cases ..] --out ..`),
 * so the keys (evals/keys.ts), the spend cap and the results file are the same.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const RESULTS = path.join(HERE, 'results');

export type Provider = 'gemini' | 'openai' | 'anthropic';

/**
 * The environment a run starts with: the process's own, with the repo's .env
 * read again on top — a key added to .env after the server started counts.
 */
export function freshEnv(): Record<string, string | undefined> {
  const file = path.join(ROOT, '.env');
  return { ...process.env, ...(fs.existsSync(file) ? dotenv.parse(fs.readFileSync(file)) : {}) };
}

/** Whether a run could call the provider now — the rule of evals/keys.ts: Anthropic on the harness's own key only. */
export function providerHasKey(provider: Provider, env: Record<string, string | undefined> = freshEnv()): boolean {
  const set = (name: string): boolean => Boolean(env[name]?.trim());
  if (provider === 'anthropic') return set('EVALS_ANTHROPIC_API_KEY');
  if (provider === 'openai') return set('EVALS_OPENAI_API_KEY') || set('OPENAI_API_KEY');
  return set('EVALS_GEMINI_API_KEY') || set('GEMINI_API_KEY');
}

export interface RunStatus {
  state: 'idle' | 'running' | 'finished' | 'failed' | 'stopped';
  stage: string | null;
  model: string | null;
  /** The case ids asked for; null = every case of the stage. */
  cases: string[] | null;
  total: number;
  done: number;
  passed: number;
  failed: number;
  errors: number;
  costUsd: number;
  startedAt: string | null;
  endedAt: string | null;
  /** The results file (a name in evals/results/), readable while the run goes: run.ts rewrites it after every case. */
  outFile: string | null;
  /** Why a run failed to finish (the last error line of the child). */
  message: string | null;
  lastLines: string[];
}

const idle: RunStatus = {
  state: 'idle', stage: null, model: null, cases: null, total: 0, done: 0, passed: 0, failed: 0, errors: 0, costUsd: 0,
  startedAt: null, endedAt: null, outFile: null, message: null, lastLines: [],
};

let status: RunStatus = { ...idle };
let child: ChildProcess | null = null;

export const runStatus = (): RunStatus => status;

const CASE_LINE = /^\[evals\] \S+ \S+ \S+ (PASS|FAIL|ERROR) /;
const COST = / \$(\d+\.\d+)/;

function readLine(line: string): void {
  if (line.trim() === '') return;
  status.lastLines = [...status.lastLines, line.slice(0, 400)].slice(-40);
  const m = CASE_LINE.exec(line);
  if (!m) return;
  status.done += 1;
  if (m[1] === 'PASS') status.passed += 1;
  else if (m[1] === 'FAIL') status.failed += 1;
  else status.errors += 1;
  const cost = COST.exec(line);
  if (cost) status.costUsd += Number(cost[1]);
}

/** Splits a stream into lines (a chunk may end in the middle of one). */
function lines(onLine: (line: string) => void): (chunk: Buffer) => void {
  let rest = '';
  return (chunk) => {
    const parts = (rest + chunk.toString('utf8')).split(/\r?\n/);
    rest = parts.pop() ?? '';
    for (const p of parts) onLine(p);
  };
}

export function startRun(req: { stage: string; model: string; cases: string[] | null }): RunStatus {
  if (child) throw new Error('a run is already going');
  const all = (JSON.parse(fs.readFileSync(path.join(HERE, 'cases', `${req.stage}.json`), 'utf8')) as { cases: { id: string }[] }).cases.map((c) => c.id);
  const wanted = req.cases ? all.filter((id) => req.cases!.includes(id)) : all;
  const unknown = (req.cases ?? []).filter((id) => !all.includes(id));
  if (unknown.length) throw new Error(`unknown case id: ${unknown.join(', ')}`);
  if (wanted.length === 0) throw new Error('no case to run');

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outFile = `run-${stamp}.json`;
  const args = ['--import', 'tsx', path.join('evals', 'run.ts'), '--stages', req.stage, '--models', req.model, '--out', path.join(RESULTS, outFile)];
  if (req.cases) args.push('--cases', wanted.join(','));
  status = { ...idle, state: 'running', stage: req.stage, model: req.model, cases: req.cases ? wanted : null, total: wanted.length, startedAt: new Date().toISOString(), outFile, lastLines: [] };
  const proc = spawn(process.execPath, args, { cwd: ROOT, env: freshEnv(), windowsHide: true });
  child = proc;
  let lastError: string | null = null;
  proc.stdout.on('data', lines(readLine));
  proc.stderr.on('data', lines((line) => {
    readLine(line);
    if (/^\s*Error: /.test(line)) lastError = line.trim().replace(/^Error: /, '');
  }));
  const end = (state: RunStatus['state'], message: string | null): void => {
    if (child !== proc) return;
    child = null;
    status = { ...status, state: status.state === 'stopped' ? 'stopped' : state, endedAt: new Date().toISOString(), message };
  };
  proc.on('error', (err) => end('failed', err.message));
  proc.on('exit', (code) => end(code === 0 ? 'finished' : 'failed', code === 0 ? null : (lastError ?? `the run ended with exit code ${code}`)));
  return status;
}

/** Stops the run; the cases already answered stay in the results file. */
export function stopRun(): RunStatus {
  if (child) {
    status = { ...status, state: 'stopped' };
    child.kill();
  }
  return status;
}
