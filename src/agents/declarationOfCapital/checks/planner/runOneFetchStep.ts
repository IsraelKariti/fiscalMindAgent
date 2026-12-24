import { failed } from '../../../shared/checkFailure.js';

/**
 * document_fetch: one website download step per run. `fetchSet` says that a
 * step was already accepted in this run. Runs before the rules of the step
 * itself (the provider and its state).
 */
export function runOneFetchStep(tool: string, fetchSet: boolean): string | null {
  return fetchSet ? failed('run_one_fetch_step', `${tool} was already set in this run — one fetch step per run`) : null;
}
