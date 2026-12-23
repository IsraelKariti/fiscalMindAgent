/**
 * validate_form_resolutions: a verdict names a document type that is one of
 * the client's open (unresolved) catalog rows. `row` is that row, or undefined
 * when the client has none for the type. The verdict is dropped otherwise.
 */
export function formTypeIsOpenRow(typeKey: string, row: unknown): string | null {
  return row ? null : `${typeKey}: not an unresolved catalog row of this client`;
}
