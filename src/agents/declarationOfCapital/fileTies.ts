import { isInstitutionBound } from './catalog.js';
import { compareCompanies, tieAllowedByCompany, type Institution } from './institutions.js';
import { fileMatchesDocument, isSplitParent, isVerifiedLegibleFile } from '../shared/fileEvidence.js';
import type { ClientDocumentRow, ClientFileRow } from '../../db/types.js';
import { tieCompaniesAgree } from './checks/planner/tieCompaniesAgree.js';
import { tieCompanyIdentifiedOrQuoted } from './checks/planner/tieCompanyIdentifiedOrQuoted.js';
import { tieFileKnown } from './checks/planner/tieFileKnown.js';
import { tieFileNotAttached } from './checks/planner/tieFileNotAttached.js';
import { tieFileNotSplitParent } from './checks/planner/tieFileNotSplitParent.js';
import { tieFileNotTaken } from './checks/planner/tieFileNotTaken.js';
import { tieFileVerifiedLegible } from './checks/planner/tieFileVerifiedLegible.js';
import { tiePaperAgrees } from './checks/planner/tiePaperAgrees.js';
import { tieRowPending } from './checks/planner/tieRowPending.js';
import { tieTypeAgrees } from './checks/planner/tieTypeAgrees.js';

/**
 * Pure rules for the ties the planner proposes between a received file and a
 * list item (openspec `unlisted-files`). The model proposes; code decides:
 *  - a tie to an item of an institution-bound type passes the company check
 *    (same company; an item that names no company when the document types
 *    agree; the client's quoted words when the file's company cannot be
 *    identified; two identified, different companies never);
 *  - a file named for an item created in this cycle is attached only when it is
 *    a real, readable, unattached file of the item's type.
 * No imports of llm/db/audit, so the tests run without a database.
 */

type TieDocument = Pick<ClientDocumentRow, 'id' | 'name' | 'type_key'> & Partial<Pick<ClientDocumentRow, 'paper_key'>>;

/**
 * The item types a file of one analysed type may prove beside its own type.
 * The report of a bank account may show the mortgage of the account (openspec
 * `document-extraction`, "A mortgage balance may be read from a bank account
 * report"); whether this file does is decided by the file check, not here.
 */
const ITEM_TYPES_A_FILE_TYPE_ALSO_PROVES: Readonly<Record<string, readonly string[]>> = {
  bank_balance: ['mortgage_balance'],
};

/**
 * Do the analysed type of a file and the type of a list item agree for a tie?
 * Equal types agree, and so does a pair of the table above. Asked only for an
 * item that names no company (openspec `unlisted-files`).
 */
export function tieTypesAgree(fileType: string | null | undefined, itemType: string | null): boolean {
  if (!fileType || !itemType) return false;
  return fileType === itemType || (ITEM_TYPES_A_FILE_TYPE_ALSO_PROVES[fileType] ?? []).includes(itemType);
}

/** Why code refused a tie; shown in the step detail. */
export type TieRefusal =
  | 'companies_differ'
  | 'company_unidentified_no_client_quote'
  | 'unknown_file'
  | 'split_parent'
  | 'not_verified_legible'
  | 'already_attached'
  | 'type_differs'
  | 'paper_differs'
  | 'file_already_taken'
  | 'row_not_pending';

/**
 * What the model is told after the code of a refused file attach (openspec
 * `code-gates`, "A refused file attach says why in a sentence"): what is
 * wrong and what it can do. The step keeps the code alone; only the text the
 * model receives holds the sentence (toolStepDetails.ts, `refusedTieLine`).
 * A new code without a sentence is a type error.
 */
