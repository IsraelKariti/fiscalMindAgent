/**
 * mark_document_type_as_not_required and remove_document_from_client_list:
 * the line is not already marked not required. Such a line is settled, so
 * there is nothing to do.
 */
export function annualLineNotAlreadyNotRequired(tool: string, line: { name: string; status: string }): string | null {
  return line.status === 'not_required' ? `${tool}: "${line.name}" is already marked not required — nothing to do` : null;
}
