import {
  ANNUAL_REPORT_TITLE_MARK,
  INSURANCE_COMPANY_LINE_MARK,
  NO_SAVINGS_MARK,
  oneProductAnswer,
  PENSION_FUND_LINE_MARK,
  PREMIUM_CERTIFICATE_MARK,
  SAVINGS_POLICY_MARK,
  TAX_CERTIFICATE_TITLE_MARK,
  type SiteMark,
} from './marks/siteMarks.js';
import type { FetchedClassifier } from './types.js';

/**
 * The classification rules of Meitav (openspec `document-fetch`, "What a
 * downloaded file is, is decided from the file when its place does not say";
 * `meitav-fetch`).
 *
 * A Meitav file is one product. The card a row sits in ("קרן פנסיה", "קרן
 * השתלמות", "קופת גמל") is not given to these rules.
 *
 * A Meitav study fund file prints the line "שם קופת הגמל" with the name of the
 * study fund (real file, 2026-12-30). So only the product words of a title
 * decide a fund, never a line that names it.
 *
 * Each mark is here because a real Meitav file prints it. A mark is added only
 * from a real file of this site. No provident fund file of Meitav was read yet.
 */
export const MEITAV_MARKS: readonly SiteMark[] = [
  // A file of life insurance with no savings. Decides first.
  NO_SAVINGS_MARK,
  PREMIUM_CERTIFICATE_MARK,
  // "אישור מס עבור קרן השתלמות" / "קרן פנסיה חדשה" on the certificate page (real files, 2026-12-30).
  TAX_CERTIFICATE_TITLE_MARK,
  // "דוח שנתי לעמית בקרן השתלמות" / "בקרן הפנסיה החדשה" on the first page (real files, 2026-12-30).
  ANNUAL_REPORT_TITLE_MARK,
  // "שם קרן הפנסיה" on the certificate page of a pension fund file (real files, 2026-12-30).
  PENSION_FUND_LINE_MARK,
  // A savings policy with a capital declaration certificate.
  INSURANCE_COMPANY_LINE_MARK,
  SAVINGS_POLICY_MARK,
];

/** What every file of a Meitav download is. */
export const classifyMeitavFiles: FetchedClassifier = (files) => files.map((file) => oneProductAnswer(file, MEITAV_MARKS));
