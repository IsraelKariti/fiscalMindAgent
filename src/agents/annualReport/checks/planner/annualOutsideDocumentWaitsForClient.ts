/**
 * mark_document_as_received_outside_whatsapp: the document still waits for
 * the client (status `pending`). A document that was already received,
 * claimed, approved or removed has nothing to mark. Runs after the check that
 * the line is a document.
 */
export function annualOutsideDocumentWaitsForClient(tool: string, line: { name: string; status: string }): string | null {
  return line.status !== 'pending' ? `${tool}: "${line.name}" does not wait for the client (${line.status}) — nothing to mark` : null;
}
