import type { Download, Locator, Page } from 'playwright';
import { debugShot, humanPause, typeHuman } from './launch.js';
import { logger } from '../util/logger.js';
import { classifyAltshulerLoginDialog, dialogTextForError } from './altshulerLoginDialog.js';
import { noDocumentsMessage, type TabOutcome, type TabSkipReason } from './altshulerTabs.js';
import {
  LoginDetailsMismatchError,
  NoDocumentsOnSiteError,
  OtpRejectedError,
  requireCredential,
  type DocumentFetchProvider,
  type FetchedDocument,
  type PortalCredentials,
} from './providerTypes.js';

const LOGIN_URL = 'https://online.as-invest.co.il/login';
const REPORTS_URL = 'https://online.as-invest.co.il/periodic-reports-and-tax-certificates';

/** The report clicked under each product tab; pension and study fund share the same on-screen label. */
const TARGET_REPORT_LABEL = 'דוח שנתי מקוצר ואישורי מס';

/**
 * Which tab on the reports page each document-type key stands for. The two
 * keys name the two tabs, not two products (openspec `altshuler-fetch`): the
 * "פנסיה" tab holds the pension fund, and the "גמל" tab holds the study fund,
 * the provident fund and the investment provident fund in ONE file. The key
 * `study_fund_annual` keeps its name because sessions store it; which products
 * a file holds is read from the file by the worker at delivery.
 */
const TAB_FOR_KEY: Record<string, string> = {
  pension_annual: 'פנסיה',
  study_fund_annual: 'גמל',
};

/** How long a tab, and the report row inside it, get to show before the tab counts as empty. */
const TAB_WAIT_MS = 10_000;

/** Per-click download window; the site builds the blob locally so it's usually fast. */
const DOWNLOAD_TIMEOUT_MS = 30_000;

/**
 * Altshuler Shaham personal area (online.as-invest.co.il). Logs in with national
 * ID + phone, verifies the SMS one-time code, and downloads a year's pension
 * "short annual report + tax certificates" (דוח שנתי מקוצר ואישורי מס).
 *
 * Flow verified live 2026-07-26. The site is an Angular SPA with an invisible
 * reCAPTCHA that human-style typing + the webdriver mask (launch.ts) passes.
 * Selectors track its Hebrew UI and are the brittle part; several inputs have no
 * id/name and are reached by placeholder text.
 *
 * Reports page: per tab (פנסיה / גמל) the year list is opened, recorded as a
 * step picture of its options (as-06a-options-year-<key>, see selectYear), the
 * tax year is picked when it is not already chosen, and the short annual
 * report of that year is downloaded.
 */
