/**
 * validate_classification: the document type the model gave the file is the
 * type of the list item it matched the file to. Runs when the answer carries a
 * document type and the item has one. A match that disagrees is dropped; the
 * document type of the file stays as the model gave it.
 */
export function matchedTypeAgrees(rejectedId: string, row: { type_key: string | null }, analysis: { document_type?: string }): string | null {
  return row.type_key === analysis.document_type
    ? null
    : `matched id "${rejectedId}" is of type "${row.type_key}" but the file was classified as "${analysis.document_type}"`;
}
