import { isQuarantined, isSplitParent } from '../shared/fileEvidence.js';
import { judgeGoalComplete } from './decisionJudge.js';
import { offeredName, type ParsedToolCall } from './decisionTools.js';
import { stepOf, type QuestionnaireState } from '../annualReport/questionnaire.js';
import type { ToolView } from '../annualReport/tools/types.js';

/** What one call of a step came to, as far as the next step depends on it. */
export interface CallOutcome {
  call: ParsedToolCall;
  refused: boolean;
  /** What happened that may call for a next step; null when nothing of these cases. */
  event: CallEvent | null;
}

export type CallEvent = { kind: 'answer_recorded'; questionKey: string } | { kind: 'summary_approved' } | { kind: 'file_rejected' } | { kind: 'office_asked' };

/** At most this many lines are named in one instruction: a question decides a few types. */
const MAX_LINES = 8;

/**
 * The instruction that ends a call's result and names the next step (openspec
 * `annual-report-planner-tools`, "A result names the next step"). Runs after
 * all the calls of the step, on the state they left, so it never names a thing
 * another call of the step already did. Only a few cases have one; every other
 * result stays as it is. It is advice: the rules are checked by code whether
 * or not the model follows it. It names ids and list names only, never a text
 * of the client or of a file.
 */
export function nextStepHints(outcomes: readonly CallOutcome[], view: ToolView, decides: (questionKey: string) => readonly string[]): Map<ParsedToolCall, string> {
  const hints = new Map<ParsedToolCall, string>();
  const name = (shared: Parameters<typeof offeredName>[0]): string => offeredName(shared, view.ctx.tools);
  for (const { call, refused, event } of outcomes) {
    if (refused || event === null) continue;
    if (event.kind === 'file_rejected') {
      hints.set(call, 'NEXT STEP: tell the client these reasons in your message and ask for a corrected document.');
    } else if (event.kind === 'office_asked') {
      hints.set(call, 'NEXT STEP: in your message, tell the client that the office is being consulted.');
    } else if (event.kind === 'summary_approved') {
      hints.set(call, `NEXT STEP: go on to the documents. Settle what the stored answers and the waiting files already decide, then ask the client about the first lines that are still open.`);
    } else if (view.ctx.questionnaire && !view.ctx.questionnaire.approved) {
      hints.set(call, `NEXT STEP: ${dueInWords(view.ctx.questionnaire)}. Once every answer in the client's message is recorded, end the run with ${name('ask_next_questionnaire_question')}, alone, in your next step.`);
    } else {
      const types = new Set(decides(event.questionKey));
      const open = view.lines.filter((l) => l.status === 'unresolved' && l.typeKey !== null && types.has(l.typeKey));
      if (open.length === 0) continue;
      const lines = open.slice(0, MAX_LINES).map((l) => `${l.id} (${l.name})`).join('; ');
      hints.set(
        call,
        `NEXT STEP: this question decides lines that are still open: ${lines}. Settle each line the answer covers — ${name('add_instance')} for a document the client has, ${name('set_required')} for one they do not have — and ask the client about a line the answer does not cover.`,
      );
    }
  }
  const last = outcomes.filter((o) => !o.refused).at(-1);
  if (last && !hints.has(last.call) && nothingIsOpen(view)) {
    hints.set(last.call, `NEXT STEP: nothing is open any more. Finish the collection: call ${name('goal_complete')}, alone, in your next step.`);
  }
  return hints;
}

/** What code sends next while the questionnaire is open. */
function dueInWords(questionnaire: QuestionnaireState): string {
  const step = stepOf(questionnaire);
  if (step.kind === 'ask') return `the question ${step.question.key} is due next`;
  return step.kind === 'summary' ? 'every question is answered, so the summary is due next' : 'the question what to correct is due next';
}

/**
 * Whether the run may finish now: completion would be accepted (the same check
 * that judges the finishing tool), no received file waits without a line, and
 * the run did not just ask the office something the client must hear about.
 */
function nothingIsOpen(view: ToolView): boolean {
  if (view.state.asked || !view.live.hasDocuments) return false;
  if (!judgeGoalComplete({ name: 'goal_complete', args: {} }, view.live, view.state, view.ctx.tools).ok) return false;
  return !view.files.some((f) => f.client_document_id === null && !isSplitParent(f) && !isQuarantined(f));
}