export const altshulerShahamProvider: DocumentFetchProvider = {
  id: 'altshuler_shaham',

  async startLogin(page: Page, credentials: PortalCredentials): Promise<void> {
    const idNumber = requireCredential(credentials, 'idNumber', 'altshuler_shaham');
    const phoneNumber = normalizePhone(requireCredential(credentials, 'phoneNumber', 'altshuler_shaham'));

    await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.waitForSelector('input[placeholder=".מספר ת.ז"]', { state: 'visible', timeout: 30_000 });
    await debugShot(page, 'as-01-page-loaded');

    await humanPause(page, 2_000, 6_000); // "reading" the form before typing
    // ID-type radio (ת"ז) is the default; select it defensively before typing.
    const idRadio = page.locator('#externalIdType');
    if (!(await idRadio.isChecked().catch(() => false))) await idRadio.check().catch(() => undefined);
    await typeHuman(page, page.locator('input[placeholder=".מספר ת.ז"]'), idNumber);
    await page.keyboard.press('Tab');

    // OTP delivery by SMS (the default); the phone is a single 10-digit field.
    const smsRadio = page.locator('input#1[name="type"]');
    if (!(await smsRadio.isChecked().catch(() => false))) await smsRadio.check().catch(() => undefined);
    await typeHuman(page, page.locator('input[placeholder="מספר הטלפון שלי"]'), phoneNumber);
    await page.keyboard.press('Tab');
    await debugShot(page, 'as-02-credentials-filled');

    // Submitting sends the SMS one-time code and moves to the OTP screen.
    await humanPause(page);
    await page.locator('button[type="submit"]').click();
    await waitForOtpScreenOrRefusal(page);
    await page.waitForSelector('#otpInput', { state: 'visible', timeout: 15_000 });
    await debugShot(page, 'as-03-otp-screen');
  },

  async submitOtp(page: Page, otp: string): Promise<void> {
    await typeHuman(page, page.locator('#otpInput'), otp);
    await page.keyboard.press('Tab');
    await debugShot(page, 'as-04-otp-filled');

    // Short pause only: the SMS code expires within minutes.
    await humanPause(page, 1_000, 3_000);
    await page.locator('button[type="submit"]').click();

    // Success navigates to the lobby; a wrong code stays on /verify-otp and pops
    // an Angular Material error dialog. Race the two so the caller can re-ask on
    // rejection vs. hard-fail on anything else.
    const outcome = await Promise.race([
      page
        .waitForURL((url) => url.href.includes('/lobby'), { timeout: 30_000 })
        .then(() => 'ok' as const),
      page
        .waitForSelector('.error-modal-container', { state: 'visible', timeout: 30_000 })
        .then(() => 'rejected' as const),
    ]).catch(() => 'timeout' as const);

    if (outcome === 'rejected') {
      // Leave the page reusable for the next code: dismiss the dialog and clear
      // the field. The same/next SMS code then logs in (verified live).
      await page.locator('.error-modal-container button.close-icon').click().catch(() => undefined);
      await page.locator('#otpInput').click().catch(() => undefined);
      await page.keyboard.press('Control+A').catch(() => undefined);
      await page.keyboard.press('Delete').catch(() => undefined);
      throw new OtpRejectedError('Altshuler Shaham rejected the one-time code');
    }
    if (outcome === 'timeout') {
      throw new Error('login did not complete: neither the personal area nor an error dialog appeared within 30s');
    }
    await debugShot(page, 'as-05-authenticated');
  },

  async downloadDocuments(page: Page, opts: { taxYear: number; documentKeys: string[] }): Promise<FetchedDocument[]> {
    const year = String(opts.taxYear);
    // Fetch the agreed types; default to pension when none was specified (older
    // single-document sessions).
    const keys = opts.documentKeys.length > 0 ? opts.documentKeys : ['pension_annual'];

    // The lobby shows a marketing dialog that intercepts clicks; dismiss it.
    await dismissMarketingPopup(page);

    // Open the reports page (skip the nav click if we're already there).
    if (!page.url().includes('periodic-reports-and-tax-certificates')) {
      await page.goto(REPORTS_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    }
    await page.waitForSelector('text=דוחות תקופתיים ואישורי מס', { timeout: 30_000 });
    await page.waitForTimeout(1_500); // the marketing dialog renders a beat after navigation
    await dismissMarketingPopup(page);
    await debugShot(page, 'as-06-reports-page');

    const docs: FetchedDocument[] = [];
    const outcomes: TabOutcome[] = [];
    for (const key of keys) {
      const tab = TAB_FOR_KEY[key];
      if (!tab) throw new Error(`altshuler: unknown document key "${key}"`);

      // A tab that gives no report for the year is skipped, not a failure
      // (openspec `altshuler-fetch`): the other tab's file is still delivered.
      const captured = await downloadTabReport(page, tab, year, key);
      if ('skipped' in captured) {
        outcomes.push({ key, tab, skipped: captured.skipped });
        logger.info('altshuler fetch: tab gave no report', { year, key, tab, reason: captured.skipped });
        await debugShot(page, `as-08-${key}-skipped`);
        continue;
      }
      outcomes.push({ key, tab, skipped: null });
      docs.push({ buffer: captured.buffer, filename: captured.filename, contentType: 'application/pdf', kind: key });
      logger.info('altshuler fetch: document captured', { year, key, filename: captured.filename, bytes: captured.buffer.length });
      await debugShot(page, `as-08-${key}-downloaded`);
    }

    // No tab gave a file: the known "no documents on the site" outcome, not a failed download.
    const nothing = noDocumentsMessage(outcomes, year);
    if (nothing) throw new NoDocumentsOnSiteError(nothing);
    return docs;
  },
};

/**
 * Opens one tab, picks the tax year and downloads the tab's short annual
 * report. Answers why the tab gave no file when it is not shown, does not
 * offer the year, or lists no such report.
 */
async function downloadTabReport(
  page: Page,
  tab: string,
  year: string,
  key: string,
): Promise<{ buffer: Buffer; filename: string } | { skipped: TabSkipReason }> {
  // The marketing dialog can re-open; clear it right before the tab click,
  // which it would otherwise intercept.
  await dismissMarketingPopup(page);
  // Product sub-tab (פנסיה / גמל). The label text appears more than once in
  // the DOM (some copies hidden), so pick the visible one.
  await humanPause(page);
  const tabLabel = page.getByText(tab, { exact: true }).filter({ visible: true }).first();
  if (!(await shows(tabLabel))) return { skipped: 'tab_not_shown' };
  await tabLabel.click();
  await page.waitForTimeout(1_500);

  // Year selector is an Angular Material select: open it, then pick the year.
  if (!(await selectYear(page, year, key))) return { skipped: 'year_not_offered' };
  await debugShot(page, `as-07-${key}-year-selected`);

  // The target report; clicking it triggers a browser download of the PDF.
  // Both tabs share this label, so the tab we're on determines which file this is.
  const report = page.getByText(TARGET_REPORT_LABEL, { exact: false }).filter({ visible: true }).first();
  if (!(await shows(report))) return { skipped: 'no_report' };
  await humanPause(page, 5_000, 15_000); // human cadence between document downloads
  return captureDownload(page, () => report.click());
}

/** True when the element shows within the tab wait. */
async function shows(locator: Locator): Promise<boolean> {
  return locator
    .waitFor({ state: 'visible', timeout: TAB_WAIT_MS })
    .then(() => true)
    .catch(() => false);
}

/** Normalizes an Israeli mobile to the site's local 10-digit form: 972506839593 / +972… → 0506839593. */
function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.startsWith('972')) return '0' + digits.slice(3);
  return digits;
}

