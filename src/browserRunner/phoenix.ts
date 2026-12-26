import type { Download, Page } from 'playwright';
import { debugShot, humanPause, typeHuman } from './launch.js';
import { logger } from '../util/logger.js';
import { OTHER_KIND, type SiteList } from './protocol.js';
import { isDetailedReportName, isHealthSectionName, isPartYearReportName, type DropReason } from './reportNames.js';
import {
  NoDocumentsOnSiteError,
  noteSiteLists,
  OtpRejectedError,
  requireCredential,
  type DocumentFetchProvider,
  type FetchedDocument,
  type PortalCredentials,
} from './providerTypes.js';

/**
 * The personal area's entry point — what the public site's "לאיזור האישי"
 * links open. An unauthenticated visit redirects to the Auth0 universal login
 * (auth.fnx.co.il/u/login?state=…, a one-time state value, so the login URL
 * itself is never hardcoded). Headless Chrome gets a CloudFront 403 here; the
 * runner's headful launch (launch.ts) is what the site accepts.
 */
const ENTRY_URL = 'https://my.fnx.co.il/';
/** The reports list ("דוחות ומסמכים" → tab "דוחות"); works as a direct navigation once logged in. */
const REPORTS_URL = 'https://my.fnx.co.il/mails/reports';

/** Login form fields — the Angular form has no ids/names, placeholders are the handles (verified live 2026-11-24). */
const ID_INPUT = 'input[placeholder="מספר ת.ז*"]';
const CONTACT_INPUT = 'input[placeholder="טלפון נייד או כתובת מייל*"]';
const SEND_CODE_BUTTON_TEXT = 'שלחו לי קוד כניסה';
const OTP_SUBMIT_BUTTON_TEXT = 'כניסה';
/** The code page's path on the Auth0 host. */
const OTP_PAGE_MARKER = 'mfa-sms-challenge';

/** Sector (תחום) words that give the first guess of a row's document kind. */
const PENSION_SECTOR_WORD = 'פנסיה';
const STUDY_FUND_SECTOR_WORD = 'השתלמות';

/** Hard cap on list pages walked, against a pager that never disables. */
const MAX_LIST_PAGES = 40;
/** How long one page flip gets to show the next page number. */
const PAGE_FLIP_SETTLE_MS = 10_000;
/** Per-click download window; the site POSTs document-content then saves the PDF. */
const DOWNLOAD_TIMEOUT_MS = 60_000;

/** One row of the reports list as the page shows it. */
export interface PhoenixRow {
  /** Column תאריך — the publication date, NOT the report year; never used for selection. */
  dateText: string;
  /** Column שם הדוח, e.g. "דוח שנתי מקוצר ואישור מס 2024". */
  name: string;
  /** Column תחום, e.g. "גמל והשתלמות" / "חיים/פנסיה". */
  sector: string;
}

/** A row chosen for download, with the first guess of the document type it satisfies. */
export interface SelectedPhoenixRow extends PhoenixRow {
  /** Index of the row within its page — the download control is located by it. */
  index: number;
  /** `other` (protocol.ts · OTHER_KIND): a sector that does not say what a file is — the worker reads the file. */
  kind: 'pension_annual' | 'study_fund_annual' | typeof OTHER_KIND;
}

/** A row that is not downloaded, with the reason (openspec `document-fetch`). */
export interface DroppedPhoenixRow extends PhoenixRow {
  index: number;
  reason: DropReason;
}

/**
 * The first guess of what a row is, from its sector (תחום) cell: "חיים/פנסיה"
 * is the pension kind (the sector also holds managers insurance and risk
 * policies — the worker reads the product from the file), "גמל והשתלמות" the
 * shared fund group, "קרן השתלמות" a sector of study funds only (the owner saw
 * it in the site's sector list on 2026-12-26: the list shows "כל התחומים",
 * "חיים/פנסיה", "ביטוח כללי", "קרן השתלמות", and "גמל והשתלמות" only after
 * the link "הצגת תחומים נוספים"; the walk never uses that list, it reads the
 * sector cell of every row), and any other sector (seen: "ביטוח כללי") is `other`: it
 * is downloaded too, and the worker reads what the file is. Null only for a
 * health or dental sector, whose rows are never downloaded.
 */
export function phoenixKindOfSector(sector: string): SelectedPhoenixRow['kind'] | null {
  if (isHealthSectionName(sector)) return null;
  if (sector.includes(PENSION_SECTOR_WORD)) return 'pension_annual';
  if (sector.includes(STUDY_FUND_SECTOR_WORD)) return 'study_fund_annual';
  return OTHER_KIND;
}

