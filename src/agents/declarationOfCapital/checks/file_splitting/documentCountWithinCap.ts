import { MAX_SPLIT_DOCUMENTS } from '../../splitFileRules.js';

/**
 * validate_file_split: the answer lists at least one document and no more than
 * the cap. `count` is the number of documents the model proposed. When it
 * fails, the range checks do not run.
 */
export function documentCountWithinCap(count: number): string | null {
  if (count >= 1 && count <= MAX_SPLIT_DOCUMENTS) return null;
  return count === 0 ? 'the answer lists no documents' : `the answer lists ${count} documents, above the cap of ${MAX_SPLIT_DOCUMENTS}`;
}