/**
 * Closes the marketing dialog if it's up. It can render late and re-open, so
 * keep closing (button, else Escape) until it's gone or we give up. Best-effort;
 * never throws.
 */
async function dismissMarketingPopup(page: Page): Promise<void> {
  for (let i = 0; i < 12; i++) {
    const dialog = page.locator('app-pop-up [role="dialog"], [role="dialog"]');
    if (!(await dialog.first().isVisible().catch(() => false))) return;
    const closeBtn = dialog.locator('button.close, button.close-icon, button[aria-label*="סגור"], [class*="close"]');
    if (await closeBtn.first().isVisible().catch(() => false)) {
      await closeBtn.first().click().catch(() => undefined);
    } else {
      await page.keyboard.press('Escape').catch(() => undefined);
    }
    await page.waitForTimeout(400);
  }
}

/**
 * Sets the Angular Material year select to `year` (idempotent — nothing is
 * picked if it is already selected). False when the select does not offer the
 * year: the open list is then closed, so the next tab can be clicked.
 *
 * The open list is recorded as a step picture of its options, once per tab
 * (`as-06a-options-year-<key>`, openspec `fetch-step-evidence`). So the list is
 * opened also when the tax year is already chosen: it is then closed again
 * with no choice made, and a list that does not open only skips the picture.
 */
