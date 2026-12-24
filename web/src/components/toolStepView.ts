import { toolCallCopyText } from './callLink.js';
import { isPlannerToolStep, toolRefusalOf } from './stepGlyph.js';

/**
 * What the modal of a tool-call step shows above its rows (openspec
 * `conversation-trace`, "The modal of a tool-call step shows the call, the
 * answer and the refusal"): why a refused call was refused, the call as the
 * model sent it, and the text the model received back. Pure, so the three
 * shapes of a step (refused, ran, stored before the call was kept) are tested
 * without a browser.
 */
export interface ToolStepView {
  /** Set on a call the code refused. */
  refusal: {
    /** The code check that refused the call; null when the step names none (a step stored before, a text no check wrote). */
    check: { id: string; nameHe: string | null; checksHe: string | null; href: string | null } | null;
    /** What the call was about, by name: the document, the row it was added under, the file. */
    subjects: { kind: 'document' | 'anchor' | 'file'; name: string }[];
  } | null;
  /** The tool as the model called it and its parameters as sent; null on a step stored before they were kept. */
  call: { name: string; args: Record<string, unknown> } | null;
  /** The exact text the model received back for the call; null when the step holds none. */
  answer: string | null;
}

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The fields of a served step this view reads (api.ts, `AdminConversationStep`). */
interface StepLike {
  action: string;
  detail: Record<string, unknown>;
  refusedCheck?: { id: string; nameHe: string | null; checksHe: string | null; agentType: string | null } | null;
}

/** The view of a tool-call step; null for any other step. */
export function toolStepViewOf(step: StepLike): ToolStepView | null {
  if (!isPlannerToolStep(step.action)) return null;
  const d = step.detail;
  const refused = toolRefusalOf(step) !== null;
  const check = step.refusedCheck ?? null;
  const subjects: NonNullable<ToolStepView['refusal']>['subjects'] = [];
  for (const [key, kind] of [['name', 'document'], ['anchorName', 'anchor'], ['fileName', 'file']] as const) {
    const name = text(d[key]);
    if (name) subjects.push({ kind, name });
  }
  return {
    refusal: refused
      ? {
          check: check ? { id: check.id, nameHe: check.nameHe, checksHe: check.checksHe, href: check.agentType ? `#/agents/${check.agentType}/checks/${check.id}` : null } : null,
          subjects,
        }
      : null,
    call: isRecord(d['args']) ? { name: text(d['tool']) ?? step.action, args: d['args'] } : null,
    answer: text(d['result']),
  };
}

/** What the copy button of the "what the model sent" box copies: the tool name, then its parameters as JSON. */
export function toolStepCallCopyText(call: NonNullable<ToolStepView['call']>): string {
  return toolCallCopyText(call.name, call.args, undefined);
}

/**
 * True when the grey reason line under the title would repeat what a part
 * below already shows: on a refused call (the answer part holds the refusal),
 * and on a call whose answer starts with its reason.
 */
export function reasonShownBelow(view: ToolStepView | null, reason: string | null): boolean {
  if (!view || reason === null) return false;
  if (view.refusal) return true;
  return view.answer !== null && view.answer.startsWith(reason);
}
