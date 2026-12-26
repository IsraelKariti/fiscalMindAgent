import type { Download, Page } from 'playwright';
import { debugShot, humanPause, typeHuman } from './launch.js';
import { logger } from '../util/logger.js';
import { OTHER_KIND } from './protocol.js';
import { isDetailedReportName, isHealthSectionName, isPartYearReportName, type DropReason } from './reportNames.js';
import {
  NoDocumentsOnSiteError,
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
}

/**
 * The current page and the last page of the page bar, from the facts of its
 * number buttons (openspec `phoenix-fetch`). Pure, unit-tested
 * (tests/phoenixSelect.test.ts). The site marked the current page with a
 * border until late 2026 and marks it with a bold inner element since (seen in
 * the production download of 2026-12-24: `<span class="caption-1-bold">`), so
 * the current page is the single bold button, else the single button with a
 * border, else not known. A bar of one number is on that page. No button at
 * all is a list of one page with no bar: both values are null.
 */
export function pagerOf(buttons: readonly PagerButton[]): { current: number | null; last: number | null } {
  if (buttons.length === 0) return { current: null, last: null };
  const last = Math.max(...buttons.map((b) => b.number));
  if (buttons.length === 1) return { current: buttons[0]!.number, last };
  const bold = buttons.filter((b) => b.bold);
  if (bold.length === 1) return { current: bold[0]!.number, last };
  const bordered = buttons.filter((b) => b.borderWidth > 0);
  return { current: bordered.length === 1 ? bordered[0]!.number : null, last };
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
 * 3. Page bar: one container holding, in DOM order, an arrow button (= NEXT —
 *    the bar is RTL, so the left arrow moves to higher numbers), the number
 *    buttons (class caption-1), a "…" span, and the previous arrow. The current
 *    page's number button was the only one with a non-zero border when the
 *    flow was mapped; since late 2026 the site marks it with a bold inner
 *    element instead (`<span class="caption-1-bold">`, production download of
 *    2026-12-24, a list of 11 pages of which only the first was read). Both
 *    marks are read (`pagerOf`). Nothing is ever disabled, not even on the
 *    last page, so the walk stops when the current number equals the highest
 *    number shown; a bar of several pages with no current page found fails
 *    the download with a clear error.
 * 4. Download: clicking the row's download control POSTs
 *    /api/v1/info/document/document-content and then saves a normal browser
 *    download named "<report name>.pdf" — captured via the download event.
 * 5. The side filters exist but are NOT used: the owner wants the walk to
 *    depend on the page bar only, and the year to come from the report name
 *    only. They are three `app-mail-filter` elements, one per group (תחום /
 *    סוג / שנה), each a title and its choices as button[role=radio] (seen
 *    2026-12-24: all three groups show their choices; the year group shows
 *    "כל השנים" and three years, and a link "הצגת שנים נוספות" for the older
 *    ones). Their options are recorded once as a step picture
 *    (phoenix-06a-options-filters, see shotPhoenixFilters): the older years
 *    are shown first, and no choice is ever clicked.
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
    const { taxYear, documentKeys } = opts;

    await humanPause(page); // settle on the home page before navigating
    await page.goto(REPORTS_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    // The list renders after its own API call; a header-only table means it
    // never came — that is a site/runner failure, not "no documents".
    await page.locator('[role=row]').nth(1).waitFor({ state: 'visible', timeout: 60_000 });
    await debugShot(page, 'phoenix-06-reports-list');
    await shotPhoenixFilters(page);

    const docs: FetchedDocument[] = [];
    let previousRows: PhoenixRow[] | null = null;
    for (let walked = 1; walked <= MAX_LIST_PAGES; walked++) {
      const rows = await readRows(page);
      const pager = await readPager(page);
      logger.info('phoenix fetch: list page scanned', {
        taxYear,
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
        page: pager.current,
        sectors: [...new Set(rows.map((r) => r.sector))],
        taken: choice.taken.map((r) => `${r.name} (${r.sector})`),
        otherYears: choice.dropped.length - notOfOtherYear.length,
        dropped: notOfOtherYear.map((r) => `${r.name} (${r.sector}): ${r.reason}`),
      });

      // Download on the page the rows were read from — the row handles go
      // stale after a page flip.
      for (const row of choice.taken) {
        await humanPause(page, 3_000, 8_000); // human cadence between downloads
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
          page: pager.current,
          name: row.name,
          sector: row.sector,
          kind: row.kind,
          bytes: buffer.length,
        });
      }
      await debugShot(page, `phoenix-07-page-${pager.current ?? walked}-done`);

      if (pager.current === null || pager.last === null || pager.current >= pager.last) break;
      await humanPause(page, 2_000, 6_000);
      await flipToNextPage(page, pager.current);
    }

    if (docs.length === 0) {
      throw new NoDocumentsOnSiteError(
        `the site lists no document whose name carries ${taxYear}, other than quarterly and detailed reports (every page walked)`,
      );
    }
    return docs;
  },
};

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
/** A choice of a filter group. Only counted here — a choice is never clicked. */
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
 * The facts of the page bar's number buttons, as the browser shows them: a
 * button whose whole text is a number and that carries the bar's text class
 * (`caption-1…`) itself or on an element inside it. For each: its number, its
 * border width, and whether it or an element inside it is bold. Empty when the
 * bar is absent (a single page). Which page is the current one is decided by
 * `pagerOf`, in code that a test can run.
 */
async function readPagerButtons(page: Page): Promise<PagerButton[]> {
  // Arrow functions only inside evaluate (tsx keepNames breaks named inner functions there).
  return (await page.locator('body').evaluate((body: any) => {
    const view = body.ownerDocument.defaultView;
    const found: { number: number; borderWidth: number; bold: boolean }[] = [];
    for (const button of Array.from(body.querySelectorAll('button') as ArrayLike<any>)) {
      const text = String(button.textContent ?? '').trim();
      if (!/^\d+$/.test(text)) continue;
      const inner: any[] = [button, ...Array.from(button.querySelectorAll('*') as ArrayLike<any>)];
      if (!inner.some((el: any) => String(el.getAttribute('class') ?? '').includes('caption-1'))) continue;
      const bold = inner.some(
        (el: any) =>
          /bold/i.test(String(el.getAttribute('class') ?? '')) || Number.parseInt(view.getComputedStyle(el).fontWeight, 10) >= 600,
      );
      found.push({ number: Number(text), borderWidth: Number.parseFloat(view.getComputedStyle(button).borderWidth) || 0, bold });
    }
    return found;
  })) as PagerButton[];
}

/** The page bar: the current page and the last page shown (see `pagerOf`). */
async function readPager(page: Page): Promise<{ current: number | null; last: number | null }> {
  return pagerOf(await readPagerButtons(page));
}

/**
 * Presses the page bar's NEXT control (the first arrow button in the bar — the
 * bar is RTL) and waits until the current page number moved past `from`.
 */
async function flipToNextPage(page: Page, from: number): Promise<void> {
  // Any number button of the bar: the class sits on the button or, for the current page, on an element inside it.
  const anyNumber = page
    .locator('button.caption-1, button:has([class*="caption-1"])')
    .filter({ hasText: /^\s*\d+\s*$/ })
    .first();
  const bar = anyNumber.locator('xpath=..');
  await bar.locator('button').first().click({ timeout: 10_000 });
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
