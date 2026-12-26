import type { ClientDocumentRow } from '../../../db/types.js';
import { getCatalogType, papersOf } from '../catalog.js';
import { institutionLabelHe } from '../institutions.js';
import type { FetchDocumentType, FetchProviderSpec } from './providers.js';
import { typeOwnsFetched } from './providers.js';
import { OTHER_KIND, type FetchedDocument } from './types.js';
import { namesSupplementaryFund } from './pensionFundOfText.js';
import { FUND_ITEM_NAME_HE, FUND_PRODUCT_WORDS_HE, fundProductOfItemName, kindKeyOf, type FundProduct, type NamedFundProduct } from './fundProduct.js';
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

/** The words of an item name that name a pension fund (Migdal's fund is "מקפת"). */
const PENSION_FUND_NAME = /פנסיה|מקפת/;

/**
 * The list item of a pension fund file, by the fund the file names (openspec
 * `document-fetch`, "A pension fund file goes to the item of its own fund when
 * the list holds two"). A client can hold a comprehensive fund and a
 * supplementary fund at one company, each with its own item; the kind alone
 * cannot choose between them, the fund the file prints can
 * (pensionFundOfText.ts, set on the file as `pensionFund`).
 *
 * `type` is the provider's pension document type; only its live items (not
 * replaced, not marked as not needed) count. The rule answers only when the
 * list holds two or more of them and exactly one names the supplementary fund
 * ("משלימה" or "כללית"):
 * - a supplementary fund file goes to that item;
 * - a comprehensive fund file goes to the item that names a pension fund and
 *   not the supplementary fund, when exactly one such item exists.
 *
 * Null in every other case: the caller then chooses as without this rule
 * (`fetchedTargetRow`). Pure; never changes the list.
 */
export function pensionFundTargetRow<Row extends Pick<ClientDocumentRow, 'name' | 'status'>>(
  type: Pick<FetchDocumentType, 'matchesRequiredDocument'>,
  doc: Pick<FetchedDocument, 'pensionFund'>,
  clientDocs: readonly Row[],
): Row | null {
  if (!doc.pensionFund) return null;
  const live = clientDocs.filter((row) => !DEAD.has(row.status) && type.matchesRequiredDocument(row));
  if (live.length < 2) return null;
  const supplementary = live.filter((row) => namesSupplementaryFund(row.name));
  if (supplementary.length !== 1) return null;
  if (doc.pensionFund === 'supplementary') return supplementary[0]!;
  const comprehensive = live.filter((row) => !namesSupplementaryFund(row.name) && PENSION_FUND_NAME.test(row.name));
  return comprehensive.length === 1 ? comprehensive[0]! : null;
}

/**
 * The document-type keys a fetch will actually cover: the client-agreed set
 * (per-document consent) intersected with what is still pending; falls back to
 * every pending type when the caller passed nothing (e.g. a single-type provider
 * whose LLM omitted the field). A provider that takes every document it finds
 * (`takesAllDocuments`, openspec `phoenix-fetch`) ignores both: the session
 * always covers every key the provider offers, so the runner downloads the
 * kinds the list lacks too and delivery creates their rows.
 *
 * The key `other` (a place on the site nobody mapped) is always sent when the
 * provider has that type: no list item stands for it, so it is never pending,
 * and the runner must still walk such a place (openspec `document-fetch`).
 */
export function effectiveFetchKeys(
  agreedKeys: string[] | null,
  pendingKeys: string[],
  spec: Pick<FetchProviderSpec, 'documents' | 'takesAllDocuments'>,
): string[] {
  if (spec.takesAllDocuments) return spec.documents.map((t) => t.key);
  const chosen = agreedKeys && agreedKeys.length > 0 ? agreedKeys.filter((k) => pendingKeys.includes(k)) : pendingKeys;
  const keys = chosen.length > 0 ? chosen : pendingKeys;
  const offersOther = spec.documents.some((t) => t.key === OTHER_KIND);
  return offersOther && keys.length > 0 && !keys.includes(OTHER_KIND) ? [...keys, OTHER_KIND] : keys;
}