/**
 * The row choice of one list page (openspec `phoenix-fetch`, `document-fetch`),
 * pure: every row is taken, whatever its sector and its name say, except for a
 * listed reason:
 * - `health`: the sector is health or dental insurance;
 * - `other_year`: the NAME does not contain the tax year as a four-digit
 *   string (the date column is the publication date and is ignored);
 * - `part_year`: the name is a quarterly or monthly report;
 * - `detailed`: the name is a detailed report ("דוח מפורט לשנת <year>", "דוח
 *   שנתי מלא <year>" — never downloaded, openspec `document-fetch`).
 * Rows are kept in page order and never deduplicated — a client with several
 * policies gets several rows with the same name, and each is a distinct
 * document. A row whose kind is not among the session's keys is neither taken
 * nor dropped (the worker always sends every key).
 */
export function choosePhoenixRows(
  rows: PhoenixRow[],
  taxYear: number,
  documentKeys: string[],
): { taken: SelectedPhoenixRow[]; dropped: DroppedPhoenixRow[] } {
  const year = String(taxYear);
  const wanted = new Set(documentKeys);
  const taken: SelectedPhoenixRow[] = [];
  const dropped: DroppedPhoenixRow[] = [];
  rows.forEach((row, index) => {
    const kind = phoenixKindOfSector(row.sector);
    if (kind && !wanted.has(kind)) return;
    const reason: DropReason | null = !kind
      ? 'health'
      : !row.name.includes(year)
        ? 'other_year'
        : isPartYearReportName(row.name)
          ? 'part_year'
          : isDetailedReportName(row.name)
            ? 'detailed'
            : null;
    if (reason) dropped.push({ ...row, index, reason });
    else taken.push({ ...row, index, kind: kind! });
  });
  return { taken, dropped };
}

/** The rows to download: the taken rows of `choosePhoenixRows`. */
export function selectPhoenixRows(rows: PhoenixRow[], taxYear: number, documentKeys: string[]): SelectedPhoenixRow[] {
  return choosePhoenixRows(rows, taxYear, documentKeys).taken;
}

/**
 * The detailed reports of the tax year among the rows — the rows the choice
 * leaves out as `detailed`. Pure.
 */
export function skippedDetailedPhoenixRows(rows: PhoenixRow[], taxYear: number, documentKeys: string[]): DroppedPhoenixRow[] {
  return choosePhoenixRows(rows, taxYear, documentKeys).dropped.filter((row) => row.reason === 'detailed');
}

/** What the browser reads of one number button of the page bar. */
export interface PagerButton {
  number: number;
  /** The button's own border width, in pixels. */
  borderWidth: number;
  /** True when the button, or an element inside it, is bold (a class that names bold, or a bold font weight). */
  bold: boolean;
  /**
   * True when the button is a choice of the filter panel and no page button:
   * a year choice ("2025") is a button whose whole text is a number and that
   * carries the same text class as a page button, and the chosen year is bold.
   */
  inFilter?: boolean;
}

/**
 * The current page and the last page of the page bar, from the facts of its
 * number buttons (openspec `phoenix-fetch`). Pure, unit-tested
 * (tests/phoenixSelect.test.ts). The site marked the current page with a
 * border until late 2026 and marks it with a bold inner element since (seen in
 * the production download of 2026-12-24: `<span class="caption-1-bold">`), so
 * the current page is the single bold button, else the single button with a
 * border, else not known. A bar of one number is on that page. No button at
 * all is a list of one page with no bar: both values are null. A choice of the
 * filter panel is never a page button: on the saved page of 2026-12-24 the
 * year choices 2026, 2025 and 2024 looked like page buttons, which made 2026
 * the last page.
 */
export function pagerOf(allButtons: readonly PagerButton[]): { current: number | null; last: number | null } {
  const buttons = allButtons.filter((b) => !b.inFilter);
  if (buttons.length === 0) return { current: null, last: null };
  const last = Math.max(...buttons.map((b) => b.number));
  if (buttons.length === 1) return { current: buttons[0]!.number, last };
  const bold = buttons.filter((b) => b.bold);
  if (bold.length === 1) return { current: bold[0]!.number, last };
  const bordered = buttons.filter((b) => b.borderWidth > 0);
  return { current: bordered.length === 1 ? bordered[0]!.number : null, last };
}

/**
 * The years among the labels of one group of the filter panel (openspec
 * `phoenix-fetch`): a label that is exactly four digits. "כל השנים" is no
 * year, and neither is a label of the section or the type group, so the year
 * group is the group this answers at least one year for. Pure.
 */
export function phoenixYearsOf(labels: readonly string[]): number[] {
  return labels
    .map((label) => label.trim())
    .filter((label) => /^\d{4}$/.test(label))
    .map(Number);
}

/** One group of the filter panel as the page shows it: its title and the label of every choice, in page order. */
export interface PhoenixFilterGroup {
  title: string;
  labels: string[];
}

/**
 * The lists of the filter panel for the trace (openspec `phoenix-fetch`, "A
 * Phoenix download shows which year it chose and which lists the page
 * offered"): one list per group, named by its title as the site prints it
 * (תחום / סוג / שנה), with the label of every choice. A group with no title is
 * named by its place. Pure.
 */
