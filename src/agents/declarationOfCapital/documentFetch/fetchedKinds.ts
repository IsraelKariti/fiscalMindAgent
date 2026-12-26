import type { FetchDocumentType, FetchProviderSpec } from './providers.js';
import { OTHER_KIND, type FetchedDocument, type FetchedProductRead, type LeftOutReason } from './types.js';

/**
 * The product read of a download (openspec `harel-provident-fund-kind`,
 * `phoenix-provident-fund-kind`, `pension-all-year-files`).
 *
 * Some sites list two products in one group: the reports pages of Harel and
 * Phoenix show provident funds (קופת גמל) and study funds (קרן השתלמות) under
 * "גמל והשתלמות" and name no product per row. The runner can only tag such a
 * file with the group's kind, so before the delivery chooses a list item the
 * product is read from the file itself, once per account, and the kind is
 * corrected.
 *
 * Two ways to read, in this order: code, from the text of the file (the
 * provider's `productFromText` rule — no model, the same answer every time),
 * and only when that gives nothing, one `file_classification` call per file.
 *
 * The same read decides a file whose place on the site says nothing (the kind
 * `other`: a section, a sector, a product or a card nobody mapped). Such a
 * file has no kind to fall back on: when the read names a product of the
 * provider the file carries that kind, and otherwise the file is left out of
 * the delivery (`leftOut`), with the reason. A file of a known kind is left
 * out only when code read it as life insurance with no savings.
 *
 * No imports of llm/db/audit or of a PDF reader: both readers are parameters,
 * so the tests run with fake readers (tests/fetchedKinds.test.ts).
 */

/** What one `file_classification` read of a downloaded file answered. */
export interface FetchedProductAnswer {
  /** The catalog type the file is (a type key of the client's own catalog); null when the call named none. */
  documentType: string | null;
  /** The list item the call matched the file to, after its own checks; null when it matched none. */
  matchedDocumentId: string | null;
}

/**
 * Reads one downloaded file with a model call, or answers null when the read
 * gave no answer. May throw: a failed read counts as no answer.
 */
export type FetchedProductReader = (doc: FetchedDocument) => Promise<FetchedProductAnswer | null>;

/**
 * Returns the text of one downloaded file, for the provider's text rule. May
 * throw (not a PDF, no text layer, a file the reader cannot parse): a failed
 * read counts as no answer.
 */
export type FetchedTextReader = (doc: FetchedDocument) => Promise<string>;

/** What the read decided for one account of a shared group; one entry of the trace step. */
export interface AccountProductRead {
  /** The site's account number; null for a file the site gave no number for (a group of one). */
  accountNumber: string | null;
  /** The names of the account's files in this download, in download order. */
  files: string[];
  /** The places of the account's files in the list the read was given. Not part of the trace step. */
  docIndexes: number[];
  /** The file whose content decided the product; null when none did. */
  decidedBy: string | null;
  /** The catalog type the deciding file was read as; when none decided, the last answer the read gave (null when it gave none). */
  documentType: string | null;
  /** The kind the account's files carry after the read. */
  kind: string;
  /** The kind the runner gave the account's files, from their place on the site. */
  fromKind: string;
  /** The place on the site the account's first file came from, as the site prints it; null when the site gave none. */
  place: string | null;
  /** True when the product was read from a file; false when the runner's kind was kept because nothing could be read. */
  read: boolean;
  /** How the product was decided: by code from the text of the file, by a model call, or null when nothing was read. */
  decidedFrom: FetchedProductRead['source'] | null;
  /** The words of the file the code decided by (for example "קופת גמל להשקעה", "שם קרן הפנסיה"); null otherwise. */
  title: string | null;
  /** The product the text rule named (productOfText.ts · TextProduct); null when the rule names none, and for a model read. */
  product: string | null;
  /** Set when the files of the account are left out of the delivery, with the reason; null otherwise. */
  leftOut: LeftOutReason | null;
  /** The list item the model call matched the deciding file to; null otherwise. */
  matchedDocumentId: string | null;
}

export interface ResolvedFetchedKinds {
  /** The delivery's documents, same order, with the corrected kinds. */
  docs: FetchedDocument[];
  /** One entry per account that needed the read; empty when no document did. */
  accounts: AccountProductRead[];
}

/** The document type of the provider that carries a kind. */
function typeOfKind(spec: Pick<FetchProviderSpec, 'documents'>, kind: string | null | undefined): FetchDocumentType | undefined {
  return spec.documents.find((t) => t.key === kind);
}

/**
 * The kind of the provider a read catalog type stands for, or null when the
 * answer is none of the provider's products (another document type entirely).
 * `fetchTypeKey` maps a provider's capital-declaration type to the client's own
 * catalog (the collector profile's), the same mapping `planFetchedRows` uses.
 */
