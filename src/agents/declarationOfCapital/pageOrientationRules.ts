import { z } from 'zod';
import { check, type GateCheck } from '../shared/gateChecks.js';
import { turnOf, type PageTurn, type TextTopSide } from './uprightPdf.js';
import { turnedPagesInsideFile } from './checks/page_orientation/turnedPagesInsideFile.js';
import { turnedPagesListedOnce } from './checks/page_orientation/turnedPagesListedOnce.js';

/**
 * Pure rules of the page_orientation stage (openspec `upright-scanned-pages`):
 * which files go to the stage, the response schema, and the code gate
 * (validate_page_orientation) that checks the pages the model listed before
 * any page is turned. No imports of llm/db/audit, so the tests and the evals
 * harness run without an API key or a database.
 */

const PDF_CONTENT_TYPE = 'application/pdf';

/** Why a file does not go to the stage. */
export type PageOrientationSkip =
  /** An image, a spreadsheet: the stage reads PDFs only. */
  | 'not_pdf'
  /** The file holds a font, so it has a text layer: the models read the text itself, whatever the direction of the page. */
  | 'has_text_layer'
  /** A part cut out of another file: it was cut from a file that already passed the stage. */
  | 'part_of_file'
  /** The file was turned once; it is not asked about and not turned again. */
  | 'already_turned'
  /** The file was cut into parts on an earlier run; its parts are reused. */
  | 'already_split'
  /** Code cannot read the page count (an encrypted or damaged PDF). */
  | 'cannot_open';

/** What code knows about a file before the stage. */
export interface PageOrientationCandidate {
  contentType: string;
  parentFileId: string | null;
  originalBlobKey: string | null;
  analysisStatus: string;
  /**
   * What code read from the PDF (pdfPages.ts `readPdfFacts`): its page count
   * and whether it holds a font. null when the PDF cannot be opened; leave out
   * before it was read (the row alone can already skip the file).
   */
  pdf?: { pageCount: number; hasFonts: boolean } | null;
}

/**
 * Whether a file goes to the stage: null = yes, else the reason it is skipped
 * with no model call. The stage runs for a PDF with no text layer, whatever
 * its number of pages. "No text layer" is "no font in the file": the text code
 * pulls out of a PDF for the injection regex (fileText.ts) is best effort and
 * cannot tell a scan from a text file.
 */
export function pageOrientationSkip(file: PageOrientationCandidate): PageOrientationSkip | null {
  if ((file.contentType.toLowerCase().split(';')[0] ?? '').trim() !== PDF_CONTENT_TYPE) return 'not_pdf';
  if (file.parentFileId !== null) return 'part_of_file';
  if (file.originalBlobKey !== null) return 'already_turned';
  if (file.analysisStatus === 'split') return 'already_split';
  if (file.pdf === undefined) return null;
  if (file.pdf === null || file.pdf.pageCount < 1) return 'cannot_open';
  if (file.pdf.hasFonts) return 'has_text_layer';
  return null;
}

/** The model's answer: the pages whose text is not upright (1-based), each with the side of the page where the top of the text is. */
export const PageOrientationSchema = z.object({
  turned_pages: z.array(
    z.object({
      page: z.number().int(),
      text_top_side: z.enum(['left', 'right', 'bottom']),
    }),
  ),
});

export type PageOrientation = z.infer<typeof PageOrientationSchema>;

/** One listed page as the model wrote it. */
export interface TurnedPage {
  page: number;
  side: TextTopSide;
}

export interface PageOrientationGateResult {
  /** true = the list was accepted (an accepted empty list means "turn nothing"). */
  result: boolean;
  reason: string | null;
  /** The accepted turns in page order; empty when the answer was rejected. */
  turns: PageTurn[];
  /** The pages as the model listed them, for the audit row. */
  proposed: TurnedPage[];
  /**
   * The checks that ran, for the audit row: `turned_pages_inside_file`, then
   * `turned_pages_listed_once`. A failed check ends the list.
   */
  checks: GateCheck[];
}

/** The listed pages as short text: "1 left, 2 left", or "none". */
export function turnedPagesText(pages: readonly TurnedPage[]): string {
  return pages.length > 0 ? pages.map((p) => `${p.page} ${p.side}`).join(', ') : 'none';
}

/**
 * Step validate_page_orientation. The model (which just read attacker-controlled
 * bytes) lists the pages that are not upright; code accepts the list only when:
 *   1. every listed page is a page of the file;
 *   2. no page is listed more than once.
 * A rejected answer turns nothing — the file goes on as it was received.
 */
export function validatePageOrientation(raw: PageOrientation, pageCount: number): PageOrientationGateResult {
  const proposed: TurnedPage[] = raw.turned_pages.map((p) => ({ page: p.page, side: p.text_top_side }));
  const pages = proposed.map((p) => p.page);
  const observed = turnedPagesText(proposed);
  const checks: GateCheck[] = [];
  const rejected = (reason: string): PageOrientationGateResult => ({ result: false, reason, turns: [], proposed, checks });

  const outsideReason = turnedPagesInsideFile(pages, pageCount);
  checks.push(check('turned_pages_inside_file', outsideReason === null, outsideReason, { observed, expected: String(pageCount) }));
  if (outsideReason) return rejected(outsideReason);

  const twiceReason = turnedPagesListedOnce(pages);
  checks.push(check('turned_pages_listed_once', twiceReason === null, twiceReason, { observed }));
  if (twiceReason) return rejected(twiceReason);

  const turns = proposed.map((p) => ({ page: p.page, degrees: turnOf(p.side) })).sort((a, b) => a.page - b.page);
  return { result: true, reason: null, turns, proposed, checks };
}