export const TIE_REFUSAL_ADVICE: Record<TieRefusal, string> = {
  unknown_file: 'this file id is not a file this client sent — use the id of a received file',
  row_not_pending: 'the item does not wait for a file (it was added as already provided) — a file is attached only to an item that waits for its document',
  split_parent: 'this file holds several documents and was cut into parts — attach the part that is this document, not the whole file',
  not_verified_legible: 'this file could not be read safely, so it counts as no document — ask the client for a clear copy',
  already_attached: 'this file is already attached to another item of the list — a file proves one item only',
  type_differs: 'the document type that was read from the file differs from the type of the item — attach the file to an item of its own type',
  paper_differs: 'the item stands for one specific paper and this file is not that paper — attach the file to the item of its own paper',
  file_already_taken: 'this file was given to another new item of the same turn — a file goes to one item only',
  companies_differ: "the company printed on the file is not the company of the item, and the client's words do not change this — attach the file to an item of its own company",
  company_unidentified_no_client_quote:
    "the company of the file was not recognised — this attach needs the client's own words that tie this file to this item: fill evidence_message_id and evidence_quote",
};

/**
 * The paper check of one tie (openspec `document-papers`): an item that stands
 * for one paper takes only a file of that paper; a file with no paper is not
 * it either. Items without a paper are never refused here.
 */
export function paperRefusal(file: ClientFileRow, doc: TieDocument): TieRefusal | null {
  return tiePaperAgrees(file.analysis?.document_paper ?? null, doc.paper_key);
}

/**
 * The company check of one tie; null = allowed. Items of other types are never
 * refused here. An item that names no company is tied on the type agreement
 * instead (`tieTypesAgree`), so that case alone also checks the file's analysed type.
 */
export function companyRefusal(
  file: ClientFileRow,
  doc: TieDocument,
  hasEvidence: boolean,
  /** The institutions table; the tests pass a small one. */
  institutions?: readonly Institution[],
): TieRefusal | null {
  if (!isInstitutionBound(doc.type_key)) return null;
  const comparison = compareCompanies(file.analysis?.issuer_name, doc.name, institutions);
  if (comparison.verdict === 'item_unidentified') {
    const type = tieTypeAgrees(tieTypesAgree(file.analysis?.document_type, doc.type_key));
    if (type) return type;
  }
  if (tieAllowedByCompany(comparison, hasEvidence)) return null;
  return tieCompaniesAgree(comparison.verdict) ?? tieCompanyIdentifiedOrQuoted(false);
}

export interface RefusedTie {
  file_id: string;
  document_id: string;
  reason: TieRefusal;
}

/** Splits the planner's pairs into the ones the company check lets through and the refused ones. */
export function filterPairsByCompany<T extends { file_id: string; document_id: string; evidence: unknown | null }>(
  pairs: readonly T[],
  fileById: ReadonlyMap<string, ClientFileRow>,
  documents: readonly TieDocument[],
  institutions?: readonly Institution[],
): { allowed: T[]; refused: RefusedTie[] } {
  const docById = new Map(documents.map((d) => [d.id, d]));
  const allowed: T[] = [];
  const refused: RefusedTie[] = [];
  for (const pair of pairs) {
    const file = fileById.get(pair.file_id);
    const doc = docById.get(pair.document_id);
    // The paper check first (openspec `document-papers`), then the company check.
    const reason = file && doc ? (paperRefusal(file, doc) ?? companyRefusal(file, doc, pair.evidence !== null, institutions)) : null;
    if (reason) refused.push({ file_id: pair.file_id, document_id: pair.document_id, reason });
    else allowed.push(pair);
  }
  return { allowed, refused };
}

/** One row created in this cycle on the client's quoted words, with the files the model named for it. */
export interface NewRowFiles {
  row: Pick<ClientDocumentRow, 'id' | 'name' | 'type_key' | 'status'>;
  fileIds: readonly string[];
}

/**
 * Which named files the rows created in this cycle may take. A file goes to at
 * most one row (the first that names it), a row takes at most one file, and a
 * row born 'claimed' takes none. The row's own evidence is the client's words,
 * so an unidentified file company does not block the tie — two identified,
 * different companies still do.
 */
