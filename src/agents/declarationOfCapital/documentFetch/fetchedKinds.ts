import type { FetchDocumentType, FetchProviderSpec } from './providers.js';
import type { FetchedDocument } from './types.js';

/**
 * The product read of a download (openspec `harel-provident-fund-kind`).
 *
 * Some sites list two products in one group: Harel's reports page shows
 * provident funds (קופת גמל) and study funds (קרן השתלמות) under "גמל והשתלמות"
 * and names no product per row. The runner can only tag such a file with the
 * group's kind, so before the delivery chooses a list item the product is read
 * from the file itself, once per account, and the kind is corrected.
 *
 * No imports of llm/db/audit: the reader is a parameter, so the tests run it
 * with a fake reader (tests/fetchedKinds.test.ts).
 */

/**
 * Reads one downloaded file and answers the catalog type it is (a type key of
 * the client's own catalog), or null when the read gave no answer. May throw:
 * a failed read counts as no answer.
 */
export type FetchedProductReader = (doc: FetchedDocument) => Promise<string | null>;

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
 * Corrects the kinds of the documents a shared group produced.
 *
 * Per account, the files are read one by one, in download order, until one
 * answer is a product of the provider; every file of the account then carries
 * that product's kind. An account no file decides (the read fails, or every
 * answer is another document type) keeps the kind the runner gave. Reader
 * errors never leave this function: a delivery must not fail on the read.
 */
export async function resolveFetchedKinds(
  spec: Pick<FetchProviderSpec, 'documents'>,
  docs: readonly FetchedDocument[],
  readDocumentType: FetchedProductReader,
  fetchTypeKey: (capitalTypeKey: string) => string = (key) => key,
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
    };
    for (const i of group.docIndexes) {
      const doc = docs[i]!;
      let documentType: string | null = null;
      try {
        documentType = await readDocumentType(doc);
      } catch {
        documentType = null;
      }
      if (documentType) entry.documentType = documentType;
      const kind = kindOfReadType(spec, documentType, fetchTypeKey);
      if (!kind) continue;
      entry.decidedBy = doc.filename;
      entry.documentType = documentType;
      entry.kind = kind;
      entry.read = true;
      break;
    }
    if (entry.read) for (const i of group.docIndexes) resolved[i]!.kind = entry.kind;
    accounts.push(entry);
  }
  return { docs: resolved, accounts };
}

/**
 * The detail of the `document_fetch.product_read` step: every account of a
 * shared group with the product decided and the file that decided it. Null
 * when no document of the delivery needed the read — no step is written then.
 */
export function productReadDetail(
  provider: string,
  clientName: string | null,
  accounts: readonly AccountProductRead[],
): { clientName: string | null; provider: string; accounts: AccountProductRead[] } | null {
  if (accounts.length === 0) return null;
  return { clientName, provider, accounts: accounts.map((a) => ({ ...a })) };
}
