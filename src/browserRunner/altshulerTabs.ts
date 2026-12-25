/**
 * What each tab of the Altshuler Shaham reports page gave in one download, and
 * what that means for the download as a whole (openspec `altshuler-fetch`,
 * "A tab with no report for the tax year is skipped"). Pure rules, apart from
 * the browser code, so they are unit-tested (tests/altshulerTabs.test.ts).
 *
 * A list item that names no single fund product makes both tabs wait for
 * download, and a client with a pension fund only has nothing in the "גמל"
 * tab: an empty tab must not fail the files the other tab gave.
 */

/** Why a tab gave no file. */
export type TabSkipReason = 'tab_not_shown' | 'year_not_offered' | 'no_report';

/** What one tab gave: a file, or the reason it gave none. */
export interface TabOutcome {
  /** The document key the tab was opened for. */
  key: string;
  /** The tab's label on the site ("פנסיה", "גמל"). */
  tab: string;
  /** Null when the tab gave a file. */
  skipped: TabSkipReason | null;
}

const REASON_TEXT: Record<TabSkipReason, string> = {
  tab_not_shown: 'the tab is not shown',
  year_not_offered: 'the tab does not offer the tax year',
  no_report: 'the tab lists no short annual report for the tax year',
};

/**
 * The message of the "no documents on the site" outcome when no tab gave a
 * file, or null when at least one did (the download then succeeds with the
 * files it has).
 */
export function noDocumentsMessage(outcomes: readonly TabOutcome[], year: string): string | null {
  if (outcomes.some((o) => o.skipped === null)) return null;
  const reasons = outcomes.map((o) => `${o.tab}: ${REASON_TEXT[o.skipped!]}`).join('; ');
  return `the site gave no short annual report for ${year}${reasons ? ` (${reasons})` : ''}`;
}
