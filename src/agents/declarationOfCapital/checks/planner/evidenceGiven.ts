import { failed } from '../../../shared/checkFailure.js';

/**
 * Every tool that rests on the client's words (set_required, add_instance,
 * retire_document, state_cost, state_vehicle, set_company): the call gives
 * evidence, a message id and a quote. `what` names the change in the text.
 * Runs first of the three evidence rules.
 */
export function evidenceGiven(what: string, evidence: object | null): string | null {
  return evidence ? null : failed('evidence_given', `${what} needs a client quote and none was given — fill evidence_message_id and evidence_quote`);
}
