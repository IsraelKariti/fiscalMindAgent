import type { DocumentFetchParamNames } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * document_fetch: the action is one the state of the provider allows now.
 * `allowed` = the actions that are valid in that state (decisionSchema.ts
 * `allowedDocumentFetchActions`): for example no login while a browser
 * session is live, and nothing after the documents were delivered.
 */
export function documentFetchActionAllowed(names: DocumentFetchParamNames, action: string, providerId: string, entry: { state: string }, allowed: readonly string[]): string | null {
  if (allowed.includes(action)) return null;
  return failed('document_fetch_action_allowed', `${names.action} "${action}" not allowed for provider "${providerId}" in state "${entry.state}" (allowed: ${allowed.join(', ') || 'none'})`);
}
