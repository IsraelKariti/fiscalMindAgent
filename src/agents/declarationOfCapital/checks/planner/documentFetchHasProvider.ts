import type { DocumentFetchParamNames } from '../../decisionSchema.js';

/**
 * document_fetch: a fetch step names the provider it is for. `names` = how
 * the tool of the agent type calls its parameters. Runs first.
 */
export function documentFetchHasProvider(names: DocumentFetchParamNames, action: string, providerId: string): string | null {
  return providerId ? null : `${names.action} "${action}" set without a ${names.provider}`;
}
