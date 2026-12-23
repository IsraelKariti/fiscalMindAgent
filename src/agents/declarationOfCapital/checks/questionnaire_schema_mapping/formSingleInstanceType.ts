/**
 * validate_form_resolutions: a document type that allows one item only gets
 * one item.
 */
export function formSingleInstanceType(typeKey: string, instances: readonly unknown[], row: { multiInstance: boolean }): string | null {
  return instances.length > 1 && !row.multiInstance ? `${typeKey}: multiple instances on a single-instance type` : null;
}
