import { OTHER_KIND } from './protocol.js';
import { isDetailedReportName, isPartYearReportName, type DropReason } from './reportNames.js';

/**
 * The pure rules of the Altshuler Shaham reports page: which tabs are walked,
 * which reports of a tab are downloaded, what each tab gave in one download,
 * and what that means for the download as a whole (openspec `altshuler-fetch`,
 * "A tab with no report for the tax year is skipped"; openspec
 * `document-fetch`, "The Altshuler Shaham download takes every report of every
 * tab except quarterly and detailed reports"). Apart from the browser code, so
 * they are unit-tested (tests/altshulerTabs.test.ts,
 * tests/altshulerSelect.test.ts).
 *
 * A list item that names no single fund product makes both tabs wait for
 * download, and a client with a pension fund only has nothing in the "גמל"
 * tab: an empty tab must not fail the files the other tab gave.
 */

/** The two product tabs seen on the site, by their labels. Any other tab the page shows is walked too. */
export const PENSION_TAB = 'פנסיה';
export const GEMEL_TAB = 'גמל';

/**
 * The document key a product tab stands for, from its label: "פנסיה" is the
 * pension tab, "גמל" the tab of the study fund, the provident fund and the
 * investment provident fund (the key keeps its old name `study_fund_annual`,
 * sessions store it), and any other label is `other`: a tab nobody has seen.
 * Which products a file holds is read from the file by the worker.
 */
export function altshulerKeyOfTab(label: string): string {
  const name = label.replace(/\s+/g, ' ').trim();
  if (name === PENSION_TAB) return 'pension_annual';
  if (name === GEMEL_TAB) return 'study_fund_annual';
  return OTHER_KIND;
}

/**
 * Whether a label names the other area of the reports page, "דוחות תקופתיים –
 * פסגות". The area is never opened (owner, 2026-12-26).
 */
export function isPsagotAreaName(label: string): boolean {
  return /פסגות/u.test(label);
}

/** One product tab to walk, with its place among the tabs the page shows. */
export interface AltshulerTabToWalk {
  /** Index of the tab among the tabs read from the page — the click target. */
  index: number;
  /** The tab's label on the site. */
  label: string;
  key: string;
}

/**
 * The tabs to walk, in page order: every product tab the page shows whose key
 * is among the session's keys. The worker sends every key on every download
 * (the provider takes all documents), so every tab is walked. A label of the
 * "פסגות" area is never walked. Pure.
 */
export function altshulerTabsToWalk(labels: readonly string[], keys: readonly string[]): AltshulerTabToWalk[] {
  const wanted = new Set(keys);
  const tabs: AltshulerTabToWalk[] = [];
  labels.forEach((raw, index) => {
    const label = raw.replace(/\s+/g, ' ').trim();
    if (!label || isPsagotAreaName(label)) return;
    const key = altshulerKeyOfTab(label);
    if (wanted.has(key)) tabs.push({ index, label, key });
  });
  return tabs;
}

/** A report of a tab chosen for download. */
export interface SelectedAltshulerReport {
  /** Index of the report among the reports the tab lists — the click target. */
  index: number;
  /** The report's name on the site, whitespace collapsed. */
  name: string;
}

/** A report that is not downloaded, with the reason (openspec `document-fetch`). */
export interface DroppedAltshulerReport {
  name: string;
  reason: DropReason;
}

/**
 * The reports of one tab to download, for the year the tab's year list is set
 * to (the names carry no year). Every report is taken, whatever its name says,
 * except a quarterly report ("דוח רבעון 1") and the detailed annual report
 * ("דוח שנתי מפורט"). No report is clicked by an exact name, the choice does
 * not stop at the first report that fits, and two reports with the same name
 * are both taken (one per pension fund). Pure.
 */
export function chooseAltshulerReports(names: readonly string[]): { taken: SelectedAltshulerReport[]; dropped: DroppedAltshulerReport[] } {
  const taken: SelectedAltshulerReport[] = [];
  const dropped: DroppedAltshulerReport[] = [];
  names.forEach((raw, index) => {
    const name = raw.replace(/\s+/g, ' ').trim();
    if (!name) return;
    if (isPartYearReportName(name)) dropped.push({ name, reason: 'part_year' });
    else if (isDetailedReportName(name)) dropped.push({ name, reason: 'detailed' });
    else taken.push({ index, name });
  });
  return { taken, dropped };
}

/** Why a tab gave no file. */
export type TabSkipReason = 'tab_not_shown' | 'year_not_offered' | 'no_report';

/** What one tab gave: a file, or the reason it gave none. */
export interface TabOutcome {
  /** The document key the tab was opened for. */
  key: string;
  /** The tab's label on the site ("פנסיה", "גמל", or the label of a tab nobody has seen). */
  tab: string;
  /** Null when the tab gave a file. */
  skipped: TabSkipReason | null;
}

const REASON_TEXT: Record<TabSkipReason, string> = {
  tab_not_shown: 'the tab is not shown',
  year_not_offered: 'the tab does not offer the tax year',
  no_report: 'the tab lists no report for the tax year, apart from quarterly and detailed reports',
};

/**
 * The message of the "no documents on the site" outcome when no tab gave a
 * file, or null when at least one did (the download then succeeds with the
 * files it has).
 */
export function noDocumentsMessage(outcomes: readonly TabOutcome[], year: string): string | null {
  if (outcomes.some((o) => o.skipped === null)) return null;
  const reasons = outcomes.map((o) => `${o.tab}: ${REASON_TEXT[o.skipped!]}`).join('; ');
  return `the site gave no report for ${year}${reasons ? ` (${reasons})` : ''}`;
}
