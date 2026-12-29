// The drawn permissions of one group of screens (openspec `visual-permissions`). See ../drawnPermissions.ts.
// The site access, Twilio and audit tabs (task 4.4).
import type { DrawnPermission } from './types.js';

export const MONITORING_DRAWN: Record<string, DrawnPermission> = {
  'screen.site_access': { hash: '#/site-access' },
  // The route switch of each built site, in the first group of the screen.
  'site_access.route': { hash: '#/site-access' },
  // `wa.release` is also the release button of a free number on this screen; it is listed once, in ./accountants.ts.
  'screen.twilio': { hash: '#/twilio' },
  'screen.audit': { hash: '#/audit' },
  // The "handled" button of an open alert.
  'alerts.ack': { hash: '#/audit' },
};