/** The document type of a provider that owns this fetched file, if any. */
export function owningType(spec: Pick<FetchProviderSpec, 'documents'>, doc: FetchedDocument): FetchDocumentType | undefined {
  return spec.documents.find((t) => typeOwnsFetched(t, doc));
}

// ── Fund parts (openspec `altshuler-file-split-by-fund`) ─────────────────────

/** Reads the fund product a list item of the site names; null for a row that is no fund item of the site. */
export type FundItemProduct = (name: string) => NamedFundProduct | null;

/** The other of the two provident products: a client often calls an investment provident fund "קופת גמל". */
function nearProductOf(product: FundProduct): FundProduct | null {
  if (product === 'provident_fund') return 'investment_provident_fund';
  if (product === 'investment_provident_fund') return 'provident_fund';
  return null;
}

/**
 * The list item a fund part is filed under (openspec `altshuler-fetch`, "Each
 * part is filed under the list item of its own fund product"). Only a live
 * item (not replaced, not marked as not needed) of the site can be chosen:
 *
 * 1. an item that names the part's product — several: by the employer the
 *    part names, else the first (`fetchedTargetRow`'s rule);
 * 2. else, for a provident / investment provident part, an item that names
 *    the other of the two, when no part of the download is of that item's
 *    own product;
 * 3. else, for a part that is not a study fund, a general fund item of the site.
 *
 * Null when none fits: the delivery then creates an item (`planFundPartRows`)
 * or leaves the part unattached. A pension part never reaches a provident
 * item, and a study fund part only a study fund item. Pure.
 */
export function fundPartTargetRow<Row extends Pick<ClientDocumentRow, 'name' | 'status'>>(
  part: Pick<FetchedDocument, 'fundProduct' | 'employerName'>,
  allParts: readonly Pick<FetchedDocument, 'fundProduct'>[],
  clientDocs: readonly Row[],
  itemProduct: FundItemProduct,
): Row | null {
  const product = part.fundProduct;
  if (!product) return null;
  const live = clientDocs.filter((row) => !DEAD.has(row.status)).map((row) => ({ row, product: itemProduct(row.name) }));
  const naming = (wanted: NamedFundProduct): Row[] => live.filter((x) => x.product === wanted).map((x) => x.row);
  const among = (rows: Row[]): Row | null => fetchedTargetRow({ matchesRequiredDocument: () => true }, part, rows);

  const exact = naming(product);
  if (exact.length > 0) return among(exact);
  const near = nearProductOf(product);
  if (near && !allParts.some((p) => p.fundProduct === near)) {
    const rows = naming(near);
    if (rows.length > 0) return among(rows);
  }
  if (product !== 'study_fund') return naming('general')[0] ?? null;
  return null;
}

/**
 * The list item the model read of a file named, for a file in which code found
 * no title (openspec `altshuler-fetch`, "A file that code cannot read…"): a
 * live fund item of the site, of the catalog type the call read. Null in every
 * other case — the caller then files the file by the site tab it came from.
 */
export function modelNamedFundRow<Row extends Pick<ClientDocumentRow, 'id' | 'name' | 'status' | 'type_key'>>(
  answer: { documentType: string | null; matchedDocumentId: string | null } | null,
  clientDocs: readonly Row[],
  itemProduct: FundItemProduct,
): Row | null {
  if (!answer?.matchedDocumentId || !answer.documentType) return null;
  const row = clientDocs.find((r) => r.id === answer.matchedDocumentId);
  if (!row || DEAD.has(row.status) || itemProduct(row.name) === null) return null;
  return row.type_key === answer.documentType ? row : null;
}

/** One list item to create for a fund product the list lacked. */
export interface FundRowInstance {
  product: FundProduct;
  name: string;
  description: string;
  paperKey: string | null;
  /** Indexes into the delivery's parts — every part of this product that found no item. */
  partIndexes: number[];
}

/**
 * The items to create on one row of the client's catalog: `resolve` settles a
 * still-open (or not-needed) row as needed, `add` inserts next to a settled
 * row. One plan per target row, so two products of one catalog type (a
 * provident fund and an investment provident fund) are created in one write.
 */