export function phoenixSiteLists(groups: readonly PhoenixFilterGroup[]): SiteList[] {
  return groups.map((group, index) => ({
    list: group.title.trim() || `סינון ${index + 1}`,
    options: group.labels.map((label) => label.trim()).filter(Boolean),
  }));
}

/**
 * Phoenix (הפניקס) personal area — every document of the tax year of every
 * sector except health, apart from quarterly and detailed reports (openspec
 * `phoenix-fetch`).
 * Flow mapped LIVE 2026-11-24 in the owner's own account (the owner typed the
 * id, phone and code; everything below is what the pages showed):
 *
 * 1. Login: my.fnx.co.il redirects to the Auth0 universal login hosting an
 *    Angular form: identity-type dropdown (default ת.ז — left alone), ת.ז input,
 *    one "phone or email" input, button "שלחו לי קוד כניסה" (SMS/email code) and
 *    an alternative "שלחו לי קוד בשיחת טלפון" (unused). Submitting moves to
 *    /u/mfa-sms-challenge: a modal "קוד זיהוי חד פעמי" with one text input and
 *    a "כניסה" button; resend is "עדיין מחכה לקוד? שלח שוב". Success lands on
 *    https://my.fnx.co.il/ (title "הפניקס | עמוד הבית"). The wrong-code markup
 *    was NOT observed — rejection is inferred from the code input still being
 *    up after the wait (same inference as Harel).
 * 2. Reports: /mails/reports. Rows are [role=row] (the first is the header)
 *    with [role=cell] cells: date | name (an h3) | תחום; then a view button
 *    (aria-label "לחץ לצפיה בקובץ<name>") and the download control, an
 *    app-icon[role=button] with aria-label "לחץ להורדת קובץ<name>". 8 rows per
 *    page; rows carry no document id. The list is fetched once; paging is
 *    client-side.
 * 3. Page bar: one container (inside `app-paginator` on the saved page of
 *    2026-12-24) holding two arrow buttons, the number buttons (class
 *    caption-1) and a "…" span. The bar is RTL, so the arrow with the
 *    chevron-left icon moves to higher numbers; on the saved page it is the
 *    LAST button of the bar, and the first one (chevron-right, grey on page 1)
 *    moves back. The walk therefore flips by a click on the number button of
 *    the next page, and uses the chevron-left arrow only when that number is
 *    not shown. The current page's number button was the only one with a
 *    non-zero border when the flow was mapped; since late 2026 the site marks
 *    it with a bold inner element instead (`<span class="caption-1-bold">`,
 *    production download of 2026-12-24, a list of 11 pages of which only the
 *    first was read). Both marks are read (`pagerOf`). A year choice of the
 *    filter panel looks like a page button (a number, class caption-1, bold
 *    when chosen), so the bar is read inside `app-paginator` and a choice of
 *    the filter panel is never counted. Nothing is ever disabled, not even on
 *    the last page, so the walk stops when the current number equals the
 *    highest number shown; a bar of several pages with no current page found
 *    fails the download with a clear error.
 * 4. Download: clicking the row's download control POSTs
 *    /api/v1/info/document/document-content and then saves a normal browser
 *    download named "<report name>.pdf" — captured via the download event.
 * 5. The side filters are three `app-mail-filter` elements, one per group
 *    (תחום / סוג / שנה), each a title and its choices as button[role=radio];
 *    the chosen one has aria-checked="true" (seen 2026-12-24: all three
 *    groups show their choices; the year group shows "כל השנים" and three
 *    years, and a link "הצגת שנים נוספות" for the older ones). Their options
 *    are recorded once as a step picture (phoenix-06a-options-filters, see
 *    shotPhoenixFilters), with the older years showing and no choice clicked.
 * 6. The YEAR filter is used (owner, 2026-12-26, openspec `phoenix-fetch`):
 *    the tax year is chosen, and no other year, and the pages of that list
 *    are walked. The filter only makes the list shorter: the year of a row
 *    still comes from its name. When the filter cannot be used, or the list
 *    of the tax year gives no row to take, every page of the full list is
 *    walked (it is not known if the filter goes by the year of a report or by
 *    its publishing date). The section and the type filters are never used.
 */
