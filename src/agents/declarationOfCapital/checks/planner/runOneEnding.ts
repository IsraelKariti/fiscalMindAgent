import { failed } from '../../../shared/checkFailure.js';

/**
 * The tools that end the run (a message, the next question of the
 * questionnaire, goal_complete, client_declined, wait): a run has one ending.
 * `endedBy` is the tool that already ended the run, or null while the run goes
 * on. The first rule of each of these tools.
 */
export function runOneEnding(endedBy: string | null): string | null {
  return endedBy ? failed('run_one_ending', `the run already ended with ${endedBy} — one ending per run`) : null;
}
