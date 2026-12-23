/**
 * retire_document: one unit retires a row once. `seen` = the ids of the rows
 * the earlier retirements of the unit target.
 */
export function retireDocumentRowOnce(entry: { document_id: string }, seen: ReadonlySet<string>): string | null {
  return seen.has(entry.document_id) ? `retired_documents targets document ${entry.document_id} twice` : null;
}
