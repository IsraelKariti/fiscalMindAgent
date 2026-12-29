// The messages between the page of a person and the frame that shows the sample
// of the app (openspec `visual-permissions`, design decision 6), and the place
// of an address of the sample. No browser or React import, so a unit test can
// load it (tests/sampleMessages.test.ts).
import { parseHash, screenPermission } from '../components/admin/routePaths.js';

/** The address of the frame: the same web app, started in sample mode. */
export const SAMPLE_PATH = '/permission-sample';

/** The two sides of the sample: the admin dashboard, and the account of a fictional accountant under "view as". */
export type SampleSide = 'admin' | 'account';

/** The fictional accountant whose account the sample opens. */
export const SAMPLE_ACCOUNT_EMAIL = 'dana.levi@example.com';

/** The first address of each side. */
export const SIDE_HASH: Record<SampleSide, string> = {
  admin: '#/',
  account: `#/as/${encodeURIComponent(SAMPLE_ACCOUNT_EMAIL)}`,
};

/** The side an address of the sample belongs to. */
export function sideOfHash(hash: string): SampleSide {
  return /^#\/as(\/|$)/.test(hash) ? 'account' : 'admin';
}

/** The permission of the "view as" entry: the place of the account while no narrower place is open. */
export const ACCOUNT_PLACE = 'view_as.start';

/**
 * The place that is open, as the bar above the sample names it. In the admin
 * dashboard it is the permission of the tab of the address. In the account it
 * is the permission of the open client tab or settings tab, or the "view as"
 * permission while none is open.
 */
export function placeOf(hash: string, openTabPermission: string | null): string {
  if (sideOfHash(hash) === 'account') return openTabPermission ?? ACCOUNT_PLACE;
  return screenPermission(parseHash(hash));
}

/** Page to frame. */
export type PageMessage =
  /** `catalog` is the list of permissions as the server gave it to the page: the permissions screen inside the sample shows it. */
  | { type: 'fm-sample-state'; held: string[]; fullAdmin: boolean; editable: boolean; names: Record<string, string>; catalog: object | null; picked: string | null }
  | { type: 'fm-sample-go'; hash: string }
  /** The part of the frame that is in view, so a dialog of the sample opens where the person looks. */
  | { type: 'fm-sample-view'; top: number; height: number };

/** Frame to page. */
export type FrameMessage =
  | { type: 'fm-sample-ready' }
  /** A part was pressed (its permission), or a tab (null): what the bar of the page speaks of. Never a change of access. */
  | { type: 'fm-sample-pick'; key: string | null }
  | { type: 'fm-sample-place'; key: string; side: SampleSide }
  | { type: 'fm-sample-hover'; key: string | null }
  | { type: 'fm-sample-height'; height: number };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string');

/** A message is read only when it comes from the same site and from the one window it is expected from. */
export function trustedSender(event: { origin: string; source: unknown }, ownOrigin: string, expectedSource: unknown): boolean {
  return event.origin === ownOrigin && expectedSource != null && event.source === expectedSource;
}

/** The message of the page, or null for anything else (a browser extension, a wrong shape). */
export function readPageMessage(data: unknown): PageMessage | null {
  if (!isRecord(data)) return null;
  switch (data.type) {
    case 'fm-sample-state': {
      const { held, fullAdmin, editable, names } = data;
      if (!isStrings(held) || typeof fullAdmin !== 'boolean' || typeof editable !== 'boolean' || !isRecord(names)) return null;
      if (!Object.values(names).every((name) => typeof name === 'string')) return null;
      return { type: 'fm-sample-state', held, fullAdmin, editable, names: names as Record<string, string>, catalog: isRecord(data.catalog) ? data.catalog : null, picked: typeof data.picked === 'string' && data.picked !== '' ? data.picked : null };
    }
    case 'fm-sample-go':
      // Only an address inside the sample: a hash, never another page.
      return typeof data.hash === 'string' && data.hash.startsWith('#/') ? { type: 'fm-sample-go', hash: data.hash } : null;
    case 'fm-sample-view':
      return typeof data.top === 'number' && typeof data.height === 'number' && Number.isFinite(data.top) && Number.isFinite(data.height)
        ? { type: 'fm-sample-view', top: data.top, height: data.height }
        : null;
    default:
      return null;
  }
}

/** The message of the frame, or null for anything else. */
export function readFrameMessage(data: unknown): FrameMessage | null {
  if (!isRecord(data)) return null;
  switch (data.type) {
    case 'fm-sample-ready':
      return { type: 'fm-sample-ready' };
    case 'fm-sample-pick':
      return data.key === null || (typeof data.key === 'string' && data.key !== '') ? { type: 'fm-sample-pick', key: data.key } : null;
    case 'fm-sample-place':
      return typeof data.key === 'string' && data.key !== '' && (data.side === 'admin' || data.side === 'account') ? { type: 'fm-sample-place', key: data.key, side: data.side } : null;
    case 'fm-sample-hover':
      return data.key === null || typeof data.key === 'string' ? { type: 'fm-sample-hover', key: data.key } : null;
    case 'fm-sample-height':
      return typeof data.height === 'number' && Number.isFinite(data.height) && data.height > 0 ? { type: 'fm-sample-height', height: data.height } : null;
    default:
      return null;
  }
}
