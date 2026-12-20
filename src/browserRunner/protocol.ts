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
 * runner would make it read every file on its own.
 */
export const RUNNER_PROTOCOL_VERSION = 7;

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
