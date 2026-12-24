import type { FetchDocumentType, FetchProviderSpec } from './providers.js';
import type { FetchedDocument, FetchedProductRead } from './types.js';

/**
 * The product read of a download (openspec `harel-provident-fund-kind`,
 * `phoenix-provident-fund-kind`).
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
  /** The file whose content decided the product; null when none did. */
  decidedBy: string | null;
  /** The catalog type the deciding file was read as; when none decided, the last answer the read gave (null when it gave none). */
  documentType: string | null;
  /** The kind the account's files carry after the read. */
  kind: string;
  /** True when the product was read from a file; false when the runner's kind was kept because nothing could be read. */
  read: boolean;
  /** How the product was decided: by code from the text of the file, by a model call, or null when nothing was read. */
  decidedFrom: FetchedProductRead['source'] | null;
  /** The product words of the tax certificate title the code found (for example "קופת גמל להשקעה"); null otherwise. */
  title: string | null;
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
 * of its own.
 */
export function accountsNeedingRead(
  spec: Pick<FetchProviderSpec, 'documents'>,
  docs: readonly FetchedDocument[],
): Array<{ accountNumber: string | null; docIndexes: number[] }> {
  const groups: Array<{ accountNumber: string | null; docIndexes: number[] }> = [];
  for (const [i, doc] of docs.entries()) {
    if (!typeOfKind(spec, doc.kind)?.productReadFromFile) continue;
    const accountNumber = doc.accountNumber?.trim() || null;
    const group = accountNumber ? groups.find((g) => g.accountNumber === accountNumber) : undefined;
    if (group) group.docIndexes.push(i);
    else groups.push({ accountNumber, docIndexes: [i] });
  }
  return groups;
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
    // A rule may only name a kind of its own provider.
    if (!found || !typeOfKind(spec, found.kind)) continue;
    entry.decidedBy = doc.filename;
    entry.kind = found.kind;
    entry.read = true;
    entry.decidedFrom = 'file_text';
    entry.title = found.title;
    return true;
  }
  return false;
}

/**
 * The model round of one account: one `file_classification` read per file, in
 * download order, until one answer is a product of the provider.
 */
async function decideFromModel(
  spec: Pick<FetchProviderSpec, 'documents'>,
  docs: readonly FetchedDocument[],
  docIndexes: readonly number[],
  entry: AccountProductRead,
  readDocumentType: FetchedProductReader,
  fetchTypeKey: (capitalTypeKey: string) => string,
): Promise<boolean> {
  for (const i of docIndexes) {
    const doc = docs[i]!;
    let answer: FetchedProductAnswer | null = null;
    try {
      answer = await readDocumentType(doc);
    } catch {
      answer = null;
    }
    const documentType = answer?.documentType ?? null;
    if (documentType) entry.documentType = documentType;
    const kind = kindOfReadType(spec, documentType, fetchTypeKey);
    if (!kind) continue;
    entry.decidedBy = doc.filename;
    entry.documentType = documentType;
    entry.kind = kind;
    entry.read = true;
    entry.decidedFrom = 'model';
    entry.matchedDocumentId = answer?.matchedDocumentId ?? null;
    return true;
  }
  return false;
}

/**
 * Corrects the kinds of the documents a shared group produced.
 *
 * Per account: first the text round (when the provider's type has a text rule
 * and a text reader was given), then, only when it decided nothing, the model
 * round. Every file of the account then carries the decided product's kind
 * and what the read found (`productRead`). An account neither round decides
 * keeps the kind the runner gave. Reader errors never leave this function: a
 * delivery must not fail on the read.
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
      decidedBy: null,
      documentType: null,
      kind: first.kind!,
      read: false,
      decidedFrom: null,
      title: null,
      matchedDocumentId: null,
    };
    const rule = typeOfKind(spec, first.kind)?.productFromText;
    const decided =
      (rule && readText ? await decideFromText(spec, rule, docs, group.docIndexes, entry, readText) : false) ||
      (await decideFromModel(spec, docs, group.docIndexes, entry, readDocumentType, fetchTypeKey));
    if (decided && entry.decidedFrom) {
      const productRead: FetchedProductRead = {
        source: entry.decidedFrom,
        title: entry.title,
        matchedDocumentId: entry.matchedDocumentId,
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

/** One account of the `document_fetch.product_read` step: what the read decided, and the list item it named. */
export type ProductReadStepAccount = Omit<AccountProductRead, 'matchedDocumentId'> & {
  /** The name of the list item the read named (by the title, or by the model call); null when it named none. */
  item: string | null;
};

/**
 * The detail of the `document_fetch.product_read` step: every account of a
 * shared group with the product decided, how it was decided, the file that
 * decided it and the list item the read named. Null when no document of the
 * delivery needed the read — no step is written then.
 *
 * `itemNameOf` answers the name of the list item an account's read named; the
 * caller owns the client's list (deliver.ts, with fetchedRows.ts · readNamedRow).
 */
export function productReadDetail(
  provider: string,
  clientName: string | null,
  accounts: readonly AccountProductRead[],
  itemNameOf: (account: AccountProductRead) => string | null = () => null,
): { clientName: string | null; provider: string; accounts: ProductReadStepAccount[] } | null {
  if (accounts.length === 0) return null;
  return {
    clientName,
    provider,
    accounts: accounts.map((account) => {
      const { matchedDocumentId: _matched, ...rest } = account;
      return { ...rest, item: itemNameOf(account) };
    }),
  };
}
