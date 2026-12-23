import type { DocumentFetchParamNames } from '../../decisionSchema.js';

/**
 * document_fetch: the provider is one of the providers that are offered to
 * this client. `entry` = the fetch state of that provider for this client;
 * absent when it is not offered. `offered` = the ids of the providers that
 * are offered.
 */
export function documentFetchProviderOffered(names: DocumentFetchParamNames, providerId: string, entry: object | undefined, offered: readonly string[]): string | null {
  if (entry) return null;
  const known = offered.join(', ') || 'none';
  return `${names.provider} "${providerId}" is not offered to this client (offered: ${known})`;
}
