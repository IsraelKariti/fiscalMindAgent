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
