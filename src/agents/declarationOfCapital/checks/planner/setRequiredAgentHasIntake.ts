import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required: the agent type of the client keeps an intake list of document
 * types. `intake` = the intake state of the client; absent for an agent type
 * without one. Runs only when the unit holds a resolution.
 */
export function setRequiredAgentHasIntake(intake: object | undefined): string | null {
  return intake ? null : failed('set_required_agent_has_intake', 'resolved_documents is not applicable to this agent — leave it null');
}
