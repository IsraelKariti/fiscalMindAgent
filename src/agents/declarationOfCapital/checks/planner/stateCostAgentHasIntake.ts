import { failed } from '../../../shared/checkFailure.js';

/**
 * state_cost: the agent type of the client keeps an intake list of document
 * types. `intake` = the intake state of the client; absent for an agent type
 * without one. Runs only when the unit holds a stated cost.
 */
export function stateCostAgentHasIntake(intake: object | undefined): string | null {
  return intake ? null : failed('state_cost_agent_has_intake', 'stated_costs is not applicable to this agent — leave it empty');
}
