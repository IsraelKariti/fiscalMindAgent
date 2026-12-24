import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required: the agent type of the client keeps an intake list of document
 * types. `intake` = the intake state of the client; absent for an agent type
 * without one. Runs only when the unit holds a resolution.
 */
export function setRequiredAgentHasIntake(tool: string, intake: object | undefined): string | null {
  return intake ? null : failed('set_required_agent_has_intake', `${tool} is not applicable to this agent: it has no document types to decide — do not call it`);
}
