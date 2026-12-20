/**
 * The words a fund site uses for the detailed (full) annual report: "מפורט"
 * (Meitav "דוח שנתי מפורט דצמבר <year>", Phoenix "דוח מפורט לשנת <year>") and
 * "מלא" (Phoenix "דוח שנתי מלא <year>"). Matched as whole words: the letter
 * before and the letter after must not be a Hebrew letter, so "מלאי" and
 * "מלאה" do not match.
 */
const DETAILED_REPORT_WORD = /(^|[^\u0590-\u05FF])(מפורט|מלא)(?![\u0590-\u05FF])/u;

/**
 * Whether a report name is the name of a detailed (full) annual report — the
 * one report a website download never takes (openspec `document-fetch`: the
 * short report holds the balance and the tax certificate section; the detailed
 * one is of no use). Pure. A name worded in any other way is NOT detailed, so
 * an unknown name is still downloaded.
 */
export function isDetailedReportName(name: string): boolean {
  return DETAILED_REPORT_WORD.test(name);
}
