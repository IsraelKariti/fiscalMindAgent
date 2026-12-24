import { failed } from '../../../shared/checkFailure.js';

/**
 * Every tool that rests on the client's words: the message id of the evidence
 * is a stored inbound message of this client. `text` = the text of the
 * message with that id; absent when the client has no such message.
 */
export function evidenceMessageIsInbound(what: string, evidence: { message_id: string }, text: string | undefined): string | null {
  return text === undefined ? failed('evidence_message_is_inbound', `${what}: evidence message_id "${evidence.message_id}" is not a stored inbound message of this client`) : null;
}
