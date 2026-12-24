import { failed } from '../../../shared/checkFailure.js';

/**
 * validate_message, a step of an agent whose tools each work alone: a call
 * that ends the run is the only call of its step. It counts only then — also
 * when the other call is refused, names an unknown tool or is a second
 * ending. So the model reads the results of the other calls before it ends
 * the run. `called` is the name the model called the ending tool by.
 */
export function endingCallIsAlone(called: string, callsInStep: number): string | null {
  if (callsInStep === 1) return null;
  return failed('ending_call_is_alone', `nothing was sent and the run goes on: ${called} ends the run, so it must be the only call of its step — read the results of the other calls of this step, then call it again alone`);
}
