import { validateEvidence, type DecisionContext, type DocumentFetchDecision, type MatchedFile, type NormalizedChanges, type QuoteEvidence, type TeamQuestionDecision } from '../../declarationOfCapital/decisionSchema.js';
import type { Judged, JudgedMessage, LiveGoalState, RecordedAnswer, ReminderStep, RunJudgeState } from '../../declarationOfCapital/decisionJudge.js';
import { evidenceOf, type DecisionTool, type DecisionToolName, type ParsedToolCall } from '../../declarationOfCapital/decisionTools.js';
import type { ClientFileRow } from '../../../db/types.js';
import type { AnnualReportToolName } from './names.js';
import { REFUSAL_TEXT_LIMIT } from '../../shared/checkFailure.js';

/** One line of the client's list, as the checks read it. */
export interface ListLine {
  id: string;
  name: string;
  status: string;
  typeKey: string | null;
  /** The document type allows more than one document. */
  multiInstance: boolean;
}

/**
 * What a check may read besides the call's own parameters: the state of the
 * client at this moment and what the run already did. Never the other calls of
 * the step.
 */
export interface ToolView {
  /** The window, the templates, the questions, the client's messages, the reminder that waits. */
  ctx: DecisionContext;
  lines: readonly ListLine[];
  files: readonly ClientFileRow[];
  state: RunJudgeState;
  /** What completion is judged on. */
  live: LiveGoalState;
  /** What started this run. */
  trigger: string | null;
}

/** What an accepted call asks the engine to do. The engine writes; a check never does. */
export type ToolAction =
  | { kind: 'record_answer'; answer: RecordedAnswer }
  | { kind: 'change_list'; changes: NormalizedChanges }
  /** One of the two is set: a file for a document, or a document the client says the office already has. */
  | { kind: 'receive'; file: MatchedFile | null; outsideDocumentId: string | null }
  | { kind: 'ask_office'; question: TeamQuestionDecision }
  | { kind: 'reminder'; step: ReminderStep }
  | { kind: 'website_download'; decision: DocumentFetchDecision }
  | { kind: 'message'; message: JudgedMessage }
  /** The next message of the questionnaire, with the model's short reply before it. */
  | { kind: 'ask_question'; reply: string; reasoning: string }
  | { kind: 'finish'; reasoning: string }
  | { kind: 'declined'; reasoning: string }
  | { kind: 'no_message'; reason: string };

/**
 * One tool that works alone (openspec `annual-report-planner-tools`): its
 * definition and its check in one place. `check` is pure — it reads the call's
 * own parameters and the view, and returns what to do or the refusal the model
 * is answered with — so the live system, the AI tests and the unit tests run
 * the same one.
 */
export interface StandaloneTool extends DecisionTool {
  name: AnnualReportToolName;
  sharedName: DecisionToolName;
  /** An accepted call ends the run; it must be the only call of its step. */
  endsRun: boolean;
  check(call: ParsedToolCall, view: ToolView): Judged<ToolAction>;
}

export const refuse = (refusal: string): { ok: false; refusal: string } => ({ ok: false, refusal });
export const accept = (value: ToolAction): { ok: true; value: ToolAction } => ({ ok: true, value });

/** A text parameter, trimmed. */
export const text = (call: ParsedToolCall, key: string): string => String(call.args[key] ?? '').trim();

/** Turns a judged value into the action it asks for. */
export function toAction<T>(judged: Judged<T>, action: (value: T) => ToolAction): Judged<ToolAction> {
  return judged.ok ? accept(action(judged.value)) : judged;
}

/** Runs a rule that throws its refusal. */
export function attempt(rule: () => ToolAction): Judged<ToolAction> {
  try {
    return accept(rule());
  } catch (err) {
    return refuse((err instanceof Error ? err.message : String(err)).slice(0, REFUSAL_TEXT_LIMIT));
  }
}

/** The client's quote of a call, found in the cited message; throws the refusal otherwise. */
export function clientQuote(call: ParsedToolCall, view: ToolView, what: string): QuoteEvidence {
  return validateEvidence(evidenceOf(call.args), view.ctx.intake?.inboundTexts ?? new Map<string, string>(), what);
}

/** Said in the descriptions of the tools that end the run. */
export const ENDS_ALONE = 'It must be the only call of its step: make every other call first, read the results, and call this one alone in a later step.';
