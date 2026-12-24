import { failed } from '../../../shared/checkFailure.js';

/**
 * add_instance: the anchor is one of the client's already-resolved catalog
 * rows. `anchor` = that row; absent when the id is not such a row.
 * `undecided` = the id is a row a set_required call may still decide
 * (unresolved or not_required): the text then says which call to send with
 * the add calls. `tools` = the names the client's agent type offers the two
 * tools under.
 */
export function addInstanceAnchorIsResolvedRow(
  tools: { add: string; decide: string },
  entry: { anchor_document_id: string },
  anchor: object | undefined,
  undecided: boolean,
): string | null {
  if (anchor) return null;
  const id = entry.anchor_document_id;
  if (undecided) {
    return failed(
      'add_instance_anchor_is_resolved_row',
      `${tools.add}: document ${id} is not marked required yet, so nothing was added. In the same turn as these calls, also call ${tools.decide} with document_id = ${id} and resolution "required"`,
    );
  }
  return failed('add_instance_anchor_is_resolved_row', `${tools.add}: document ${id} is not a catalog row of the list of this client — anchor_document_id must be the id of a row of the list that has a document type`);
}
