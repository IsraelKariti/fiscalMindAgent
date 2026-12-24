import type { ClientDocumentRow } from '../../../db/types.js';
import { getCatalogType, papersOf } from '../catalog.js';
import { institutionLabelHe } from '../institutions.js';
import type { FetchDocumentType, FetchProviderSpec } from './providers.js';
import { typeOwnsFetched } from './providers.js';
import type { FetchedDocument } from './types.js';
import { cleanEmployer, employerKey } from '../splitChildNames.js';

/**
 * One checklist row to create at delivery for a fetched kind the list lacked
 * (openspec `phoenix-fetch`, requirement "A fetched kind with no Phoenix row
 * creates its own checklist row"). `resolve` settles the client's still-open
 * (or not-needed) catalog row as needed; `add` inserts a sibling under an
 * already-settled row of the type.
 */
export interface FetchedRowPlan {
  kind: string;
  catalogTypeKey: string;
  action: 'resolve' | 'add';
  /** The row to settle (`resolve`) or the anchor to add next to (`add`). */
  targetRowId: string;
  name: string;
  description: string;
  paperKey: string | null;
  /** Indexes into the delivery's document list — every fetched file of this kind. */
  docIndexes: number[];
}

/** Rows the fetched files must never reuse or anchor on. */
const DEAD: ReadonlySet<ClientDocumentRow['status']> = new Set(['retired', 'not_required']);

/**
 * Which fetched kinds need a row of their own, and how to make it. Pure, so
 * the delivery's decisions are unit-testable (tests/fetchedRows.test.ts).
 *
 * For each document type of a `takesAllDocuments` provider that has fetched
 * files in this delivery:
 * - a live row that already names the provider (`matchesRequiredDocument`,
 *   status other than retired / not needed) → nothing to create, the files
 *   attach to it as today;
 * - else the client's catalog row of the type still `unresolved` or settled as
 *   `not_required` → `resolve` it as needed with the provider's name;
 * - else any row of the type that left `unresolved` → `add` a sibling to it;
 * - else (the client has no row of that type at all — ad-hoc lists) → nothing;
 *   the files fall back to the session's primary document as before.
 *
 * The name is the catalog row name for the tax year with the provider's
 * Hebrew name appended (the same joiner the per-company split uses); the
 * site's own report titles stay on the files, never on the row.
 */
export function planFetchedRows(
  spec: Pick<FetchProviderSpec, 'id' | 'documents' | 'takesAllDocuments'>,
  docs: readonly FetchedDocument[],
  clientDocs: readonly ClientDocumentRow[],
  taxYear: number,
  /**
   * The type of the client's own catalog a provider's capital-declaration type
   * stands for (the collector profile's `fetchTypeKey`, openspec
   * `annual-report-agent`); the same key by default.
   */
  fetchTypeKey: (capitalTypeKey: string) => string = (key) => key,
): FetchedRowPlan[] {
  if (!spec.takesAllDocuments) return [];
  const plans: FetchedRowPlan[] = [];
  for (const type of spec.documents) {
    if (!type.catalogTypeKey) continue;
    const typeKey = fetchTypeKey(type.catalogTypeKey);
    const docIndexes = docs.flatMap((doc, i) => (typeOwnsFetched(type, doc) ? [i] : []));
    if (docIndexes.length === 0) continue;
    if (clientDocs.some((row) => !DEAD.has(row.status) && type.matchesRequiredDocument(row))) continue;

    const ofType = clientDocs.filter((row) => row.type_key === typeKey);
    const openRow = ofType.find((row) => row.status === 'unresolved' || row.status === 'not_required');
    const anchor = openRow ? null : ofType.find((row) => row.status !== 'unresolved');
    const target = openRow ?? anchor;
    if (!target) continue;

    const catalog = getCatalogType(typeKey);
    if (!catalog) continue;
    const year = String(taxYear);
    const papers = papersOf(typeKey);
    plans.push({
      kind: type.key,
      catalogTypeKey: typeKey,
      action: openRow ? 'resolve' : 'add',
      targetRowId: target.id,
      name: `${catalog.nameHe.replaceAll('{{tax_year}}', year)} — ${institutionLabelHe(spec.id)}`,
      description: catalog.descriptionHe.replaceAll('{{tax_year}}', year),
      paperKey: papers.length === 1 ? papers[0]!.key : null,
      docIndexes,
    });
  }
  return plans;
}

/** Words of an employer / payer name that tell nothing apart: legal suffixes and connectors. */
const EMPLOYER_NOISE: ReadonlySet<string> = new Set(['בע"מ', 'בעמ', 'בע״מ', 'ltd', 'ltd.', 'inc', 'inc.', 'חברה', 'ישראל', 'israel', 'של', 'the']);

