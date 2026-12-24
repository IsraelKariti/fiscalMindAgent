import type { ClientDocumentRow, ClientFileRow, ClientRow, MessageRow } from '../../db/types.js';
import { sanitizeInline, sanitizeUntrusted } from '../shared/promptSafety.js';
import { getCatalogType } from './catalog.js';
import type { IntakeDecisionState } from './decisionSchema.js';
import { isListSettled } from './goalCompletion.js';
import { approvedPropertyFilesOf } from './provenFacts.js';
import { selfEvidentFilesOf } from './selfEvidentFiles.js';
import { readSpouse } from './spouseIdentity.js';

/**
 * The part of the judging context that follows from the list of the client:
 * the rows a decision may target, the decided rows an item may be added under,
 * the inbound texts a quote may cite, the files that prove an item. A pure
 * function of rows, so the planner builds it again after every change of the
 * list (plan.ts) and the AI tests build it from the rows of a test case.
 */
export function buildIntakeState(
  client: ClientRow,
  history: readonly MessageRow[],
  documents: readonly ClientDocumentRow[],
  files: readonly ClientFileRow[],
): IntakeDecisionState {
  // The model quotes from the sanitized transcript it reads (bidi/zero-width
  // chars stripped, fences defanged) — validate against that same view, or
  // legitimate quotes of messages with invisible characters would never match.
  const inboundTexts = new Map(
    history
      .filter((m) => m.direction === 'inbound')
      .map((m) => [m.id, `${sanitizeInline(m.subject ?? '', 300)}\n${sanitizeUntrusted(m.body, 10_000)}`] as const),
  );
  return {
    resolvable: documents
      .filter((d) => d.status === 'unresolved' || d.status === 'not_required')
      .map((d) => ({
        id: d.id,
        status: d.status as 'unresolved' | 'not_required',
        typeKey: d.type_key,
        multiInstance: (d.type_key ? getCatalogType(d.type_key)?.multiInstance : undefined) ?? false,
      })),
    // Already-resolved catalog rows: anchors for added_instances (ladder
    // escalations, late discoveries) and targets for retired_documents.
    typedRows: documents
      .filter((d) => d.type_key !== null && d.status !== 'unresolved' && d.status !== 'not_required')
      .map((d) => ({
        id: d.id,
        name: d.name,
        status: d.status,
        typeKey: d.type_key,
        multiInstance: getCatalogType(d.type_key as string)?.multiInstance ?? false,
        paperKey: d.paper_key,
      })),
    inboundTexts,
    withheldMessageIds: new Set(history.filter((m) => m.direction === 'inbound' && m.blocked != null).map((m) => m.id)),
    // The approved property papers the planner may cite instead of a quote
    // (openspec `real-estate-goal-driven-clarification`).
    approvedPropertyFiles: approvedPropertyFilesOf(documents),
    // Reports of a known institution in the client's or spouse's name that may
    // create their own item without a quote (openspec `unlisted-files`).
    selfEvidentFiles: selfEvidentFilesOf(files, { clientName: client.name, spouse: readSpouse(client.agent_fields) }),
    allSettled: isListSettled(documents),
  };
}
