/**
 * The access rule of the read-only admin (openspec `admin-viewer-permissions`).
 * Pure: requireAdmin (requireAdmin.ts) applies it to the admin routes, and
 * adminViewerGate (auth.ts) applies it to every request a read-only admin
 * makes while he views as an accountant. It never applies to his own
 * workspace. Route paths are as seen by the /api router (no "/api" prefix).
 *
 * The rule goes by what a request does, not by a list of known routes:
 *
 * - every GET is served, except the GETs listed below;
 * - the two requests that start and stop a "view as" session are served;
 * - every other request is refused, so a route added later that is not a
 *   plain read is refused without anyone listing it.
 *
 * The refused GETs hand out a credential, or make the server renew and store a
 * token of an outside service. A NEW GET THAT RETURNS A CREDENTIAL MUST BE
 * ADDED HERE IN THE SAME COMMIT (a GET that returns one next to other data
 * leaves the value out instead: see `req.adminViewOnly`).
 */
const VIEW_AS_ROUTES = new Set(['/admin/impersonate', '/admin/impersonate/stop']);

const REFUSED_GETS: RegExp[] = [
  // A live Google access token and the picker API key.
  /^\/google-connection\/picker$/,
  // Signed links that connect the caller's own outside account to the viewed accountant.
  /^\/google-connection\/url$/,
  /^\/monday-connection\/url$/,
  // May renew and store the accountant's Google token.
  /^\/agents\/[^/]+\/client-sources\/google\/spreadsheets\/[^/]+\/meta$/,
];

export function adminViewerMayRequest(method: string, path: string): boolean {
  const verb = method.toUpperCase();
  if (verb === 'GET' || verb === 'HEAD') return !REFUSED_GETS.some((pattern) => pattern.test(path));
  if (verb === 'POST') return VIEW_AS_ROUTES.has(path);
  return false;
}

/** What a read-only admin sees in place of the last characters of an API key. */
export const MASKED_KEY_HINT = '••••';

/** The hint of a key as the caller may see it: the real one for a full admin, a mask for a read-only admin. */
export function keyHintFor(viewOnly: boolean | undefined, hint: string | null): string | null {
  return hint === null || !viewOnly ? hint : MASKED_KEY_HINT;
}