export const phoenixProvider: DocumentFetchProvider = {
  id: 'phoenix',

  async startLogin(page: Page, credentials: PortalCredentials): Promise<void> {
    const idNumber = requireCredential(credentials, 'idNumber', 'phoenix');
    const phoneNumber = normalizePhone(requireCredential(credentials, 'phoneNumber', 'phoenix'));

    await page.goto(ENTRY_URL, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    // The redirect chain (my.fnx.co.il → auth.fnx.co.il) ends on the form.
    await page.waitForSelector(ID_INPUT, { state: 'visible', timeout: 90_000 });
    await debugShot(page, 'phoenix-01-login-page');

    await humanPause(page, 2_000, 6_000); // "reading" the form before typing
    await typeHuman(page, page.locator(ID_INPUT), idNumber);
    await page.keyboard.press('Tab');
    await typeHuman(page, page.locator(CONTACT_INPUT), phoneNumber);
    await page.keyboard.press('Tab');
    await debugShot(page, 'phoenix-02-credentials-filled');

    // Sends the SMS code and moves to the code page.
    await humanPause(page);
    await page.locator('button', { hasText: SEND_CODE_BUTTON_TEXT }).filter({ visible: true }).first().click();
    await page.waitForURL((url) => url.href.includes(OTP_PAGE_MARKER), { timeout: 45_000 });
    await otpInput(page).waitFor({ state: 'visible', timeout: 15_000 });
    await debugShot(page, 'phoenix-03-otp-screen');
  },

  async submitOtp(page: Page, otp: string): Promise<void> {
    await typeHuman(page, otpInput(page), otp);
    await debugShot(page, 'phoenix-04-otp-filled');

    // Short pause only: the code expires within minutes.
    await humanPause(page, 1_000, 3_000);
    await otpDialog(page).getByRole('button', { name: OTP_SUBMIT_BUTTON_TEXT, exact: true }).first().click();

    // Success leaves the Auth0 host for the personal area. A wrong code keeps
    // the code page up; its error markup is unverified, so rejection is
    // inferred from still being on the code page with the input alive.
    const outcome = await Promise.race([
      page
        .waitForURL((url) => url.hostname === 'my.fnx.co.il', { timeout: 45_000 })
        .then(() => 'ok' as const),
      page.waitForTimeout(45_000).then(() => 'timeout' as const),
    ]).catch(() => 'timeout' as const);

    if (outcome === 'timeout') {
      if (page.url().includes(OTP_PAGE_MARKER) && (await otpInput(page).isVisible().catch(() => false))) {
        // Clear the field so the next code can be typed into the same modal.
        await otpInput(page).click().catch(() => undefined);
        await page.keyboard.press('Control+A').catch(() => undefined);
        await page.keyboard.press('Delete').catch(() => undefined);
        throw new OtpRejectedError('Phoenix rejected the one-time code');
      }
      throw new Error('login did not complete: the personal area did not load within 45s');
    }
    await debugShot(page, 'phoenix-05-authenticated');
  },

  async downloadDocuments(page: Page, opts: { taxYear: number; documentKeys: string[] }): Promise<FetchedDocument[]> {
    await humanPause(page); // settle on the home page before navigating
    await page.goto(REPORTS_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    return downloadFromReportsPage(page, opts);
  },
};

/** A pause before an action; `humanPause` on the real site, nothing in the local check of the page code. */
export type PhoenixPause = (page: Page, minMs?: number, maxMs?: number) => Promise<void>;

/**
 * The download, from the moment the reports page is open (openspec
 * `phoenix-fetch`): the picture of the filter panel, the choice of the tax
 * year in the year filter, the walk of that list, and the walk of the full
 * list when the filter cannot be used or the list of the tax year gives no
 * row to take. Its own function so the local check
 * (scripts/phoenixYearFilterCheck.ts) runs it on a page it built itself.
 */
export async function downloadFromReportsPage(
  page: Page,
  opts: { taxYear: number; documentKeys: string[] },
  pause: PhoenixPause = humanPause,
): Promise<FetchedDocument[]> {
  const { taxYear } = opts;
  // The list renders after its own API call; a header-only table means it
  // never came — that is a site/runner failure, not "no documents".
  await page.locator('[role=row]').nth(1).waitFor({ state: 'visible', timeout: 60_000 });
  await debugShot(page, 'phoenix-06-reports-list');
  await shotPhoenixFilters(page);
  // Read after the picture, so the older years the picture opened are in the year list.
  const siteLists = phoenixSiteLists(await readFilterGroups(page));

  const choice = await chooseTaxYear(page, taxYear, pause);
  let docs: FetchedDocument[] = [];
  if (choice.ok) {
    await debugShot(page, `phoenix-06b-year-${taxYear}`);
    docs = await walkList(page, opts, `year-${taxYear}`, pause);
    if (docs.length === 0) {
      // Not proof that the site holds nothing: the filter may go by the publishing date of a report.
      logger.warn('phoenix fetch: the list of the tax year gave no row to take, walking the full list', { taxYear });
    }
  } else {
    logger.warn('phoenix fetch: the year filter is not used, walking the full list', { taxYear, reason: choice.reason });
  }

  if (docs.length === 0) {
    if (choice.clicked) {
      // The list on the page was changed by the click: it must be the full list, on its first page, before it is walked.
      if (!(await chooseAllYears(page, pause))) {
        throw new Error(
          `reports list: the year filter could not be put back on "${ALL_YEARS_HINT}" after ${taxYear} was clicked, so the list on the page is not known`,
        );
      }
      if (!(await toFirstPage(page))) {
        throw new Error('reports list: the full list does not stand on its first page after the year filter was put back, so it cannot be walked');
      }
    }
    docs = await walkList(page, opts, null, pause);
  }

  if (docs.length === 0) {
    const walked = choice.ok
      ? `the list of ${taxYear} in the year filter was walked, and then every page of the full list`
      : `every page of the full list was walked; the year filter was not used: ${choice.reason}`;
    throw new NoDocumentsOnSiteError(
      `the site lists no document whose name carries ${taxYear}, other than quarterly and detailed reports (${walked})`,
    );
  }
  noteSiteLists(docs, siteLists);
  return docs;
}

/**
 * Walks the list as it stands, page after page, and downloads every row the
 * choice takes (`choosePhoenixRows`). `label` names the list in the step
 * pictures and the log: `year-<year>` for the list of a chosen year, null for
 * the full list (whose steps keep the names they always had). A list with no
 * row is an empty walk.
 */
async function walkList(
  page: Page,
  opts: { taxYear: number; documentKeys: string[] },
  label: string | null,
  pause: PhoenixPause,
): Promise<FetchedDocument[]> {
  const { taxYear, documentKeys } = opts;
  const list = label ?? 'all years';
  const docs: FetchedDocument[] = [];
  let previousRows: PhoenixRow[] | null = null;
  for (let walked = 1; walked <= MAX_LIST_PAGES; walked++) {
    const rows = await readRows(page);
    const pager = await readPager(page);
    logger.info('phoenix fetch: list page scanned', {
      taxYear,
      list,
      currentPage: pager.current,
      lastPage: pager.last,
      rows: rows.length,
    });
    // A bar of several pages whose current page cannot be told: stopping
    // here would quietly read page 1 only (production, 2026-12-24).
    if (pager.current === null && pager.last !== null && pager.last > 1) {
      throw new Error(`reports list: the page bar shows ${pager.last} pages but no page is marked as the current one, so the list cannot be walked`);
    }
    if (previousRows && pager.current !== null && sameRows(previousRows, rows)) {
      throw new Error(`reports list pager is stuck on page ${pager.current}: the rows did not change after a page flip`);
    }
    previousRows = rows;

    const choice = choosePhoenixRows(rows, taxYear, documentKeys);
    // Every sector the page shows, and every row left out with its reason
    // (rows of other years are counted, not listed: a list holds many years).
    const notOfOtherYear = choice.dropped.filter((r) => r.reason !== 'other_year');
    logger.info('phoenix fetch: rows of the page', {
      taxYear,
      list,
      page: pager.current,
      sectors: [...new Set(rows.map((r) => r.sector))],
      taken: choice.taken.map((r) => `${r.name} (${r.sector})`),
      otherYears: choice.dropped.length - notOfOtherYear.length,
      dropped: notOfOtherYear.map((r) => `${r.name} (${r.sector}): ${r.reason}`),
    });

    // Download on the page the rows were read from — the row handles go
    // stale after a page flip.
    for (const row of choice.taken) {
      await pause(page, 3_000, 8_000); // human cadence between downloads
      const { buffer, filename } = await captureDownload(page, () => downloadControl(page, row).click({ timeout: 10_000 }));
      docs.push({
        buffer,
        filename: filename || `${slug(row.name) || 'report'}_${taxYear}.pdf`,
        contentType: 'application/pdf',
        title: row.name,
        kind: row.kind,
        // The sector (תחום) as the site prints it, for the trace.
        siteGroup: row.sector || null,
      });
      logger.info('phoenix fetch: document captured', {
        taxYear,
        list,
        page: pager.current,
        name: row.name,
        sector: row.sector,
        kind: row.kind,
        bytes: buffer.length,
      });
    }
    await debugShot(page, `phoenix-07-${label ? `${label}-` : ''}page-${pager.current ?? walked}-done`);

    if (pager.current === null || pager.last === null || pager.current >= pager.last) break;
    await pause(page, 2_000, 6_000);
    await flipToNextPage(page, pager.current);
  }
  return docs;
}

/** Normalizes an Israeli mobile to the site's local 10-digit form: 972506839593 / +972… → 0506839593. */
function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.startsWith('972')) return '0' + digits.slice(3);
  return digits;
}

