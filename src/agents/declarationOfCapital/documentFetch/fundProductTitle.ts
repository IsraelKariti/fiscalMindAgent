/**
 * The product of a fund report, read from its tax certificate title (openspec
 * `phoenix-provident-fund-kind`).
 *
 * Phoenix and Harel list provident funds (קופת גמל, קופת גמל להשקעה) and study
 * funds (קרן השתלמות) in one group, "גמל והשתלמות", so the group cannot say
 * which product a downloaded file is. The file can: its tax certificate opens
 * with one title line, "אישור מס עבור <product>:". Seen on real files of both
 * sites (2026-12-24): "אישור מס עבור קרן השתלמות:", "אישור מס עבור קופת גמל
 * להשקעה:" (Phoenix) and "אישור מס עבור קופת גמל:" (Harel).
 *
 * Only that title decides. The word "גמל" alone does not: every Phoenix file
 * prints the company name "הפניקס פנסיה וגמל בע"מ" and the words "קופת הגמל",
 * and the heading of a Harel full report names all three products.
 *
 * Pure: takes the text of the file (shared/pdfText.ts · pdfText), so the tests
 * need no PDF (tests/fundProductTitle.test.ts).
 */

/** The kind keys both sites use for the two products of the shared group. */
export type FundTitleKind = 'study_fund_annual' | 'pension_annual';

export interface FundTitleProduct {
  /** The provider's document kind the title stands for. */
  kind: FundTitleKind;
  /** The product words of the title, exactly as the file prints them (for example "קופת גמל להשקעה"). */
  title: string;
}

/** The title line: the words that follow "אישור מס עבור", up to a colon or the end of the line. */
const TITLE = /אישור\s+מס\s+עבור\s+([^:\n]{2,60})/;

const reversed = (line: string): string => [...line].reverse().join('');

/** The kind a title's product words stand for; null for a title that names neither product. */
function kindOfTitle(title: string): FundTitleKind | null {
  if (title.includes('השתלמות')) return 'study_fund_annual';
  if (title.includes('גמל')) return 'pension_annual';
  return null;
}

/**
 * The product the text of a file names in its tax certificate title, or null
 * when the text gives no answer: no such title, a title that names neither
 * product, or two titles that name different products.
 *
 * Every line is tested as read and with its letters in the opposite order:
 * the letter order of a Hebrew line depends on the program that wrote the PDF
 * and on the one that read it.
 */
export function fundProductOfTitle(text: string): FundTitleProduct | null {
  const found: FundTitleProduct[] = [];
  for (const raw of text.split(/\r?\n/)) {
    for (const line of [raw, reversed(raw)]) {
      const match = TITLE.exec(line);
      if (!match) continue;
      const title = match[1]!.replace(/\s+/g, ' ').trim();
      const kind = kindOfTitle(title);
      if (kind) found.push({ kind, title });
      break;
    }
  }
  const first = found[0];
  if (!first) return null;
  if (found.some((f) => f.kind !== first.kind)) return null;
  return first;
}
