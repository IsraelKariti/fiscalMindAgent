/**
 * add_instance: the document type of the anchor allows more than one concrete
 * instance. A type that allows one instance only takes no addition.
 */
export function addInstanceAnchorMultiInstance(entry: { anchor_document_id: string }, anchor: { multiInstance: boolean }): string | null {
  return !anchor.multiInstance ? `added_instances: the type of document ${entry.anchor_document_id} allows a single instance only` : null;
}