/**
 * The code dialog (`role=dialog`, labelled by `acul-mfa-dialog-title`). It
 * opens OVER the login form, which stays in the DOM, so every code-step
 * locator is scoped to it: a page-wide `input[type="text"]` resolved to the
 * ID field underneath (prod session 462d4fe0, 2026-11-28) and a page-wide
 * button containing "כניסה" resolved to the form's "שלחו לי קוד כניסה"
 * (session afde3b7a) — the dialog intercepted both clicks.
 */
function otpDialog(page: Page) {
  return page.locator('[role="dialog"][aria-labelledby="acul-mfa-dialog-title"], [role="dialog"][aria-modal="true"]').first();
}

/** The code dialog's input: the one marked for one-time codes (6 digits, `fnx-mfa-otp-input`). */
function otpInput(page: Page) {
  return otpDialog(page).locator('input[autocomplete="one-time-code"], input.fnx-mfa-otp-input').filter({ visible: true }).first();
}

/** One group of the side filters: a title and its choices. */
const FILTER_GROUP = 'app-mail-filter';
/** A choice of a filter group. The picture of the panel only counts them; the year choice clicks one (chooseTaxYear). */
const FILTER_CHOICE = 'button[role="radio"]';
const MORE_YEARS_TEXT = 'הצגת שנים נוספות';

