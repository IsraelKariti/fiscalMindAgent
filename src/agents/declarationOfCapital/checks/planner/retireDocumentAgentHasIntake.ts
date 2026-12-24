import { failed } from '../../../shared/checkFailure.js';

/**
 * retire_document: the agent type of the client keeps an intake list of
 * document types. `intake` = the intake state of the client; absent for an
 * agent type without one. Runs only when the unit holds a retirement.
 */
export function retireDocumentAgentHasIntake(intake: object | undefined): string | null {
  return intake ? null : failed('retire_document_agent_has_intake', 'retired_documents is not applicable to this agent — leave it null');
}