export interface FundRowPlan {
  catalogTypeKey: string;
  action: 'resolve' | 'add';
  targetRowId: string;
  instances: FundRowInstance[];
}

/**
 * The name of an item created for one fund product. It must name that product
 * alone by the word rule, so the next download finds the item:
 * - a catalog name that already names this one product (the study fund types)
 *   is used as it is;
 * - a catalog name that carries the type's short name ("קרן פנסיה / קופת גמל",
 *   the annual report type) names the product in its place;
 * - else (the capital type "קופות גמל ופנסיה", a general name) the name is
 *   built from the product: "אישור יתרת קופת גמל להשקעה ליום 31.12.<year>".
 */
function fundItemName(catalog: { nameHe: string; shortNameHe?: string }, product: FundProduct, year: string, siteNameHe: string): string {
  const catalogName = catalog.nameHe.replaceAll('{{tax_year}}', year);
  if (fundProductOfItemName(catalogName) === product) return `${catalogName} — ${siteNameHe}`;
  if (catalog.shortNameHe && catalogName.includes(catalog.shortNameHe)) {
    return `${catalogName.replace(catalog.shortNameHe, () => FUND_PRODUCT_WORDS_HE[product])} — ${siteNameHe}`;
  }
  return `${FUND_ITEM_NAME_HE[product]} ליום 31.12.${year} — ${siteNameHe}`;
}

/**
 * The list items a delivery of fund parts must create (openspec
 * `altshuler-fetch`, "A fund product the list lacks gets its own list item").
 * For every product whose parts found no item by `fundPartTargetRow`:
 * - the client's row of the product's catalog type still `unresolved` or
 *   settled as `not_required` → `resolve` it as needed;
 * - else any row of that type that left `unresolved` → `add` next to it;
 * - else (the client's list has no row of that type) → nothing: the parts
 *   stay unattached.
 *
 * The name is built from the product, not from the catalog name: the catalog
 * name of the pension and provident type holds both "גמל" and "פנסיה" and
 * would be a general item by the word rule. Pure.
 */
export function planFundPartRows(
  spec: Pick<FetchProviderSpec, 'documents' | 'siteNameHe'>,
  parts: readonly FetchedDocument[],
  clientDocs: readonly ClientDocumentRow[],
  taxYear: number,
  itemProduct: FundItemProduct,
  fetchTypeKey: (capitalTypeKey: string) => string = (key) => key,
): FundRowPlan[] {
  const plans: FundRowPlan[] = [];
  const lacking = new Map<FundProduct, number[]>();
  for (const [i, part] of parts.entries()) {
    if (!part.fundProduct || fundPartTargetRow(part, parts, clientDocs, itemProduct)) continue;
    lacking.set(part.fundProduct, [...(lacking.get(part.fundProduct) ?? []), i]);
  }
  const year = String(taxYear);
  for (const [product, partIndexes] of lacking) {
    const capitalTypeKey = spec.documents.find((t) => t.key === kindKeyOf(product))?.catalogTypeKey;
    if (!capitalTypeKey) continue;
    const typeKey = fetchTypeKey(capitalTypeKey);
    const catalog = getCatalogType(typeKey);
    if (!catalog) continue;
    const ofType = clientDocs.filter((row) => row.type_key === typeKey);
    const openRow = ofType.find((row) => row.status === 'unresolved' || row.status === 'not_required');
    const target = openRow ?? ofType.find((row) => row.status !== 'unresolved');
    if (!target) continue;
    const papers = papersOf(typeKey);
    const instance: FundRowInstance = {
      product,
      name: fundItemName(catalog, product, year, spec.siteNameHe),
      description: catalog.descriptionHe.replaceAll('{{tax_year}}', year),
      paperKey: papers.length === 1 ? papers[0]!.key : null,
      partIndexes,
    };
    const plan = plans.find((p) => p.targetRowId === target.id);
    if (plan) plan.instances.push(instance);
    else plans.push({ catalogTypeKey: typeKey, action: openRow ? 'resolve' : 'add', targetRowId: target.id, instances: [instance] });
  }
  return plans;
}