export function assignFilesToNewRows(
  created: readonly NewRowFiles[],
  fileById: ReadonlyMap<string, ClientFileRow>,
  institutions?: readonly Institution[],
): { pairs: { file_id: string; document_id: string }[]; refused: RefusedTie[] } {
  const taken = new Set<string>();
  const pairs: { file_id: string; document_id: string }[] = [];
  const refused: RefusedTie[] = [];
  for (const { row, fileIds } of created) {
    let attached = false;
    for (const fileId of fileIds) {
      if (attached) break;
      const file = fileById.get(fileId);
      // The checks of one tie, in their order; the first that fails is the reason.
      const reason: TieRefusal | null = !file
        ? tieFileKnown(false)
        : (tieRowPending(row.status) ??
          tieFileNotSplitParent(isSplitParent(file)) ??
          tieFileVerifiedLegible(isVerifiedLegibleFile(file)) ??
          tieFileNotAttached(file.client_document_id) ??
          tieTypeAgrees(row.type_key !== null && file.analysis?.document_type === row.type_key) ??
          paperRefusal(file, row) ??
          tieFileNotTaken(taken.has(fileId)) ??
          companyRefusal(file, row, true, institutions));
      if (reason) {
        refused.push({ file_id: fileId, document_id: row.id, reason });
        continue;
      }
      taken.add(fileId);
      pairs.push({ file_id: fileId, document_id: row.id });
      attached = true;
    }
  }
  return { pairs, refused };
}

/** What the collect step decides for the rows this cycle's calls proposed. */
export interface CollectDecision {
  /** Rows a real file earned: they become `collected` and are verified at once. */
  newlyCollected: string[];
  /** Marked rows no file proves: they become `claimed` and wait for the accountant. */
  newlyClaimed: string[];
  /** Rows tied again to the very file the check already rejected: left pending, not checked again. */
  alreadyRejected: string[];
}

/**
 * Collect, claim, or leave pending (openspec `planner-answer-tools`, "A file
 * tie is verified before the model continues"): what this cycle's calls do to
 * the pending rows.
 *  - A row is proposed by a `mark_collected` call (`markedIds`: also the rows
 *    created with files and the split siblings of a marked row), or by an
 *    accepted `tie_file` pair alone — a tie needs no `mark_collected` beside it.
 *  - It is collected when a real file earned it: a strong analyzer match, or a
 *    verified legible paired file.
 *  - Otherwise a marked row is claimed (the client says it was delivered
 *    another way) unless its tie was refused; a row that was only tied stays
 *    pending — a tie never claims.
 *  - A tie alone never collects again the file the check already rejected for
 *    that row (`rejectedFileByDocument`): the model re-ties the file it sees
 *    under a pending row, and each round would run the check again.
 */
export function decideCollectOrClaim(input: {
  markedIds: readonly string[];
  pendingIds: ReadonlySet<string>;
  pairs: readonly { file_id: string; document_id: string }[];
  refusedTies: readonly { document_id: string }[];
  files: readonly ClientFileRow[];
  fileById: ReadonlyMap<string, ClientFileRow>;
  /** Row id → the file its last check rejected (the row is pending again). */
  rejectedFileByDocument: ReadonlyMap<string, string>;
}): CollectDecision {
  const { pendingIds, pairs, refusedTies, files, fileById, rejectedFileByDocument } = input;
  const marked = new Set(input.markedIds);
  const newlyCollected: string[] = [];
  const newlyClaimed: string[] = [];
  const alreadyRejected: string[] = [];
  for (const id of new Set([...input.markedIds, ...pairs.map((p) => p.document_id)])) {
    if (!pendingIds.has(id)) continue;
    const tiedFileIds = pairs.filter((m) => m.document_id === id).map((m) => m.file_id);
    const rejectedFileId = rejectedFileByDocument.get(id);
    if (!marked.has(id) && rejectedFileId !== undefined && tiedFileIds.every((fileId) => fileId === rejectedFileId)) {
      alreadyRejected.push(id);
      continue;
    }
    const pairedFile = tiedFileIds.length > 0 ? fileById.get(tiedFileIds[0]!) : undefined;
    if (files.some((f) => fileMatchesDocument(f, id)) ||(pairedFile && isVerifiedLegibleFile(pairedFile))) {
      newlyCollected.push(id);
    } else if (refusedTies.some((r) => r.document_id === id)) {
      continue;
    } else if (marked.has(id)) {
      newlyClaimed.push(id);
    }
  }
  return { newlyCollected, newlyClaimed, alreadyRejected };
}
