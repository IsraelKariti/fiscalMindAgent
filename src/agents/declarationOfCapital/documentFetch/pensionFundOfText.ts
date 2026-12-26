import { lineReadings } from './capitalDeclarationText.js';

/**
 * Which of a client's two pension funds a downloaded pension report is
 * (openspec `document-fetch`, "A pension fund file goes to the item of its own
 * fund when the list holds two").
 *
 * A client can hold a comprehensive fund (פנסיה מקיפה) and a supplementary
 * fund (פנסיה משלימה, also printed "כללית") at one company, and each fund has
 * its own short report. The report names its fund on the line "שם קרן
 * הפנסיה:" and in the title of the annual report. Seen on real files: "מגדל
 * מקפת משלימה", `קרן הפנסיה חדשה כללית - "מנורה מבטחים משלימה"`, "הפניקס
 * פנסיה מקיפה".
 *
 * A fund name that holds "משלימה" or "כללית" is the supplementary fund. Any
 * other name on the fund name line is the comprehensive fund. A file with no
 * fund name line is read from the title of its annual report, which answers
 * only for a fund it names by a known word. Every line is tested three ways
 * (capitalDeclarationText.ts · lineReadings).
 *
 * Pure: takes text, so the tests need no PDF (tests/pensionFundOfText.test.ts).
 */

export type PensionFund = 'comprehensive' | 'supplementary';

/** The words that open the line naming the fund, in reading order. */
const FUND_NAME_LINE = 'שם קרן הפנסיה';

/**
 * The words that open the title of the annual report of a fund. The title is
 * read only when the file holds no fund name line, and it answers only for a
 * fund it names by a known word.
 */
const REPORT_TITLE_OPENERS = ['דוח שנתי לעמית בקרן הפנסיה', 'דוח שנתי מקוצר לעמית', 'דוח שנתי לעמית'] as const;

/** The words of a report title that mark the comprehensive fund. */
const COMPREHENSIVE_WORD = /מקיפה|מקפת אישית/u;

/** The words of a fund name that mark the supplementary fund. */
const SUPPLEMENTARY_WORD = /משלימה|כללית/u;

/** The words of an item name that mark the supplementary fund (the same two words). */
export function namesSupplementaryFund(name: string): boolean {
  return SUPPLEMENTARY_WORD.test(name);
}

/**
 * The fund the text of a pension report names, or null when the text gives no
 * answer: an empty text, no line that names a fund, or lines that name both
 * funds.
 */
export function pensionFundOfText(text: string): PensionFund | null {
  const lines = text.split(/\r?\n/);
  // The fund name line decides: any name without a supplementary word is the comprehensive fund.
  const byName = new Set<PensionFund>();
  for (const line of lines) {
    for (const reading of lineReadings(line)) {
      const at = reading.indexOf(FUND_NAME_LINE);
      if (at < 0) continue;
      const name = reading.slice(at + FUND_NAME_LINE.length).trim();
      if (name) byName.add(SUPPLEMENTARY_WORD.test(name) ? 'supplementary' : 'comprehensive');
      break;
    }
  }
  if (byName.size > 0) return byName.size === 1 ? [...byName][0]! : null;

  // No fund name line: the title of the annual report, for a fund it names by a known word.
  const byTitle = new Set<PensionFund>();
  for (const line of lines) {
    for (const reading of lineReadings(line)) {
      const opener = REPORT_TITLE_OPENERS.find((words) => reading.includes(words));
      if (!opener) continue;
      const rest = reading.slice(reading.indexOf(opener) + opener.length);
      if (SUPPLEMENTARY_WORD.test(rest)) byTitle.add('supplementary');
      else if (COMPREHENSIVE_WORD.test(rest)) byTitle.add('comprehensive');
      break;
    }
  }
  return byTitle.size === 1 ? [...byTitle][0]! : null;
}
