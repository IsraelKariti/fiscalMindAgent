// How the screen of a dashboard answers the data requests of the dashboard it
// shows (openspec `admin-dashboards`, "A dashboard reads live numbers through
// its screen"; design decision 11). No browser or React import, so a unit test
// can load it (tests/dashboardBridge.test.ts).
//
// The page of a dashboard has no network: it can only post a message to the
// screen around it. The screen runs with the sign-in of the person who is
// looking, so it reads for the dashboard, and it reads ONE thing: a data page
// for analysis (`/admin/analysis-data/<page>`), which is read only and holds no
// personal data. The server decides by the permissions of the viewer.
//
// The numbers are read when the dashboard is loaded and never again while it
// stays open: within one bridge (one opening of a dashboard) each question is
// read from the server once, and the same question again gets the kept reply.
//
// One more request exists, and it gives the dashboard no data: open the
// conversation of one client ("A dashboard asks its screen to open the
// conversation of a client"). It carries a client id and nothing else. The
// screen builds the address itself (the client link, clientLink.ts) and opens
// it in a new tab, only right after a press of the person inside the dashboard.
// The rules of that request are at the end of this file.

import { isClientId } from '../clientLink.js';

/** The message a dashboard sends. The skill writes the same names into the dashboard file (tests/dashboardsSkill.test.ts). */
export const DATA_REQUEST = 'fm-dashboard-data';
/** The message the screen answers with. */
export const DATA_REPLY = 'fm-dashboard-data-reply';
/** Stored dashboard files speak this version: a later change adds a version and keeps this one. */
export const BRIDGE_VERSION = 1;

/**
 * The data pages for analysis, by name. The same list as the server's
 * (`DATA_PAGES` of src/api/analysisData/index.ts): tests/dashboardBridge.test.ts
 * fails when the two differ, so a new data page is added here too.
 */
export const DATA_PAGE_NAMES = ['llm-calls', 'agents', 'clients', 'messages', 'documents', 'document-events', 'files', 'website-downloads'] as const;

/** The filters a data page accepts. A dashboard can send no other parameter. */
export const FILTER_NAMES = ['accountantId', 'agentInstanceId', 'clientId', 'from', 'to', 'limit', 'after'] as const;

/** How many replies one opening of a dashboard may read from the server. */
export const MAX_READS = 200;

// The longest value a data page accepts (`after`, src/api/analysisData/paging.ts).
const MAX_FILTER_LENGTH = 400;

export const BRIDGE_CODES = ['no_permission', 'bad_parameter', 'too_slow', 'unknown_page', 'limit_reached', 'failed'] as const;
export type BridgeCode = (typeof BRIDGE_CODES)[number];

export type BridgeReply =
  | { type: typeof DATA_REPLY; version: 1; id: string | number; ok: true; rows: unknown[]; next: string | null }
  | { type: typeof DATA_REPLY; version: 1; id: string | number; ok: false; code: BridgeCode; parameter?: string };

/** What the server answered to one read: its status and its JSON body. */
export interface ServerAnswer {
  status: number;
  body: unknown;
}

type Outcome = { ok: true; rows: unknown[]; next: string | null } | { ok: false; code: BridgeCode; parameter?: string };

/**
 * The address of a data page for these filters, under the API base (`/admin/analysis-data/<page>?...`),
 * or null when the name is not a data page. The screen builds it: a dashboard
 * never gives an address, a method or a header. The filters are sorted, so the
 * same question always has the same address.
 */
export function dataPageAddress(page: unknown, filters: unknown): string | null {
  if (typeof page !== 'string' || !(DATA_PAGE_NAMES as readonly string[]).includes(page)) return null;
  const params = new URLSearchParams();
  const given = typeof filters === 'object' && filters !== null ? (filters as Record<string, unknown>) : {};
  for (const name of [...FILTER_NAMES].sort()) {
    const value = Object.prototype.hasOwnProperty.call(given, name) ? given[name] : undefined;
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    const text = String(value);
    if (text === '' || text.length > MAX_FILTER_LENGTH) continue;
    params.set(name, text);
  }
  const query = params.toString();
  return `/admin/analysis-data/${page}${query ? `?${query}` : ''}`;
}

/** What a dashboard gets for an answer of the server. */
export function outcomeOf(answer: ServerAnswer): Outcome {
  const body = (typeof answer.body === 'object' && answer.body !== null ? answer.body : {}) as { rows?: unknown; next?: unknown; code?: unknown; parameter?: unknown };
  if (answer.status === 200 && Array.isArray(body.rows)) return { ok: true, rows: body.rows, next: typeof body.next === 'string' ? body.next : null };
  if (answer.status === 403) return { ok: false, code: 'no_permission' };
  if (answer.status === 400) return { ok: false, code: 'bad_parameter', ...(typeof body.parameter === 'string' ? { parameter: body.parameter } : {}) };
  if (answer.status === 503 && body.code === 'too_slow') return { ok: false, code: 'too_slow' };
  if (answer.status === 404) return { ok: false, code: 'unknown_page' };
  return { ok: false, code: 'failed' };
}

export interface DashboardBridge {
  /**
   * The reply to one message of the dashboard, or null when the message is not
   * a data request (the screen then answers nothing).
   */
  answer(message: unknown): Promise<BridgeReply> | null;
  /** How many replies were read from the server in this opening. */
  reads(): number;
}

/**
 * One bridge = one opening of a dashboard. `read` sends one GET of an address
 * under the API base and never throws for a refusal of the server.
 * `onFirstRead` runs once, when the first reply arrives from the server.
 */