/** The words of an employer name that can identify it inside an item name. */
function employerWords(employer: string): string[] {
  return employerKey(employer)
    .split(/[\s,()\-–—/.]+/)
    .filter((w) => w.length >= 2 && !EMPLOYER_NOISE.has(w));
}

/**
 * The list item a fetched file is tied to (openspec `annual-report-agent`,
 * "A Form 106 download also fills pension payer items"). One download of the
 * tax authority brings a Form 106 per employer and per pension payer, and the
 * list holds one item per employer / payer, each naming it: the file goes to
 * the live item whose name shares the most words with the issuer the site
 * printed for the file (`employerName`), when exactly one item is the best.
 * Otherwise — one matching item, no issuer on the file, no item naming it, or
 * a tie — the first matching item, as before. Null when no item matches the type.
 */
export function fetchedTargetRow<Row extends Pick<ClientDocumentRow, 'name' | 'status'>>(
  type: Pick<FetchDocumentType, 'matchesRequiredDocument'>,
  doc: Pick<FetchedDocument, 'employerName'>,
  clientDocs: readonly Row[],
): Row | null {
  const matching = clientDocs.filter((row) => type.matchesRequiredDocument(row));
  if (matching.length === 0) return null;
  const employer = cleanEmployer(doc.employerName);
  const words = employer ? employerWords(employer) : [];
  if (matching.length > 1 && words.length > 0) {
    const scored = matching
      .filter((row) => !DEAD.has(row.status))
      .map((row) => ({ row, score: words.filter((w) => employerKey(row.name).includes(w)).length }))
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score);
    if (scored.length > 0 && (scored.length === 1 || scored[0]!.score > scored[1]!.score)) return scored[0]!.row;
  }
  return matching[0]!;
}

/** A name with its runs of spaces made one space, for a word comparison. */
const oneSpaced = (text: string): string => text.replace(/\s+/g, ' ').trim();

/**
 * The list item the product read of a downloaded file named (openspec
 * `document-fetch`, "A downloaded file whose product was read goes to the list
 * item the read named"). Two items of one kind can sit at the same site (a
 * pension fund and a קופת גמל להשקעה at Phoenix), and the kind alone cannot
 * choose between them; the read can.
 *
 * Only a live item (not replaced, not marked as not needed) that names the
 * site and is of the file's kind can be named — `type` is the provider's
 * document type that owns the file after its kind was corrected, and its
 * `matchesRequiredDocument` is that one test.
 *
 * - A read from the text of the file names the item whose name holds the
 *   product words of the title ("קופת גמל להשקעה"), when exactly one does.
 * - A read by a model call names the item the call matched.
 *
 * Null in every other case: the caller then chooses as without this rule
 * (`fetchedTargetRow`). Pure; never changes the list.
 */
export function readNamedRow<Row extends Pick<ClientDocumentRow, 'id' | 'name' | 'status'>>(
  type: Pick<FetchDocumentType, 'matchesRequiredDocument'>,
  doc: Pick<FetchedDocument, 'productRead'>,
  clientDocs: readonly Row[],
): Row | null {
  const read = doc.productRead;
  if (!read) return null;
  const candidates = clientDocs.filter((row) => !DEAD.has(row.status) && type.matchesRequiredDocument(row));
  if (read.source === 'model') {
    return read.matchedDocumentId ? (candidates.find((row) => row.id === read.matchedDocumentId) ?? null) : null;
  }
  const title = read.title ? oneSpaced(read.title) : '';
  if (!title) return null;
  const holding = candidates.filter((row) => oneSpaced(row.name).includes(title));
  return holding.length === 1 ? holding[0]! : null;
}

/**
 * The document-type keys a fetch will actually cover: the client-agreed set
 * (per-document consent) intersected with what is still pending; falls back to
 * every pending type when the caller passed nothing (e.g. a single-type provider
 * whose LLM omitted the field). A provider that takes every document it finds
 * (`takesAllDocuments`, openspec `phoenix-fetch`) ignores both: the session
 * always covers every key the provider offers, so the runner downloads the
 * kinds the list lacks too and delivery creates their rows.
 */
export function effectiveFetchKeys(
  agreedKeys: string[] | null,
  pendingKeys: string[],
  spec: Pick<FetchProviderSpec, 'documents' | 'takesAllDocuments'>,
): string[] {
  if (spec.takesAllDocuments) return spec.documents.map((t) => t.key);
  const chosen = agreedKeys && agreedKeys.length > 0 ? agreedKeys.filter((k) => pendingKeys.includes(k)) : pendingKeys;
  return chosen.length > 0 ? chosen : pendingKeys;
}

/** The document type of a provider that owns this fetched file, if any. */
export function owningType(spec: Pick<FetchProviderSpec, 'documents'>, doc: FetchedDocument): FetchDocumentType | undefined {
  return spec.documents.find((t) => typeOwnsFetched(t, doc));
}
