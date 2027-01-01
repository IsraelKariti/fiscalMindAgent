import { PDFDocument, degrees } from 'pdf-lib';

/**
 * Turns pages of a PDF upright (openspec `upright-scanned-pages`). A turn is
 * the rotation number of the page, not new page images: the content of the
 * page stays as it was received, with no loss of quality. Pure: no llm/db/audit
 * imports, so the tests run with no API key and no database.
 */

/** The side of the page, as the page is shown, where the top of the text is. */
export type TextTopSide = 'left' | 'right' | 'bottom';

/** How far a page is turned, clockwise, so its text is upright. */
export type TurnDegrees = 90 | 180 | 270;

/** One page to turn (1-based) and how far, clockwise. */
export interface PageTurn {
  page: number;
  degrees: TurnDegrees;
}

const TURN_OF_SIDE: Readonly<Record<TextTopSide, TurnDegrees>> = { left: 90, bottom: 180, right: 270 };

/**
 * The clockwise turn that brings the top of the text to the top of the page:
 * a quarter turn for `left`, a half turn for `bottom`, three quarters (a
 * quarter turn counter-clockwise) for `right`.
 */
export function turnOf(side: TextTopSide): TurnDegrees {
  return TURN_OF_SIDE[side];
}

/**
 * The same PDF with each listed page turned. The turn is added to the rotation
 * the page already has; a page that is not listed keeps its rotation. Throws
 * for a PDF the library cannot open or save, and for a page outside the file.
 */
export async function uprightPdf(bytes: Buffer, turns: readonly PageTurn[]): Promise<Buffer> {
  const pdf = await PDFDocument.load(bytes);
  const pageCount = pdf.getPageCount();
  for (const turn of turns) {
    if (!Number.isInteger(turn.page) || turn.page < 1 || turn.page > pageCount) {
      throw new Error(`page ${turn.page} is outside the file (${pageCount} pages)`);
    }
    const page = pdf.getPage(turn.page - 1);
    page.setRotation(degrees((((page.getRotation().angle + turn.degrees) % 360) + 360) % 360));
  }
  return Buffer.from(await pdf.save());
}
