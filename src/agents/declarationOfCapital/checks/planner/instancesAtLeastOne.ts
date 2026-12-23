/**
 * set_required (resolution required) and add_instance: the call names at
 * least one concrete instance. `what` names the change in the text. Runs
 * first of the instance rules.
 */
export function instancesAtLeastOne(what: string, instances: readonly unknown[]): string | null {
  return instances.length === 0 ? `${what} needs at least one instance ({name, description})` : null;
}
