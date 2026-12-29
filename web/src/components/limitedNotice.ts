// The "limited access" mark of a limited admin (openspec
// `dismiss-limited-access-notice`): the badge in the top bar of the admin panel
// and the notice at the top of a workspace under "view as". Each has a button
// that hides both for good. The choice is one value in the browser, per person
// (his email, any casing): another person on the same browser still sees them,
// and so does the same person on another browser. Nothing is sent to the
// server, and hiding them changes nothing he may see or do.
//
// No browser or React import at load, so a unit test can load this file
// (tests/limitedNotice.test.ts).

const KEY_PREFIX = 'fm.limitedNoticeHidden.';

type ReadStorage = Pick<Storage, 'getItem'> | null;
type WriteStorage = Pick<Storage, 'setItem'> | null;

const browserStorage = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);

/** The key of one person, or null when the person is not known yet. */
function keyOf(email: string | null | undefined): string | null {
  const address = (email ?? '').trim().toLowerCase();
  return address ? KEY_PREFIX + address : null;
}

/** Whether this person pressed "understood, don't show again" on this browser. */
export function isLimitedNoticeHidden(email: string | null | undefined, storage: ReadStorage = browserStorage()): boolean {
  const key = keyOf(email);
  if (!key) return false;
  try {
    return storage?.getItem(key) === '1';
  } catch {
    // Storage unavailable (private window, blocked site data): the mark is shown.
    return false;
  }
}

/** Remembers that this person hid the mark and the notice on this browser. */
export function hideLimitedNotice(email: string | null | undefined, storage: WriteStorage = browserStorage()): void {
  const key = keyOf(email);
  if (!key) return;
  try {
    storage?.setItem(key, '1');
  } catch {
    // Storage unavailable: the press still hides them until the next reload.
  }
}