export function kindOfReadType(
  spec: Pick<FetchProviderSpec, 'documents'>,
  documentType: string | null,
  fetchTypeKey: (capitalTypeKey: string) => string = (key) => key,
): string | null {
  if (!documentType) return null;
  return spec.documents.find((t) => t.catalogTypeKey && fetchTypeKey(t.catalogTypeKey) === documentType)?.key ?? null;
}

/**
 * Which of the delivery's documents need the product read, grouped by account
 * in download order. A document needs it when its kind is one the provider
 * marks `productReadFromFile`; a document with no account number is a group
 * of its own. Two kinds never share a group: an account number of a section
 * nobody mapped says nothing about a fund account with the same number.
 */
export function accountsNeedingRead(
  spec: Pick<FetchProviderSpec, 'documents'>,
  docs: readonly FetchedDocument[],
): Array<{ accountNumber: string | null; docIndexes: number[] }> {
  const groups: Array<{ accountNumber: string | null; kind: string; docIndexes: number[] }> = [];
  for (const [i, doc] of docs.entries()) {
    if (!doc.kind || !typeOfKind(spec, doc.kind)?.productReadFromFile) continue;
    const accountNumber = doc.accountNumber?.trim() || null;
    const group = accountNumber ? groups.find((g) => g.accountNumber === accountNumber && g.kind === doc.kind) : undefined;
    if (group) group.docIndexes.push(i);
    else groups.push({ accountNumber, kind: doc.kind, docIndexes: [i] });
  }
  return groups.map(({ accountNumber, docIndexes }) => ({ accountNumber, docIndexes }));
}

/**
 * The text round of one account: the files are read as text one by one, in
 * download order, until the provider's rule finds a product in one of them.
 * True when a file decided. The whole account is tried before any model call:
 * the title often sits in one file of the account only (Harel's tax
 * certificate has it, its short report does not).
 */
async function decideFromText(
  spec: Pick<FetchProviderSpec, 'documents'>,
  rule: NonNullable<FetchDocumentType['productFromText']>,
  docs: readonly FetchedDocument[],
  docIndexes: readonly number[],
  entry: AccountProductRead,
  readText: FetchedTextReader,
): Promise<boolean> {
  for (const i of docIndexes) {
    const doc = docs[i]!;
    let found: ReturnType<typeof rule> = null;
    try {
      found = rule(await readText(doc));
    } catch {
      found = null;
    }
    if (!found) continue;
    if (found.leftOut) {
      // The file is no document of the list (life insurance with no savings): the kind stays, the account leaves the delivery.
      entry.leftOut = found.leftOut;
    } else {
      // A rule may only name a kind of its own provider, and never the kind that stands for "not known".
      if (found.kind === OTHER_KIND || !typeOfKind(spec, found.kind)) continue;
      // Nor a kind the read of this place may not decide (the Phoenix pension sector holds no study fund).
      const allowed = typeOfKind(spec, entry.fromKind)?.productReadKinds;
      if (allowed && !allowed.includes(found.kind)) continue;
      entry.kind = found.kind;
    }
    entry.decidedBy = doc.filename;
    entry.read = true;
    entry.decidedFrom = 'file_text';
    entry.title = found.title;
    entry.product = found.product ?? null;
    return true;
  }
  return false;
}

/**
 * The model round of one account: one `file_classification` read per file, in
 * download order, until one answer is a product of the provider. Answers
 * `decided` when a file decided, `answered` when at least one call answered
 * and no answer is a product of the provider, and `no_answer` when no call
 * answered (every call failed, or no file could be read).
 */
async function decideFromModel(
  spec: Pick<FetchProviderSpec, 'documents'>,
  docs: readonly FetchedDocument[],
  docIndexes: readonly number[],
  entry: AccountProductRead,
  readDocumentType: FetchedProductReader,
  fetchTypeKey: (capitalTypeKey: string) => string,
): Promise<'decided' | 'answered' | 'no_answer'> {
  let answered = false;
  for (const i of docIndexes) {
    const doc = docs[i]!;
    let answer: FetchedProductAnswer | null = null;
    try {
      answer = await readDocumentType(doc);
    } catch {
      answer = null;
    }
    if (answer) answered = true;
    const documentType = answer?.documentType ?? null;
    if (documentType) entry.documentType = documentType;
    const kind = kindOfReadType(spec, documentType, fetchTypeKey);
    if (!kind) continue;
    // An answer the read of this place may not decide is no answer: the file keeps its kind.
    const allowed = typeOfKind(spec, entry.fromKind)?.productReadKinds;
    if (allowed && !allowed.includes(kind)) continue;
    entry.decidedBy = doc.filename;
    entry.documentType = documentType;
    entry.kind = kind;
    entry.read = true;
    entry.decidedFrom = 'model';
    entry.matchedDocumentId = answer?.matchedDocumentId ?? null;
    return 'decided';
  }
  return answered ? 'answered' : 'no_answer';
}

