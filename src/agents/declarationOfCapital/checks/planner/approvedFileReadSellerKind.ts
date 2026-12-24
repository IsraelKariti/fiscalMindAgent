import { failed } from '../../../shared/checkFailure.js';

/**
 * add_instance and retire_document with `proven_by_file_id`: the approved
 * property paper read the kind of the seller (private or builder). Without
 * it the file proves nothing about the papers of the property.
 */
export function approvedFileReadSellerKind(what: string, fileId: string, approved: { sellerKind: string | null }): string | null {
  return approved.sellerKind === null ? failed('approved_file_read_seller_kind', `${what}: the approved file ${fileId} did not read the seller kind, so it proves nothing about second hand or builder; quote the client instead`) : null;
}
