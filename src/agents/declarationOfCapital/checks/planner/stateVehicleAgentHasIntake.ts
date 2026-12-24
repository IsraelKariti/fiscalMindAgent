import { failed } from '../../../shared/checkFailure.js';

/**
 * state_vehicle: the agent type of the client keeps an intake list of
 * document types. `intake` = the intake state of the client; absent for an
 * agent type without one. Runs only when the unit holds a vehicle statement.
 */
export function stateVehicleAgentHasIntake(intake: object | undefined): string | null {
  return intake ? null : failed('state_vehicle_agent_has_intake', 'stated_vehicles is not applicable to this agent — leave it empty');
}
