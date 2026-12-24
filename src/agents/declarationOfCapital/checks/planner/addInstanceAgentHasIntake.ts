import { failed } from '../../../shared/checkFailure.js';

/**
 * add_instance: the agent type of the client keeps an intake list of document
 * types. `intake` = the intake state of the client; absent for an agent type
 * without one. Runs only when the unit holds an addition.
 */
export function addInstanceAgentHasIntake(intake: object | undefined): string | null {
  return intake ? null : failed('add_instance_agent_has_intake', 'added_instances is not applicable to this agent — leave it null');
}
