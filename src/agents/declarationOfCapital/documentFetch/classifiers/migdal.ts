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
 * The classification rules of Migdal (openspec `document-fetch`, "What a
 * downloaded file is, is decided from the file when its place does not say";
 * `migdal-fetch`).
 *
 * A Migdal file is one product. The product label of a row ("פנסיה", "גמל",
 * "השתלמות", "ביטוח") is not given to these rules.
 *
 * Each mark is here because a real Migdal file prints it. A mark is added only
 * from a real file of this site. Only pension fund files of Migdal were read
 * so far (2026-12-30): no provident fund file, no study fund file and no
 * insurance file.
 */
export const MIGDAL_MARKS: readonly SiteMark[] = [
  // A risk policy. Decides first.
  NO_SAVINGS_MARK,
  PREMIUM_CERTIFICATE_MARK,
  // "אישור מס עבור קרן פנסיה" on the certificate page of "מקפת אישית" and "מקפת משלימה" (real files, 2026-12-30).
  TAX_CERTIFICATE_TITLE_MARK,
  // "דוח שנתי לעמית בקרן הפנסיה החדשה" on the first page (real files, 2026-12-30).
  ANNUAL_REPORT_TITLE_MARK,
  // "שם קרן הפנסיה" on the certificate page (real files, 2026-12-30).
  PENSION_FUND_LINE_MARK,
  // A managers insurance file.
  INSURANCE_COMPANY_LINE_MARK,
  SAVINGS_POLICY_MARK,
];

/** What every file of a Migdal download is. */
export const classifyMigdalFiles: FetchedClassifier = (files) => files.map((file) => oneProductAnswer(file, MIGDAL_MARKS));
