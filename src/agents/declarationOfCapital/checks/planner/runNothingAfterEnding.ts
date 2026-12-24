import { failed } from '../../../shared/checkFailure.js';

/**
 * document_fetch, record_answer and the reminder tools: no call runs after
 * the ending of the run. `endedBy` is the tool that already ended the run, or
 * null while the run goes on. The first rule of each of these tools.
 */
export function runNothingAfterEnding(endedBy: string | null): string | null {
  return endedBy ? failed('run_nothing_after_ending', `the run already ended with ${endedBy} — nothing runs after the ending`) : null;
}
