import type { DocumentFetchParamNames } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * document_fetch: per-document consent. Every document key the call names is
 * a document type that is pending for this provider. `requested` = the keys
 * of the call; an empty list means "all pending documents" and passes.
 */
export function documentFetchKeysPending(names: DocumentFetchParamNames, providerId: string, requested: readonly string[], entry: { documentKeys: readonly string[] }): string | null {
  const unknown = requested.filter((k) => !entry.documentKeys.includes(k));
  if (unknown.length === 0) return null;
  return failed('document_fetch_keys_pending', `${names.documentKeys} ${JSON.stringify(unknown)} are not pending for provider "${providerId}" (pending: ${entry.documentKeys.join(', ') || 'none'})`);
}
