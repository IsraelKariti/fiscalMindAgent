import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required (resolution required) and add_instance: every instance has a
 * name, and the name is not longer than 200 characters. The names are trimmed
 * before the check.
 */
export function instanceNameLength(what: string, instances: readonly { name: string }[]): string | null {
  return instances.some((i) => i.name.length === 0 || i.name.length > 200) ? failed('instance_name_length', `${what}: every instance needs a name of 1-200 characters`) : null;
}
