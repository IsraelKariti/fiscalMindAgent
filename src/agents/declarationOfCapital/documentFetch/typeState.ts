import type { ClientDocumentRow } from '../../../db/types.js';
import type { FetchDocumentType } from './providers.js';

/**
 * The per-document state of a fetch site for one client, apart from flow.ts
 * (which imports the database and the queue) so the evals harness builds the
 * same WEBSITE DOWNLOADS lines the app does.
 */

/** A pending list item a fetchable document type stands for, as the prompt names it. */
export interface PendingFetchDocument {
  id: string;
  name: string;
  description: string | null;
}

/** One fetchable document type's situation for a client (pending vs already collected). */
export interface DocumentFetchDocumentTypeState {
  key: string;
  descriptionHe: string;
  /** The pending required-document row this type would satisfy, if any. */
  pendingDocumentId: string | null;
  /**
   * Every pending list item the type stands for, in list order (the first is
   * `pendingDocumentId`). The prompt prints them under the type's line so the
   * model sees whose item a download would be for (openspec `document-fetch`).
   */
  pendingDocuments: PendingFetchDocument[];
  /** A required document matching this type is already collected. */
  collected: boolean;
}

/** Per-type status: the pending list items it would satisfy (the first is the session's target), and whether one is already collected. */
export function documentTypeState(
  type: Pick<FetchDocumentType, 'key' | 'documentDescriptionHe' | 'matchesRequiredDocument'>,
  documents: readonly Pick<ClientDocumentRow, 'id' | 'name' | 'description' | 'status'>[],
): DocumentFetchDocumentTypeState {
  const matching = documents.filter((d) => type.matchesRequiredDocument(d));
  const pending = matching.filter((d) => d.status === 'pending');
  return {
    key: type.key,
    descriptionHe: type.documentDescriptionHe,
    pendingDocumentId: pending[0]?.id ?? null,
    pendingDocuments: pending.map((d) => ({ id: d.id, name: d.name, description: d.description })),
    collected: matching.some((d) => d.status === 'collected'),
  };
}
