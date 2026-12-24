import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer: a turn records one answer per question. `seen` holds the
 * keys of the questions already answered in this turn.
 */
export function answerOneCallPerQuestion(tool: string, questionKey: string, seen: ReadonlySet<string>): string | null {
  return seen.has(questionKey) ? failed('answer_one_call_per_question', `${tool} targets question ${questionKey} twice in this turn — one call per question`) : null;
}
