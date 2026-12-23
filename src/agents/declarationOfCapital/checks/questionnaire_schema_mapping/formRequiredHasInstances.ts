/**
 * validate_form_resolutions: a "required" verdict lists at least one concrete
 * item (instance) of the document type.
 */
export function formRequiredHasInstances(typeKey: string, instances: readonly unknown[]): string | null {
  return instances.length === 0 ? `${typeKey}: required without instances` : null;
}
