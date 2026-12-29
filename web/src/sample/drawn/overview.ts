// The drawn permissions of one group of screens (openspec `visual-permissions`). See ../drawnPermissions.ts.
// The overview, costs, versions and fallbacks tabs (task 4.2). Each is a tab of
// the admin dashboard with no control of its own, so each is drawn at its own
// address, where its screen is open.
import type { DrawnPermission } from './types.js';

export const OVERVIEW_DRAWN: Record<string, DrawnPermission> = {
  'screen.overview': { hash: '#/' },
  'screen.usage': { hash: '#/usage' },
  'screen.versions': { hash: '#/versions' },
  'screen.fallbacks': { hash: '#/fallbacks' },
};