export function createDashboardBridge(read: (address: string) => Promise<ServerAnswer>, onFirstRead?: () => void): DashboardBridge {
  const kept = new Map<string, Promise<Outcome>>();
  let reads = 0;
  let last: Promise<unknown> = Promise.resolve();
  let told = false;

  const ask = (address: string): Promise<Outcome> => {
    const before = kept.get(address);
    if (before) return before;
    if (reads >= MAX_READS) return Promise.resolve({ ok: false, code: 'limit_reached' });
    reads += 1;
    // One request at a time: the next read starts when the one before it ended.
    const outcome = last
      .then(() => read(address))
      .then(outcomeOf, (): Outcome => ({ ok: false, code: 'failed' }))
      .then((result) => {
        if (!told) {
          told = true;
          onFirstRead?.();
        }
        return result;
      });
    last = outcome;
    kept.set(address, outcome);
    return outcome;
  };

  return {
    answer(message) {
      if (typeof message !== 'object' || message === null) return null;
      const { type, version, id, page, filters } = message as Record<string, unknown>;
      if (type !== DATA_REQUEST || (typeof id !== 'string' && typeof id !== 'number')) return null;
      const reply = (outcome: Outcome): BridgeReply => ({ type: DATA_REPLY, version: BRIDGE_VERSION, id, ...outcome });
      if (version !== BRIDGE_VERSION) return Promise.resolve(reply({ ok: false, code: 'bad_parameter', parameter: 'version' }));
      const address = dataPageAddress(page, filters);
      if (address === null) return Promise.resolve(reply({ ok: false, code: 'unknown_page' }));
      return ask(address).then(reply);
    },
    reads: () => reads,
  };
}

// ── Opening the conversation of a client ──

/** The message a dashboard sends to open the conversation of one client. The skill writes the same names into the dashboard file (tests/dashboardsSkill.test.ts). */
export const OPEN_CLIENT_REQUEST = 'fm-dashboard-open-client';
/** The message the screen answers with. It holds no data: only that the tab was asked for, or why not. */
export const OPEN_CLIENT_REPLY = 'fm-dashboard-open-client-reply';

/** `bad_parameter`: the id is not a client id, or the version is wrong. `no_press`: the request did not come right after a press of the person. */
export const OPEN_CLIENT_CODES = ['bad_parameter', 'no_press'] as const;
export type OpenClientCode = (typeof OPEN_CLIENT_CODES)[number];

export type OpenClientReply =
  | { type: typeof OPEN_CLIENT_REPLY; version: 1; id: string | number; ok: true }
  | { type: typeof OPEN_CLIENT_REPLY; version: 1; id: string | number; ok: false; code: OpenClientCode };

/** One press opens at most one tab: a second request this soon after a tab was opened is refused, whatever the browser says about the press. */
export const OPEN_CLIENT_GAP_MS = 1000;

/**
 * What a message of the dashboard asks to open: the client id, or the refusal
 * for a request that names something else (an address, a text, another
 * version). Null when the message is not this request, so the screen goes on
 * to the data request. A dashboard names a client by its id only: it can give
 * no address, no screen and no other target.
 */
export function openClientRequest(message: unknown): { id: string | number; clientId: string } | { id: string | number; code: 'bad_parameter' } | null {
  if (typeof message !== 'object' || message === null) return null;
  const { type, version, id, clientId } = message as Record<string, unknown>;
  if (type !== OPEN_CLIENT_REQUEST || (typeof id !== 'string' && typeof id !== 'number')) return null;
  if (version !== BRIDGE_VERSION || !isClientId(clientId)) return { id, code: 'bad_parameter' };
  return { id, clientId };
}

/**
 * How long the browser keeps saying "the person pressed a moment ago" after a
 * press (5 seconds in the browsers, plus a margin). For this long after a press
 * on the screen itself, the screen cannot tell that press from a press inside
 * the dashboard, so it opens nothing.
 */
export const SCREEN_PRESS_LIFE_MS = 6000;

/**
 * Whether the screen opens the tab now: only right after a press of the person
 * inside the dashboard, and once per press.
 *
 * - `pressed` = the browser says the person pressed a moment ago, in the screen
 *   or in a page it holds (`navigator.userActivation.isActive`; false when the
 *   browser cannot say).
 * - `sinceScreenPressMs` = how long ago the person pressed on the screen itself
 *   (the press that opened the dashboard counts), null when he did not. The
 *   screen hears its own presses and never those inside the dashboard, so a
 *   press the browser reports with no recent press of the screen was inside
 *   the dashboard. Without this, a dashboard could open a tab when it loads,
 *   on the press that opened it.
 * - `sinceLastOpenMs` = how long ago this screen opened a tab for the
 *   dashboard, null when it never did.
 */
export function mayOpenClientNow(moment: { pressed: boolean; sinceScreenPressMs: number | null; sinceLastOpenMs: number | null }): boolean {
  if (!moment.pressed) return false;
  if (moment.sinceScreenPressMs !== null && moment.sinceScreenPressMs < SCREEN_PRESS_LIFE_MS) return false;
  return moment.sinceLastOpenMs === null || moment.sinceLastOpenMs >= OPEN_CLIENT_GAP_MS;
}

/** The reply to an open request. The same for a client that exists and for one that does not: the screen never asks the server. */
export function openClientReply(id: string | number, outcome: { ok: true } | { ok: false; code: OpenClientCode }): OpenClientReply {
  return { type: OPEN_CLIENT_REPLY, version: BRIDGE_VERSION, id, ...outcome };
}