async function selectYear(page: Page, year: string, key: string): Promise<boolean> {
  const current = (await page.locator('mat-select .mat-select-value-text').first().textContent().catch(() => ''))?.trim();
  if (current === year) {
    try {
      await page.locator('mat-select').first().click({ timeout: 5_000 });
      await page.waitForTimeout(600);
      await debugShot(page, `as-06a-options-year-${key}`);
    } catch (err) {
      logger.warn('altshuler fetch: the year list did not open for its picture', { key, reason: err instanceof Error ? err.message.slice(0, 300) : String(err) });
    }
    await closeYearList(page, key);
    return true;
  }
  await page.locator('mat-select').first().click();
  await page.waitForTimeout(600);
  await debugShot(page, `as-06a-options-year-${key}`);
  const picked = await page
    .locator('mat-option, [role="option"]')
    .filter({ hasText: new RegExp(`^\\s*${year}\\s*$`) })
    .first()
    .click({ timeout: 5_000 })
    .then(() => true)
    .catch(() => false);
  if (!picked) {
    await page.keyboard.press('Escape').catch(() => undefined);
    return false;
  }
  await page.waitForTimeout(2_000); // let the document list re-render for the year
  return true;
}

/**
 * Closes the year list that was opened only for its picture: Escape, as a
 * person would, with no choice made. A list that still shows is logged (the
 * next click would then wait on it).
 */
async function closeYearList(page: Page, key: string): Promise<void> {
  const option = page.locator('mat-option, [role="option"]').filter({ visible: true }).first();
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!(await option.isVisible().catch(() => false))) return;
    await page.keyboard.press('Escape').catch(() => undefined);
    await page.waitForTimeout(400);
  }
  if (await option.isVisible().catch(() => false)) {
    logger.warn('altshuler fetch: the year list stayed open after its picture', { key });
  }
}

/** Clicks (via `trigger`) and returns the single PDF that click downloads. */
async function captureDownload(
  page: Page,
  trigger: () => Promise<void>,
): Promise<{ buffer: Buffer; filename: string }> {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: DOWNLOAD_TIMEOUT_MS }),
    trigger(),
  ]);
  const path = await (download as Download).path();
  if (!path) throw new Error('download produced no file');
  const { readFile } = await import('node:fs/promises');
  const buffer = await readFile(path);
  const filename = download.suggestedFilename() || `altshuler_pension_annual.pdf`;
  return { buffer, filename };
}

/** How long the site gets to answer the submitted login details. */
const LOGIN_ANSWER_TIMEOUT_MS = 30_000;

/**
 * After the login details are submitted the site either moves to the code
 * screen or pops an error dialog on the login page. Whichever comes first
 * decides: the "details do not match" dialog is its own outcome
 * (LoginDetailsMismatchError — no code was sent, and the same details fail the
 * same way), any other dialog fails the login with the dialog's text.
 */
async function waitForOtpScreenOrRefusal(page: Page): Promise<void> {
  const dialog = page.locator('.error-modal-container');
  const otpScreen = page.waitForURL((url) => url.href.includes('verify-otp'), { timeout: LOGIN_ANSWER_TIMEOUT_MS }).then(() => 'otp' as const);
  const refusal = dialog
    .first()
    .waitFor({ state: 'visible', timeout: LOGIN_ANSWER_TIMEOUT_MS })
    .then(() => 'dialog' as const);
  // The loser of the race times out later; its rejection must not go unhandled.
  otpScreen.catch(() => undefined);
  refusal.catch(() => undefined);
  // Neither appeared: the race rejects with the timeout, a generic login failure.
  const outcome = await Promise.race([otpScreen, refusal]);
  if (outcome === 'otp') return;
  const text = (await dialog.first().textContent().catch(() => null)) ?? '';
  if (classifyAltshulerLoginDialog(text) === 'details_mismatch') {
    throw new LoginDetailsMismatchError(`Altshuler Shaham does not know this ID number with this phone number: ${dialogTextForError(text)}`);
  }
  throw new Error(`Altshuler Shaham answered the login with a dialog: ${dialogTextForError(text)}`);
}
