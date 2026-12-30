import {
  INSURANCE_COMPANY_LINE_MARK,
  NO_SAVINGS_MARK,
  oneProductAnswer,
  PENSION_FUND_LINE_MARK,
  PENSION_REPORT_TITLE_MARK,
  PREMIUM_CERTIFICATE_MARK,
  SAVINGS_POLICY_MARK,
  TAX_CERTIFICATE_TITLE_MARK,
  type SiteMark,
} from './marks/siteMarks.js';
import type { FetchedClassifier } from './types.js';

/**
 * The classification rules of Phoenix (openspec `document-fetch`, "What a
 * downloaded file is, is decided from the file when its place does not say";
 * `phoenix-fetch`).
 *
 * A Phoenix file is one product, and the whole file is read. The sector a row
 * sits in ("חיים/פנסיה", "גמל והשתלמות") is not given to these rules.
 *
 * Each mark is here because a real Phoenix file prints it. A mark is added
 * only from a real file of this site, and a change here changes nothing for a
 * file of another site.
 */
export const PHOENIX_MARKS: readonly SiteMark[] = [
  // A risk policy of the sector "חיים/פנסיה" (real files, 2026-12-25). Decides first.
  NO_SAVINGS_MARK,
  PREMIUM_CERTIFICATE_MARK,
  // "אישור מס עבור קרן השתלמות" / "קופת גמל להשקעה" on the certificate page of a
  // file of the sector "גמל והשתלמות" (real files, 2026-12-24 and 2026-12-30).
  TAX_CERTIFICATE_TITLE_MARK,
  // "שם קרן הפנסיה" on the certificate page of a pension fund file (real files, 2026-12-25 and 2026-12-30).
  PENSION_FUND_LINE_MARK,
  PENSION_REPORT_TITLE_MARK,
  // A managers insurance file of the sector "חיים/פנסיה" (real files, 2026-12-25).
  INSURANCE_COMPANY_LINE_MARK,
  SAVINGS_POLICY_MARK,
];

/** What every file of a Phoenix download is. */
export const classifyPhoenixFiles: FetchedClassifier = (files) => files.map((file) => oneProductAnswer(file, PHOENIX_MARKS));