/**
 * Corrects the kinds of the documents a shared group produced.
 *
 * Per account: first the text round (when the provider's type has a text rule
 * and a text reader was given), then, only when it decided nothing, the model
 * round. Every file of the account then carries the decided product's kind
 * and what the read found (`productRead`). An account neither round decides
 * keeps the kind the runner gave, except an account of the kind `other`: it
 * has no kind to keep, so its files are marked left out (`productRead.leftOut`),
 * as "no document of the list" when a model call answered and as "could not be
 * read" when none did. Reader errors never leave this function: a delivery
 * must not fail on the read.
 */
export async function resolveFetchedKinds(
  spec: Pick<FetchProviderSpec, 'documents'>,
  docs: readonly FetchedDocument[],
  readDocumentType: FetchedProductReader,
  fetchTypeKey: (capitalTypeKey: string) => string = (key) => key,
  readText?: FetchedTextReader,
): Promise<ResolvedFetchedKinds> {
  const resolved = docs.map((doc) => ({ ...doc }));
  const accounts: AccountProductRead[] = [];
  for (const group of accountsNeedingRead(spec, docs)) {
    const first = docs[group.docIndexes[0]!]!;
    const entry: AccountProductRead = {
      accountNumber: group.accountNumber,
      files: group.docIndexes.map((i) => docs[i]!.filename),
      docIndexes: [...group.docIndexes],
      decidedBy: null,
      documentType: null,
      kind: first.kind!,
      fromKind: first.kind!,
      place: first.siteGroup?.trim() || null,
      read: false,
      decidedFrom: null,
      title: null,
      product: null,
      leftOut: null,
      matchedDocumentId: null,
    };
    const rule = typeOfKind(spec, first.kind)?.productFromText;
    let decided = rule && readText ? await decideFromText(spec, rule, docs, group.docIndexes, entry, readText) : false;
    if (!decided) {
      const model = await decideFromModel(spec, docs, group.docIndexes, entry, readDocumentType, fetchTypeKey);
      decided = model === 'decided';
      // A file of an unknown place has no kind to keep: with no product of the provider it leaves the delivery.
      if (!decided && first.kind === OTHER_KIND) {
        entry.leftOut = model === 'answered' ? 'not_a_list_document' : 'could_not_be_read';
        entry.decidedFrom = 'model';
      }
    }
    if ((decided || entry.leftOut) && entry.decidedFrom) {
      const productRead: FetchedProductRead = {
        source: entry.decidedFrom,
        title: entry.title,
        matchedDocumentId: entry.matchedDocumentId,
        product: entry.product,
        fromKind: entry.fromKind,
        leftOut: entry.leftOut,
      };
      for (const i of group.docIndexes) {
        resolved[i]!.kind = entry.kind;
        resolved[i]!.productRead = productRead;
      }
    }
    accounts.push(entry);
  }
  return { docs: resolved, accounts };
}

/** True for a document the product read left out of the delivery. */
export function isLeftOut(doc: Pick<FetchedDocument, 'productRead'>): boolean {
  return Boolean(doc.productRead?.leftOut);
}

/** One account of the `document_fetch.product_read` step: what the read decided, and the list item it named. */
export type ProductReadStepAccount = Omit<AccountProductRead, 'matchedDocumentId' | 'docIndexes'> & {
  /** The name of the list item the account's files go to; null when they go to none (also when they are left out). */
  item: string | null;
  /** True when that item is created by this delivery. */
  created: boolean;
};

/** The list item of an account, for the trace step: its name alone, or its name and whether this delivery creates it. */
export type ProductReadItem = string | { name: string; created: boolean } | null;

/**
 * The detail of the `document_fetch.product_read` step: every account whose
 * files were read, with the place on the site, the product decided, how it was
 * decided, the words and the file that decided it, and what happened to the
 * files: the list item the read named, or that they were left out and why. It
 * holds no line of a file: of a deciding line only the product words are kept.
 * Null when no document of the delivery needed the read — no step is written
 * then.
 *
 * `itemNameOf` answers the list item the files of an account go to; the caller
 * owns the client's list (deliver.ts). It is not asked for an account that is
 * left out.
 */
export function productReadDetail(
  provider: string,
  clientName: string | null,
  accounts: readonly AccountProductRead[],
  itemNameOf: (account: AccountProductRead) => ProductReadItem = () => null,
): { clientName: string | null; provider: string; accounts: ProductReadStepAccount[] } | null {
  if (accounts.length === 0) return null;
  return {
    clientName,
    provider,
    accounts: accounts.map((account) => {
      const { matchedDocumentId: _matched, docIndexes: _indexes, ...rest } = account;
      const item = account.leftOut ? null : itemNameOf(account);
      const name = typeof item === 'string' ? item : (item?.name ?? null);
      return { ...rest, item: name, created: typeof item === 'object' && item !== null && item.created };
    }),
  };
}
