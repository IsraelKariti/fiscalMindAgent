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

/**
 * Whether a report name names a part of a year: a quarter ("דוח רבעון 1",
 * "דוח רבעוני ספטמבר 2026") or a month ("דוח חודשי"). Such a report is never
 * downloaded (openspec `document-fetch`, "A website download drops a document
 * only for a listed reason"). Pure. Any other wording is NOT part-year, so an
 * unknown name is still downloaded.
 */
export function isPartYearReportName(name: string): boolean {
  return /רבעון|רבעונ|חודשי/u.test(name);
}

/**
 * Whether the name of a section, a sector or a product of a site names health
 * or dental insurance ("פוליסות בריאות", "ביטוח בריאות", "שיניים"). A document
 * of such a place is never downloaded: it holds medical details and the
 * accountant does not need it. Pure. The two words cannot match a pension
 * fund, a study fund or a life insurance name.
 */
export function isHealthSectionName(name: string): boolean {
  return /בריאות|שיניים/u.test(name);
}

/** Why a row of a site's list is not downloaded: the four reasons of openspec `document-fetch`. */
export type DropReason = 'other_year' | 'part_year' | 'detailed' | 'health';