/**
 * Records one step picture of the side filters with every option showing
 * (openspec `fetch-step-evidence`). A group that shows no choice is opened by
 * a click on its title, and the link that shows the older years is clicked
 * when it is there. No choice is clicked, so the list of reports stays as it
 * is; the rows are compared before and after, and a difference is logged.
 * Never throws: a failed click or a failed picture is logged and the download
 * goes on.
 */
export async function shotPhoenixFilters(page: Page): Promise<void> {
  try {
    const before = await readRows(page);
    const groups = page.locator(FILTER_GROUP);
    const count = await groups.count();
    if (count === 0) logger.warn('phoenix fetch: no filter group on the reports page, nothing to picture');
    for (let i = 0; i < count; i++) {
      const group = groups.nth(i);
      if ((await group.locator(FILTER_CHOICE).filter({ visible: true }).count()) > 0) continue;
      try {
        await group.locator('.mail-filter-dialog > div').first().click({ timeout: 3_000 });
        await page.waitForTimeout(400);
      } catch (err) {
        logger.warn('phoenix fetch: a closed filter group did not open for its picture', { group: i + 1, reason: reasonOf(err) });
      }
    }
    const moreYears = page.locator(FILTER_GROUP).getByText(MORE_YEARS_TEXT, { exact: true }).filter({ visible: true }).first();
    if (await moreYears.isVisible().catch(() => false)) {
      try {
        await moreYears.click({ timeout: 3_000 });
        await page.waitForTimeout(600);
      } catch (err) {
        logger.warn('phoenix fetch: the link of the older years did not open for the picture', { reason: reasonOf(err) });
      }
    }
    await debugShot(page, 'phoenix-06a-options-filters');
    if (!sameRows(before, await readRows(page))) {
      logger.warn('phoenix fetch: the list of reports changed while the filters were pictured');
    }
  } catch (err) {
    logger.warn('phoenix fetch: the filters could not be pictured', { reason: reasonOf(err) });
  }
}

function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300);
}

/** The choice of the year group that stands for every year, for the error text. The code finds it as the choice that is no year. */
const ALL_YEARS_HINT = 'כל השנים';
/** How long a clicked choice gets to be marked as chosen. */
const FILTER_CHOICE_SETTLE_MS = 10_000;

/** The groups of the filter panel, in page order: the title of each and the label of every choice (empty labels kept, so a label's place is its choice's place). */
async function readFilterGroups(page: Page): Promise<PhoenixFilterGroup[]> {
  try {
    // Arrow functions only inside evaluate (tsx keepNames breaks named inner functions there).
    return (await page.locator(FILTER_GROUP).evaluateAll((groups) =>
      groups.map((group: any) => ({
        title: String(group.querySelector('.mail-filter-dialog > div')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
        labels: Array.from(group.querySelectorAll('button[role="radio"]') as ArrayLike<any>).map((choice: any) =>
          String(choice.textContent ?? '').replace(/\s+/g, ' ').trim(),
        ),
      })),
    )) as PhoenixFilterGroup[];
  } catch (err) {
    logger.warn('phoenix fetch: the filter panel could not be read', { reason: reasonOf(err) });
    return [];
  }
}

/** The year group of the filter panel: the group whose choices hold a year (`phoenixYearsOf`); null when the panel has none. */
async function findYearGroup(page: Page) {
  const groups = await readFilterGroups(page);
  const index = groups.findIndex((group) => phoenixYearsOf(group.labels).length > 0);
  if (index < 0) return null;
  const labels = groups[index]!.labels;
  return { group: page.locator(FILTER_GROUP).nth(index), labels, years: phoenixYearsOf(labels) };
}

/** Waits until a clicked choice is marked as the chosen one (`aria-checked="true"`); false when it never is. */
async function waitChecked(page: Page, choice: ReturnType<Page['locator']>): Promise<boolean> {
  const deadline = Date.now() + FILTER_CHOICE_SETTLE_MS;
  for (;;) {
    if ((await choice.getAttribute('aria-checked').catch(() => null)) === 'true') return true;
    if (Date.now() > deadline) return false;
    await page.waitForTimeout(250);
  }
}

/** Waits until two reads of the rows in a row give the same rows: the list has settled after a choice. */
async function waitStableRows(page: Page): Promise<void> {
  let previous = await readRows(page);
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(400);
    const rows = await readRows(page);
    if (sameRows(previous, rows)) return;
    previous = rows;
  }
}

/** What the choice of the tax year ended with. `clicked` says the list on the page may have changed. */
type YearChoice = { ok: true; clicked: true } | { ok: false; clicked: boolean; reason: string };

