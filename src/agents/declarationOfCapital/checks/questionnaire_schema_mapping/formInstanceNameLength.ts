/**
 * validate_form_resolutions: the name of every item of a "required" verdict
 * has 1 to 200 characters. The names are trimmed.
 */
export function formInstanceNameLength(typeKey: string, instances: readonly { name: string }[]): string | null {
  return instances.some((i) => i.name.length === 0 || i.name.length > 200) ? `${typeKey}: instance name out of 1-200 chars` : null;
}
