// The drawn permissions of one group of screens (openspec `visual-permissions`). See ../drawnPermissions.ts.
// The permissions and settings tabs (task 4.6).
import type { DrawnPermission } from './types.js';

/** The platform settings tab: the tab itself, and one control per card. */
const PLATFORM_SETTINGS_DRAWN: Record<string, DrawnPermission> = {
  'screen.settings': { hash: '#/settings' },
  'settings.kill_switch': { hash: '#/settings' },
  'settings.budget': { hash: '#/settings' },
  'settings.message_timing': { hash: '#/settings' },
  'settings.tied_rows_repair': { hash: '#/settings' },
  'settings.logo': { hash: '#/settings' },
};

/** The permissions tab: a limited admin, as the sample shows the app, sees the people and no control that changes access. */
const PERMISSIONS_DRAWN: Record<string, DrawnPermission> = {
  'screen.permissions': { hash: '#/permissions' },
};

export const SETTINGS_DRAWN: Record<string, DrawnPermission> = { ...PLATFORM_SETTINGS_DRAWN, ...PERMISSIONS_DRAWN };
