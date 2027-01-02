import { createHash } from 'node:crypto';
import { pdfText } from '../../shared/pdfText.js';
import { holdsCapitalDeclarationCertificate } from './capitalDeclarationText.js';
import type { FetchedDocument } from './types.js';

/**
 * The filter of a site that keeps only capital declaration files (openspec
 * `document-fetch`, "A site that keeps only capital declaration files drops
 * every other downloaded file").
 *
 * The owner's rule (2026-12-26): the accountant needs only a file that holds
 * the words "אישור מס להצהרת הון". A wide download brings more than that (a
 * list of deposits, a risk policy, a short report with no certificate), so the
 * text of every downloaded file is read in code first, and a file without the
 * words leaves the delivery: it is not stored, not attached, not read by any
 * model and not counted in the texts. Only its name, its place on the site and
 * the reason stay, in the trace step `document_fetch.files_filtered`.
 *
 * No model call here, by the owner's choice: a file with no readable text (a
 * scan, a file that is not a PDF) is dropped.
 *
 * The text reader is a parameter, so the tests run with hand-written text
 * (tests/keepCapitalDeclarationFiles.test.ts).
 */

/** Why a downloaded file was kept or dropped. */
export type KeepReason = 'words_found' | 'words_not_found' | 'no_text' | 'copy';

/** What the filter decided for one downloaded file; one entry of the trace step. */
export interface KeptFileDecision {
  /** The name of the file on the site (its row title), else its file name. */
  name: string;
  /** The place on the site the file came from (a tab, a section, a card), as the site prints it; null when the site gave none. */
  place: string | null;
  kept: boolean;
  reason: KeepReason;
}

export interface KeptFiles {
  /** The files that go on through the delivery, in download order. */
  kept: FetchedDocument[];
  /** One decision per downloaded file, in download order. */
  decisions: KeptFileDecision[];
}

/** Returns the text of one downloaded file. May throw (not a PDF, a file the reader cannot open): that counts as no text. */
export type KeepTextReader = (doc: FetchedDocument) => Promise<string>;

const isPdf = (doc: Pick<FetchedDocument, 'contentType' | 'buffer'>): boolean =>
  doc.contentType === 'application/pdf' || doc.buffer.subarray(0, 5).equals(Buffer.from('%PDF-'));

/** The default reader: the text of a PDF, read in code. A file that is not a PDF has no text. */
const readPdfText: KeepTextReader = async (doc) => (isPdf(doc) ? pdfText(doc.buffer) : '');

/**
 * keeps_only_capital_files_for: does the rule run for this delivery? Only for a
 * site that holds other files too (`keepsOnlyCapitalDeclarationFiles`), and
 * only for a client whose documents are collected for a capital declaration:
 * both capital declaration agent types, never the annual report (openspec
 * `capital-declaration-formless`).
 */
export function keepsOnlyCapitalFilesFor(spec: { keepsOnlyCapitalDeclarationFiles?: boolean }, profile: { work: 'capital_declaration' | 'annual_report' }): boolean {
  return spec.keepsOnlyCapitalDeclarationFiles === true && profile.work === 'capital_declaration';
}

/**
 * Splits the files of a download into the ones that hold the capital
 * declaration certificate and the rest. A file whose bytes equal an earlier
 * file of the same download is a copy: it is dropped, with the reason `copy`
 * when the earlier file was kept and with that file's own reason otherwise.
 * Never throws: a file that cannot be read is dropped as `no_text`.
 */
export async function keepCapitalDeclarationFiles(
  fetched: readonly FetchedDocument[],
  readText: KeepTextReader = readPdfText,
): Promise<KeptFiles> {
  const kept: FetchedDocument[] = [];
  const decisions: KeptFileDecision[] = [];
  const earlier = new Map<string, KeepReason>();
  for (const doc of fetched) {
    const hash = createHash('sha256').update(doc.buffer).digest('hex');
    const seen = earlier.get(hash);
    let reason: KeepReason;
    if (seen) {
      reason = seen === 'words_found' ? 'copy' : seen;
    } else {
      let text = '';
      try {
        text = await readText(doc);
      } catch {
        text = '';
      }
      reason = !text.trim() ? 'no_text' : holdsCapitalDeclarationCertificate(text) ? 'words_found' : 'words_not_found';
      earlier.set(hash, reason);
    }
    const keep = reason === 'words_found';
    if (keep) kept.push(doc);
    decisions.push({ name: doc.title?.trim() || doc.filename, place: doc.siteGroup?.trim() || null, kept: keep, reason });
  }
  return { kept, decisions };
}

/**
 * The detail of the `document_fetch.files_filtered` step: every downloaded
 * file with its name on the site, its place, whether it was kept and why. It
 * holds no text of a file. Written also when nothing was dropped.
 */
export function filesFilteredDetail(
  provider: string,
  clientName: string | null,
  decisions: readonly KeptFileDecision[],
): { clientName: string | null; provider: string; kept: number; dropped: number; files: KeptFileDecision[] } {
  return {
    clientName,
    provider,
    kept: decisions.filter((d) => d.kept).length,
    dropped: decisions.filter((d) => !d.kept).length,
    files: decisions.map((d) => ({ name: d.name, place: d.place, kept: d.kept, reason: d.reason })),
  };
}
