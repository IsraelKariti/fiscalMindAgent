import { failed } from '../../../shared/checkFailure.js';

/**
 * A file tie of a new list item: the item waits for its document (status
 * `pending`). An item the client says the office already holds is born
 * `claimed` and takes no file.
 */
export function tieRowPending(status: string): 'row_not_pending' | null {
  return status === 'pending' ? null : failed('tie_row_pending', 'row_not_pending');
}
