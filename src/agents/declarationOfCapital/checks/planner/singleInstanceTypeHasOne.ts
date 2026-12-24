import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required (resolution required): a document type that allows one
 * instance only gets exactly one. `multiInstance` = the catalog type of the
 * row allows more than one concrete instance (cars, accounts).
 */
export function singleInstanceTypeHasOne(what: string, instances: readonly unknown[], multiInstance: boolean): string | null {
  return instances.length > 1 && !multiInstance ? failed('single_instance_type_has_one', `${what}: this document type allows a single instance only`) : null;
}
