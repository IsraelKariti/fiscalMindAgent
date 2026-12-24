import { failed } from '../../../shared/checkFailure.js';

/** Hard cap on concrete instances one resolution may create (the checklist is not a spreadsheet). */
const MAX_RESOLUTION_INSTANCES = 10;

/**
 * set_required (resolution required) and add_instance: one call creates no
 * more instances than the cap. Runs last of the instance rules.
 */
export function instancesWithinCap(what: string, instances: readonly unknown[]): string | null {
  return instances.length > MAX_RESOLUTION_INSTANCES ? failed('instances_within_cap', `${what}: at most ${MAX_RESOLUTION_INSTANCES} instances`) : null;
}
