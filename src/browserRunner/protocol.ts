/**
 * Version of the worker↔runner HTTP contract. Imported by both sides, so each
 * build bakes in the version of the source it was compiled from: the runner
 * reports it on /healthz and the worker refuses to start a login against a
 * runner that answers with anything else.
 *
 * Bump this on ANY breaking change to the session endpoints' request or
 * response shapes (src/browserRunner/server.ts ↔ documentFetch/fetchClient.ts).
 * History: 1 = flat idNumber/userCode login body (images v1/v2); 2 = nested
 * provider-keyed `credentials` record (2026-07-26, commit a578dad) — the
 * unversioned skew that broke prod fetches on 2026-08-01; 3 = 502 error bodies
 * carry `code` ('no_documents') + `screenshotBase64` failure evidence
 * (2026-08-02) — additive, but versioned so the worker never diagnoses against
 * a runner that can't produce the evidence; 4 = step evidence routes
 * `GET /sessions/:id/evidence` and `/evidence/:seq/:part` (openspec
 * `fetch-step-evidence`, 2026-11-25) — the worker pulls every step's
 * screenshot/HTML/MHTML/record after each step, so it must not run against a
 * runner that lacks the routes; 5 = 502 error bodies may carry `code`
 * 'details_mismatch' (the site refused the login details, openspec
 * `fetch-login-details-mismatch`, 2026-12-01) — the worker acts on it, so an
 * older runner would silently report the refusal as a generic failure; 6 =
 * the start-login body carries the required `route` ('proxy' | 'direct',
 * openspec `admin-fetch-proxy-toggle`, 2026-12-04) — the worker decides the
 * route from the admin's choice, so an older runner would ignore it and pick
 * the route from its own environment; 7 = a downloaded document may carry
 * `accountNumber` (openspec `harel-provident-fund-kind`, 2026-12-20) — the
 * worker decides the product of a Harel account once per account, so an older
 * runner would make it read every file on its own; 8 = a downloaded document
 * may carry the kind `other` and `siteGroup` (the place on the site, as the
 * site prints it), and the download answer may carry `failedSearches`
 * (openspec `pension-all-year-files`, 2026-12-26) — the worker sends the key
 * `other` and decides such a file from its content, so an older runner would
 * quietly download less.
 */
export const RUNNER_PROTOCOL_VERSION = 8;

/**
 * The kind of a downloaded file whose place on the site holds no word the
 * runner knows (a section, a product, a card, a sector). The worker decides
 * what such a file is from the file itself (openspec `document-fetch`).
 */
export const OTHER_KIND = 'other';

/** One search of a download that failed after earlier searches delivered files. */
export interface FailedSearch {
  /** What was searched, as the site prints it (for example "אישור מס / פנסיה"). */
  search: string;
  /** The error text, one line. */
  error: string;
}

/**
 * One list of choices of a reports page, as the runner read it during a
 * download (openspec `document-fetch`, "the lists a site showed stay in the
 * trace"): the name of the list and the label of every option, in the order
 * of the site. The download answer may carry `siteLists`; the field was added
 * without a new protocol version, because a worker that does not know it drops
 * it and a runner that does not send it changes nothing.
 */
export interface SiteList {
  /** The name of the list as the site prints it; a list that reloads per choice names the choice ("מוצר (דוח שנתי מקוצר)"). */
  list: string;
  /** The label of every option, in the order of the site. */
  options: string[];
}

/** The most lists one download answer carries, the most options of one list, and the most characters of one label. */
export const MAX_SITE_LISTS = 40;
export const MAX_SITE_LIST_OPTIONS = 100;
export const MAX_SITE_LIST_LABEL_CHARS = 120;

/**
 * The lists as the answer and the trace hold them: labels trimmed to one line
 * and cut to the limit, empty labels dropped, lists without a name or without
 * an option dropped, every count cut to its limit. Pure; the runner and the
 * worker both call it, so neither trusts the other's sizes.
 */
export function boundedSiteLists(lists: readonly SiteList[]): SiteList[] {
  const label = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, MAX_SITE_LIST_LABEL_CHARS);
  return lists
    .map((l) => ({ list: label(l.list), options: l.options.map(label).filter((o) => o.length > 0).slice(0, MAX_SITE_LIST_OPTIONS) }))
    .filter((l) => l.list.length > 0 && l.options.length > 0)
    .slice(0, MAX_SITE_LISTS);
}

/** One list as one line of text: the name, then every option ("מוצר: כל המוצרים · פנסיה · בריאות"). Pure. */
export function siteListLine(list: SiteList): string {
  return `${list.list}: ${list.options.join(' · ')}`;
}

/** The outbound route of one fetch session (openspec `admin-fetch-proxy-toggle`). */
export type FetchRoute = 'proxy' | 'direct';

/**
 * The route of a provider nobody chose a route for: through the proxy only
 * when the provider has a variable of its own. The shared proxy never moves
 * the default, so setting it changes no route by itself. Pure; one definition
 * for the worker and the runner's scripts.
 */
export function defaultRoute(hasOwnProxy: boolean): FetchRoute {
  return hasOwnProxy ? 'proxy' : 'direct';
}