/**
 * Chooses the tax year in the year group of the filter panel (openspec
 * `phoenix-fetch`): the older years are opened with the link "הצגת שנים
 * נוספות" when the year is not shown, the choice of the year is clicked, and
 * the choice counts only when the page marks it as chosen and the list stands
 * on its first page. Never throws: every other end is "not usable" with the
 * reason, and the caller walks the full list.
 */
async function chooseTaxYear(page: Page, taxYear: number, pause: PhoenixPause): Promise<YearChoice> {
  let clicked = false;
  try {
    let found = await findYearGroup(page);
    if (!found) return { ok: false, clicked, reason: 'the filter panel holds no group of years' };
    if (!found.years.includes(taxYear)) {
      const moreYears = found.group.getByText(MORE_YEARS_TEXT, { exact: true }).filter({ visible: true }).first();
      if (await moreYears.isVisible().catch(() => false)) {
        await moreYears.click({ timeout: 3_000 });
        await page.waitForTimeout(600);
        found = (await findYearGroup(page)) ?? found;
      }
    }
    if (!found.years.includes(taxYear)) {
      return { ok: false, clicked, reason: `the year filter does not offer ${taxYear} (it offers: ${found.years.join(', ') || 'no year'})` };
    }
    const choice = found.group.locator(FILTER_CHOICE).filter({ hasText: new RegExp(`^\\s*${taxYear}\\s*$`) }).first();
    if (!(await choice.isVisible().catch(() => false))) {
      // A group that shows its title only: a click on the title shows its choices.
      await found.group.locator('.mail-filter-dialog > div').first().click({ timeout: 3_000 });
      await page.waitForTimeout(400);
    }
    await pause(page, 1_000, 3_000);
    clicked = true;
    await choice.click({ timeout: 10_000 });
    if (!(await waitChecked(page, choice))) {
      return { ok: false, clicked, reason: `${taxYear} was clicked in the year filter and is not marked as chosen` };
    }
    await waitStableRows(page);
    if (!(await toFirstPage(page))) {
      return { ok: false, clicked, reason: `the list of ${taxYear} does not stand on its first page after the choice` };
    }
    logger.info('phoenix fetch: the tax year is chosen in the year filter', { taxYear, offered: found.years });
    return { ok: true, clicked: true };
  } catch (err) {
    return { ok: false, clicked, reason: reasonOf(err) };
  }
}

/**
 * Puts the year group back on the choice that stands for every year (the
 * choice of the group that is no year), and confirms it. False when it cannot
 * be confirmed: the list on the page is then not known. Never throws.
 */
async function chooseAllYears(page: Page, pause: PhoenixPause): Promise<boolean> {
  try {
    const found = await findYearGroup(page);
    if (!found) return false;
    const index = found.labels.findIndex((label) => label !== '' && !/^\d{4}$/.test(label));
    if (index < 0) return false;
    const choice = found.group.locator(FILTER_CHOICE).nth(index);
    if ((await choice.getAttribute('aria-checked')) !== 'true') {
      await pause(page, 1_000, 3_000);
      await choice.click({ timeout: 10_000 });
      if (!(await waitChecked(page, choice))) return false;
    }
    await waitStableRows(page);
    return true;
  } catch (err) {
    logger.warn('phoenix fetch: the year filter could not be put back on every year', { reason: reasonOf(err) });
    return false;
  }
}

/**
 * Makes sure the list stands on its first page: true with no page bar (one
 * page) or with the bar on page 1; else the number button "1" is clicked once
 * and the bar is read again. False when the first page cannot be confirmed.
 */
async function toFirstPage(page: Page): Promise<boolean> {
  const pager = await readPager(page);
  if (pager.last === null || pager.current === 1) return true;
  try {
    await pageBar(page).locator('button').filter({ hasText: /^\s*1\s*$/ }).first().click({ timeout: 5_000 });
  } catch {
    return false;
  }
  const deadline = Date.now() + PAGE_FLIP_SETTLE_MS;
  for (;;) {
    if ((await readPager(page)).current === 1) return true;
    if (Date.now() > deadline) return false;
    await page.waitForTimeout(500);
  }
}

/** The reports list's data rows (the first [role=row] is the header). */
async function readRows(page: Page): Promise<PhoenixRow[]> {
  return (await page.locator('[role=row]').evaluateAll((rows) =>
    rows.slice(1).map((row: any) => {
      const cells = Array.from(row.querySelectorAll('[role=cell]') as ArrayLike<any>).map((c: any) =>
        String(c.textContent ?? '').replace(/\s+/g, ' ').trim(),
      );
      // Column order (verified live): תאריך | שם הדוח | תחום | (controls).
      return { dateText: cells[0] ?? '', name: cells[1] ?? '', sector: cells[2] ?? '' };
    }),
  )) as PhoenixRow[];
}

/** The row's download control, by its position among the data rows of the current page. */
function downloadControl(page: Page, row: SelectedPhoenixRow) {
  return page
    .locator('[role=row]')
    .nth(row.index + 1)
    .locator('[role=button][aria-label^="לחץ להורדת קובץ"]')
    .first();
}

