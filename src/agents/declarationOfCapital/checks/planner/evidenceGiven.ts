/**
 * Every tool that rests on the client's words (set_required, add_instance,
 * retire_document, state_cost, state_vehicle, set_company): the call gives
 * evidence, a message id and a quote. `what` names the change in the text.
 * Runs first of the three evidence rules.
 */
export function evidenceGiven(what: string, evidence: object | null): string | null {
  return evidence ? null : `${what} requires evidence ({message_id, quote}) and none was given`;
}
