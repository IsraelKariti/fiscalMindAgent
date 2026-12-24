import { failed } from '../../../shared/checkFailure.js';

/**
 * retire_document: the agent type of the client keeps an intake list of
 * document types. `intake` = the intake state of the client; absent for an
 * agent type without one. Runs only when the unit holds a retirement.
 */
export function retireDocumentAgentHasIntake(tool: string, intake: object | undefined): string | null {
  return intake ? null : failed('retire_document_agent_has_intake', `${tool} is not applicable to this agent: it has no list to remove a document from — do not call it`);
}