/**
 * The facts of the page's number buttons, as the browser shows them: a button
 * whose whole text is a number and that carries the bar's text class
 * (`caption-1…`) itself or on an element inside it. For each: its number, its
 * border width, whether it or an element inside it is bold, and whether it is
 * a choice of the filter panel (a year choice is such a button too). Empty
 * when the bar is absent (a single page). Which buttons are page buttons, and
 * which page is the current one, is decided by `pagerOf`, in code that a test
 * can run.
 */
async function readPagerButtons(page: Page): Promise<PagerButton[]> {
  // Arrow functions only inside evaluate (tsx keepNames breaks named inner functions there).
  return (await page.locator('body').evaluate((body: any) => {
    const view = body.ownerDocument.defaultView;
    const found: { number: number; borderWidth: number; bold: boolean; inFilter: boolean }[] = [];
    for (const button of Array.from(body.querySelectorAll('button') as ArrayLike<any>)) {
      const text = String(button.textContent ?? '').trim();
      if (!/^\d+$/.test(text)) continue;
      const inner: any[] = [button, ...Array.from(button.querySelectorAll('*') as ArrayLike<any>)];
      if (!inner.some((el: any) => String(el.getAttribute('class') ?? '').includes('caption-1'))) continue;
      const bold = inner.some(
        (el: any) =>
          /bold/i.test(String(el.getAttribute('class') ?? '')) || Number.parseInt(view.getComputedStyle(el).fontWeight, 10) >= 600,
      );
      const inFilter = button.getAttribute('role') === 'radio' || button.closest('app-mail-filter') !== null;
      found.push({ number: Number(text), borderWidth: Number.parseFloat(view.getComputedStyle(button).borderWidth) || 0, bold, inFilter });
    }
    return found;
  })) as PagerButton[];
}

/** The page bar: the current page and the last page shown (see `pagerOf`). */
async function readPager(page: Page): Promise<{ current: number | null; last: number | null }> {
  return pagerOf(await readPagerButtons(page));
}

/**
 * The page bar: the element that holds the number buttons. A number button
 * carries the bar's text class itself or on an element inside it; a year
 * choice of the filter panel does too, and comes first in the page, so a
 * choice (`role="radio"`) is never taken for a page button.
 */
function pageBar(page: Page) {
  return page
    .locator('button.caption-1:not([role="radio"]), button:not([role="radio"]):has([class*="caption-1"])')
    .filter({ hasText: /^\s*\d+\s*$/ })
    .first()
    .locator('xpath=..');
}

/**
 * Moves the list to the page after `from` and waits until the current page
 * number moved past `from`: a click on the number button of the next page,
 * and, when the bar does not show that number, on the arrow that moves to
 * higher numbers (the chevron-left icon — the bar is RTL; else the last
 * button of the bar, where that arrow sits on the saved page of 2026-12-24).
 */
async function flipToNextPage(page: Page, from: number): Promise<void> {
  const bar = pageBar(page);
  const nextNumber = bar.locator('button').filter({ hasText: new RegExp(`^\\s*${from + 1}\\s*$`) }).first();
  if ((await nextNumber.count()) > 0) {
    await nextNumber.click({ timeout: 10_000 });
  } else {
    const arrow = bar.locator('button:has([class*="chevron-left"])').first();
    await ((await arrow.count()) > 0 ? arrow : bar.locator('button').last()).click({ timeout: 10_000 });
  }
  const deadline = Date.now() + PAGE_FLIP_SETTLE_MS;
  for (;;) {
    const pager = await readPager(page);
    if (pager.current !== null && pager.current > from) return;
    if (Date.now() > deadline) throw new Error(`reports list did not move past page ${from} within ${PAGE_FLIP_SETTLE_MS / 1000}s`);
    await page.waitForTimeout(500);
  }
}

function sameRows(a: PhoenixRow[], b: PhoenixRow[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((row, i) => row.name === b[i]?.name && row.dateText === b[i]?.dateText && row.sector === b[i]?.sector);
}

/** Clicks (via `trigger`) and returns the single PDF that click downloads. */
async function captureDownload(page: Page, trigger: () => Promise<void>): Promise<{ buffer: Buffer; filename: string }> {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: DOWNLOAD_TIMEOUT_MS }), trigger()]);
  const path = await (download as Download).path();
  if (!path) throw new Error('download produced no file');
  const { readFile } = await import('node:fs/promises');
  const buffer = await readFile(path);
  if (!buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    throw new Error(`phoenix download is not a PDF (${buffer.length} bytes, starts ${JSON.stringify(buffer.subarray(0, 8).toString('latin1'))})`);
  }
  return { buffer, filename: download.suggestedFilename() };
}

/** A filename-safe slug of a Hebrew report name. */
function slug(text: string): string {
  return text.replace(/[^\w֐-׿]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60);
}
