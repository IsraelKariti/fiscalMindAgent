/**
 * set_required with resolution not_required: the row is still unresolved. A
 * row that is already not_required may only be reopened to required.
 */
export function notRequiredRowIsUnresolved(entry: { document_id: string }, row: { status: string }): string | null {
  return row.status !== 'unresolved' ? `resolved_documents: document ${entry.document_id} is already not_required` : null;
}
