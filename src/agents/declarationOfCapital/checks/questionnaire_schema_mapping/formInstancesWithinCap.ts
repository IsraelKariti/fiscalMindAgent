import { MAX_FORM_INSTANCES } from '../../formIntakeRules.js';

/**
 * validate_form_resolutions: a "required" verdict lists no more items than the
 * cap of one document type.
 */
export function formInstancesWithinCap(typeKey: string, instances: readonly unknown[]): string | null {
  return instances.length > MAX_FORM_INSTANCES ? `${typeKey}: more than ${MAX_FORM_INSTANCES} instances` : null;
}
