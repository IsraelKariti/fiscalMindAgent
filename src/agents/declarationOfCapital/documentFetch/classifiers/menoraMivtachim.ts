import {
  ANNUAL_REPORT_TITLE_MARK,
  INSURANCE_COMPANY_LINE_MARK,
  NO_SAVINGS_MARK,
  oneProductAnswer,
  PENSION_FUND_LINE_MARK,
  PREMIUM_CERTIFICATE_MARK,
  SAVINGS_POLICY_MARK,
  type SiteMark,
} from './marks/siteMarks.js';
import type { FetchedClassifier } from './types.js';

/**
 * The classification rules of Menora Mivtachim (openspec `document-fetch`,
 * "What a downloaded file is, is decided from the file when its place does not
 * say"; `menora-fetch`).
 *
 * A Menora file is one product. The sector a row sits in ("פנסיה", "גמל
 * והשתלמות") is not given to these rules: the sector "גמל והשתלמות" holds
 * provident funds and study funds under one name, and a provident fund file of
 * it was once filed as a study fund (production, 2026-12-30).
 *
 * A Menora file prints no tax certificate title ("אישור מס עבור …"): the
 * certificate page of a fund has no title of its own. So the rules of another
 * site would give no answer here.
 *
 * Each mark is here because a real Menora file prints it. A mark is added only
 * from a real file of this site. No study fund file of Menora was read yet.
 */
export const MENORA_MARKS: readonly SiteMark[] = [
  // A risk policy of the section "ביטוח חיים". Decides first.
  NO_SAVINGS_MARK,
  PREMIUM_CERTIFICATE_MARK,
  // "דוח שנתי לעמית בקופת הגמל" on every report page of the provident fund file
  // "מנורה מבטחים תגמולים ופיצויים" (real file, production 2026-12-30), and
  // "דוח שנתי לעמית בקרן הפנסיה" in a pension fund file of 2018.
  ANNUAL_REPORT_TITLE_MARK,
  // "שם קרן הפנסיה" on the certificate page: the only mark of the 2025 pension fund files (real files, 2026-12-30).
  PENSION_FUND_LINE_MARK,
  // A managers insurance file of the section "ביטוח חיים".
  INSURANCE_COMPANY_LINE_MARK,
  SAVINGS_POLICY_MARK,
];

/** What every file of a Menora Mivtachim download is. */
export const classifyMenoraFiles: FetchedClassifier = (files) => files.map((file) => oneProductAnswer(file, MENORA_MARKS));
