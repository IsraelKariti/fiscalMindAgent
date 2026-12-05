import type { LlmCallSpec } from '../src/llm/llmCall.js';
import { loadStage, STAGE_NAMES } from './stages.js';

/**
 * The "case book" of the report page: for every stage, every case of its case
 * file as written (input + expectations), the shared setup of the file, and
 * the request the harness sends for it — built here, now, by the stage's own
 * build() (the same call run.ts makes), with no model call.
 *
 * The request is the one the code builds TODAY: a results file made before a
 * prompt change was answered against an older prompt (the page says so).
 * Binary parts are never embedded: a file is shown as {mimeType, sizeBytes}
 * and the page links the case's file in evals/files/.
 */

export type RequestPart = { kind: 'text'; text: string } | { kind: 'file'; mimeType: string; sizeBytes: number };

export interface RequestView {
  /** Index into CaseBook.systems (one stage sends the same instructions for many cases). */
  system: number | null;
  parts: RequestPart[];
  /** Tool names; the full list is CaseBookStage.tools (the same for every case of a stage). */
  hasTools: boolean;
  temperature: number;
  loop: { terminalTools: string[]; correctiveNote: string | null } | null;
}

export interface CaseBookStage {
  /** Everything in the case file but `cases` (tax year, checklist, questions, templates...). */
  shared: Record<string, unknown>;
  /** The tools offered to the model (planner) — taken from the first case that has them. */
  tools: Array<{ name: string; description: string; parameters: unknown }> | null;
  /** The JSON schema the answer must satisfy — taken from the first case that has one. */
  answerSchema: unknown;
  cases: Array<{ id: string; notes: string | null; input: Record<string, unknown>; request: RequestView | null; buildError: string | null }>;
}

export interface CaseBook {
  builtAt: string;
  systems: string[];
  stages: Record<string, CaseBookStage>;
}

function partsOf(contents: LlmCallSpec['contents']): RequestPart[] {
  if (typeof contents === 'string') return [{ kind: 'text', text: contents }];
  const out: RequestPart[] = [];
  for (const turn of Array.isArray(contents) ? contents : [contents]) {
    if (typeof turn === 'string') {
      out.push({ kind: 'text', text: turn });
      continue;
    }
    const parts = (turn as { parts?: Array<{ text?: string; inlineData?: { mimeType?: string; data?: string } }> }).parts ?? [];
    for (const p of parts) {
      if (typeof p.text === 'string') out.push({ kind: 'text', text: p.text });
      else if (p.inlineData) out.push({ kind: 'file', mimeType: p.inlineData.mimeType ?? '', sizeBytes: Math.round(((p.inlineData.data?.length ?? 0) * 3) / 4) });
    }
  }
  return out;
}

export async function buildCaseBook(): Promise<CaseBook> {
  const book: CaseBook = { builtAt: new Date().toISOString(), systems: [], stages: {} };
  const systemIndex = (text: string | undefined): number | null => {
    if (!text) return null;
    const at = book.systems.indexOf(text);
    return at >= 0 ? at : book.systems.push(text) - 1;
  };
  for (const name of STAGE_NAMES) {
    const loaded = loadStage(name);
    const stage: CaseBookStage = { shared: loaded.ctx, tools: null, answerSchema: null, cases: [] };
    let prepareError: string | null = null;
    try {
      await loaded.stage.prepare?.();
    } catch (err) {
      prepareError = err instanceof Error ? err.message : String(err);
    }
    for (const c of loaded.cases) {
      const { id, notes, ...input } = c as { id: string; notes?: string } & Record<string, unknown>;
      let request: RequestView | null = null;
      let buildError: string | null = prepareError;
      if (!prepareError) {
        try {
          const { spec } = loaded.stage.build(c, loaded.ctx);
          stage.tools ??= spec.tools ?? null;
          stage.answerSchema ??= spec.responseJsonSchema ?? null;
          request = {
            system: systemIndex(spec.systemInstruction),
            parts: partsOf(spec.contents),
            hasTools: Boolean(spec.tools?.length),
            temperature: spec.temperature,
            loop: spec.execute ? { terminalTools: spec.terminalTools ?? [], correctiveNote: spec.correctiveNote ?? null } : null,
          };
        } catch (err) {
          buildError = err instanceof Error ? err.message : String(err);
        }
      }
      stage.cases.push({ id, notes: notes ?? null, input, request, buildError });
    }
    book.stages[name] = stage;
  }
  return book;
}
