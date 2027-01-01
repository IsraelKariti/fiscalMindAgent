import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BRIDGE_VERSION,
  createDashboardBridge,
  DATA_PAGE_NAMES,
  DATA_REPLY,
  DATA_REQUEST,
  dataPageAddress,
  FILTER_NAMES,
  MAX_READS,
  mayOpenClientNow,
  OPEN_CLIENT_CODES,
  OPEN_CLIENT_GAP_MS,
  OPEN_CLIENT_REPLY,
  OPEN_CLIENT_REQUEST,
  SCREEN_PRESS_LIFE_MS,
  openClientReply,
  openClientRequest,
  outcomeOf,
  type BridgeReply,
  type ServerAnswer,
} from '../web/src/components/admin/dashboardBridge.js';
import { DATA_PAGES } from '../src/api/analysisData/index.js';
import { PAGE_PARAMETERS } from '../src/api/analysisData/paging.js';

// How the screen of a dashboard answers the data requests of the dashboard
// (openspec `admin-dashboards`, "A dashboard reads live numbers through its
// screen" and "Live numbers are read when the dashboard is loaded, never
// periodically").
const rowsOf = (address: string): ServerAnswer => ({ status: 200, body: { rows: [{ address }], next: null } });
const request = (page: unknown, filters?: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: DATA_REQUEST,
  version: BRIDGE_VERSION,
  id: 1,
  page,
  filters,
  ...extra,
});

/** A bridge over a fake server that records every address it is asked for. */
function fakeBridge(answer: (address: string) => ServerAnswer | Promise<ServerAnswer> = rowsOf) {
  const asked: string[] = [];
  let firstReads = 0;
  const bridge = createDashboardBridge(
    async (address) => {
      asked.push(address);
      return answer(address);
    },
    () => {
      firstReads += 1;
    },
  );
  return { bridge, asked, firstReads: () => firstReads };
}

describe('the names the bridge knows', () => {
  it('are the data pages of the server, all of them', () => {
    assert.deepEqual([...DATA_PAGE_NAMES], DATA_PAGES.map((page) => page.name));
  });

  it('are the filters the data pages accept', () => {
    assert.deepEqual([...FILTER_NAMES].sort(), [...PAGE_PARAMETERS].sort());
  });
});

describe('the address the screen builds for a data request', () => {
  it('is the data page with its filters, sorted', () => {
    assert.equal(dataPageAddress('llm-calls', undefined), '/admin/analysis-data/llm-calls');
    assert.equal(dataPageAddress('llm-calls', { to: '2026-12-31', from: '2026-12-01', limit: 5000 }), '/admin/analysis-data/llm-calls?from=2026-12-01&limit=5000&to=2026-12-31');
    assert.equal(dataPageAddress('clients', { after: 'a b&c=d' }), '/admin/analysis-data/clients?after=a+b%26c%3Dd');
  });

  it('is never anything but a data page: an address, a path or a made-up name is refused', () => {
    for (const page of ['/api/admin/people', '../people', 'llm-calls/../../people', 'llm-calls?x=1', 'people', 'accountants', 'LLM-CALLS', '', 'llm-calls ', null, undefined, 7, {}, ['llm-calls']]) {
      assert.equal(dataPageAddress(page, {}), null, JSON.stringify(page));
    }
  });

  it('drops a filter it does not know, and a value that is not a short text or a number', () => {
    const address = dataPageAddress('llm-calls', {
      from: '2026-12-01',
      method: 'DELETE',
      path: '/admin/people',
      clientId: { $ne: 1 },
      accountantId: ['a'],
      to: 'x'.repeat(401),
      agentInstanceId: '',
      limit: true,
      __proto__: { after: 'inherited' },
    });
    assert.equal(address, '/admin/analysis-data/llm-calls?from=2026-12-01');
    assert.equal(dataPageAddress('llm-calls', 'from=2026'), '/admin/analysis-data/llm-calls');
  });
});

describe('what a dashboard gets for an answer of the server', () => {
  it('is the rows and the mark of the next part', () => {
    assert.deepEqual(outcomeOf({ status: 200, body: { page: 'x', columns: [], rows: [{ a: 1 }], next: 'abc' } }), { ok: true, rows: [{ a: 1 }], next: 'abc' });
    assert.deepEqual(outcomeOf({ status: 200, body: { rows: [], next: null } }), { ok: true, rows: [], next: null });
  });

  it('is the code of a refusal', () => {
    assert.deepEqual(outcomeOf({ status: 403, body: { code: 'no_permission' } }), { ok: false, code: 'no_permission' });
    assert.deepEqual(outcomeOf({ status: 403, body: { error: 'Admin access required.' } }), { ok: false, code: 'no_permission' });
    assert.deepEqual(outcomeOf({ status: 400, body: { code: 'bad_parameter', parameter: 'from', error: '...' } }), { ok: false, code: 'bad_parameter', parameter: 'from' });
    assert.deepEqual(outcomeOf({ status: 503, body: { code: 'too_slow' } }), { ok: false, code: 'too_slow' });
    assert.deepEqual(outcomeOf({ status: 404, body: {} }), { ok: false, code: 'unknown_page' });
    for (const answer of [{ status: 500, body: {} }, { status: 401, body: {} }, { status: 503, body: {} }, { status: 200, body: { rows: 'no' } }, { status: 200, body: null }]) {
      assert.deepEqual(outcomeOf(answer), { ok: false, code: 'failed' });
    }
  });
});

describe('the bridge of one opening of a dashboard', () => {
  it('reads a data page and answers with the id of the request', async () => {
    const { bridge, asked } = fakeBridge();
    const reply = await bridge.answer(request('llm-calls', { from: '2026-12-01' }, { id: 'q-7' }));
    assert.deepEqual(reply, {
      type: DATA_REPLY,
      version: 1,
      id: 'q-7',
      ok: true,
      rows: [{ address: '/admin/analysis-data/llm-calls?from=2026-12-01' }],
      next: null,
    });
    assert.deepEqual(asked, ['/admin/analysis-data/llm-calls?from=2026-12-01']);
  });

  it('answers nothing to a message that is not a data request', () => {
    const { bridge, asked } = fakeBridge();
    for (const message of [null, undefined, 'fm-dashboard-data', 7, {}, { type: 'other', id: 1, page: 'llm-calls' }, { type: DATA_REPLY, id: 1 }, { type: DATA_REQUEST, page: 'llm-calls' }, { type: DATA_REQUEST, id: {}, page: 'llm-calls' }]) {
      assert.equal(bridge.answer(message), null);
    }
    assert.deepEqual(asked, []);
  });

  it('refuses a page that is not a data page with no read of the server', async () => {
    const { bridge, asked } = fakeBridge();
    for (const page of ['/api/admin/people', '../people', 'accountants', 'people']) {
      assert.deepEqual(await bridge.answer(request(page)), { type: DATA_REPLY, version: 1, id: 1, ok: false, code: 'unknown_page' });
    }
    assert.deepEqual(asked, []);
    assert.equal(bridge.reads(), 0);
  });

  it('sends a GET of the data page only, whatever else the request holds', async () => {
    const { bridge, asked } = fakeBridge();
    await bridge.answer(request('clients', { limit: 10 }, { method: 'DELETE', address: '/api/admin/people', headers: { x: 1 }, body: 'x' }));
    assert.deepEqual(asked, ['/admin/analysis-data/clients?limit=10']);
  });

  it('refuses a version it does not speak', async () => {
    const { bridge, asked } = fakeBridge();
    assert.deepEqual(await bridge.answer(request('llm-calls', {}, { version: 2 })), { type: DATA_REPLY, version: 1, id: 1, ok: false, code: 'bad_parameter', parameter: 'version' });
    assert.deepEqual(asked, []);
  });

  it('reads the same question once: again gets the first reply, and the server is not asked', async () => {
    let calls = 0;
    const { bridge, asked } = fakeBridge(() => ({ status: 200, body: { rows: [{ n: (calls += 1) }], next: null } }));
    const first = (await bridge.answer(request('llm-calls', { from: '2026-12-01', to: '2026-12-31' }, { id: 1 }))) as BridgeReply & { ok: true };
    // The same question, with the filters in another order and a number in place of a text.
    const again = (await bridge.answer(request('llm-calls', { to: '2026-12-31', from: '2026-12-01' }, { id: 2 }))) as BridgeReply & { ok: true };
    for (let i = 0; i < 60; i += 1) await bridge.answer(request('llm-calls', { from: '2026-12-01', to: '2026-12-31' }, { id: 100 + i }));
    assert.equal(asked.length, 1);
    assert.equal(bridge.reads(), 1);
    assert.deepEqual([first.rows, again.rows, again.id], [[{ n: 1 }], [{ n: 1 }], 2]);
    // Another question is another read.
    await bridge.answer(request('llm-calls', { from: '2026-12-02', to: '2026-12-31' }));
    assert.equal(asked.length, 2);
  });

  it('reads the same question once also when it is asked again before the first answer came', async () => {
    let release: (answer: ServerAnswer) => void = () => undefined;
    const { bridge, asked } = fakeBridge(() => new Promise<ServerAnswer>((resolve) => (release = resolve)));
    const a = bridge.answer(request('documents', {}, { id: 'a' }))!;
    const b = bridge.answer(request('documents', {}, { id: 'b' }))!;
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(asked.length, 1);
    release({ status: 200, body: { rows: [{ x: 1 }], next: null } });
    const [ra, rb] = (await Promise.all([a, b])) as (BridgeReply & { ok: true })[];
    assert.deepEqual([ra!.id, rb!.id, ra!.rows, rb!.rows], ['a', 'b', [{ x: 1 }], [{ x: 1 }]]);
    assert.equal(asked.length, 1);
  });

  it('keeps a refusal too: the question is not sent again in this opening', async () => {
    const { bridge, asked } = fakeBridge(() => ({ status: 403, body: { code: 'no_permission' } }));
    for (let i = 0; i < 3; i += 1) assert.deepEqual(await bridge.answer(request('documents')), { type: DATA_REPLY, version: 1, id: 1, ok: false, code: 'no_permission' });
    assert.equal(asked.length, 1);
  });

  it('answers each request on its own: one page refused, another served', async () => {
    const { bridge } = fakeBridge((address) => (address.includes('/documents') ? { status: 403, body: { code: 'no_permission' } } : rowsOf(address)));
    const [calls, documents] = await Promise.all([bridge.answer(request('llm-calls', {}, { id: 1 })), bridge.answer(request('documents', {}, { id: 2 }))]);
    assert.equal((calls as BridgeReply).ok, true);
    assert.deepEqual(documents, { type: DATA_REPLY, version: 1, id: 2, ok: false, code: 'no_permission' });
  });

  it('passes the codes of the server on, and a read that broke is a failure', async () => {
    const answers: Record<string, ServerAnswer> = {
      '/admin/analysis-data/llm-calls?from=bad': { status: 400, body: { code: 'bad_parameter', parameter: 'from' } },
      '/admin/analysis-data/clients': { status: 503, body: { code: 'too_slow' } },
    };
    const { bridge } = fakeBridge((address) => {
      if (address.endsWith('/files')) throw new Error('network');
      return answers[address]!;
    });
    assert.deepEqual(await bridge.answer(request('llm-calls', { from: 'bad' })), { type: DATA_REPLY, version: 1, id: 1, ok: false, code: 'bad_parameter', parameter: 'from' });
    assert.deepEqual(await bridge.answer(request('clients')), { type: DATA_REPLY, version: 1, id: 1, ok: false, code: 'too_slow' });
    assert.deepEqual(await bridge.answer(request('files')), { type: DATA_REPLY, version: 1, id: 1, ok: false, code: 'failed' });
  });

  it('sends one request at a time', async () => {
    let open = 0;
    let most = 0;
    const { bridge } = fakeBridge(async (address) => {
      open += 1;
      most = Math.max(most, open);
      await new Promise((resolve) => setTimeout(resolve, 3));
      open -= 1;
      return rowsOf(address);
    });
    await Promise.all(Array.from({ length: 8 }, (_, i) => bridge.answer(request('llm-calls', { from: `2026-12-0${i + 1}` }, { id: i }))));
    assert.equal(most, 1);
    assert.equal(bridge.reads(), 8);
  });

  it('stops at 200 replies in one opening', async () => {
    const { bridge, asked } = fakeBridge();
    for (let i = 0; i < MAX_READS; i += 1) assert.equal(((await bridge.answer(request('llm-calls', { after: `mark-${i}` }))) as BridgeReply).ok, true);
    assert.equal(MAX_READS, 200);
    assert.deepEqual(await bridge.answer(request('llm-calls', { after: 'one-more' })), { type: DATA_REPLY, version: 1, id: 1, ok: false, code: 'limit_reached' });
    assert.equal(asked.length, MAX_READS);
    // A question that was already read is still answered from what was kept.
    assert.equal(((await bridge.answer(request('llm-calls', { after: 'mark-3' }))) as BridgeReply).ok, true);
    assert.equal(asked.length, MAX_READS);
  });

  it('tells the screen once when the first reply arrived, and not for a request it refused itself', async () => {
    const { bridge, firstReads } = fakeBridge();
    await bridge.answer(request('people'));
    assert.equal(firstReads(), 0);
    await bridge.answer(request('llm-calls'));
    await bridge.answer(request('clients'));
    assert.equal(firstReads(), 1);
  });

  it('is new for every opening: a second bridge reads the same question again', async () => {
    const asked: string[] = [];
    const read = async (address: string): Promise<ServerAnswer> => {
      asked.push(address);
      return rowsOf(address);
    };
    await createDashboardBridge(read).answer(request('llm-calls'));
    await createDashboardBridge(read).answer(request('llm-calls'));
    assert.equal(asked.length, 2);
  });
});

// openspec `admin-dashboards`, "A dashboard asks its screen to open the conversation of a client".
describe('the request of a dashboard to open the conversation of a client', () => {
  const CLIENT = '3fc3a3c6-0c0b-4721-ba3b-45126f978a9d';
  const open = (clientId: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
    type: OPEN_CLIENT_REQUEST,
    version: BRIDGE_VERSION,
    id: 'o1',
    clientId,
    ...extra,
  });

  it('has its own message names, apart from the data request', () => {
    assert.equal(OPEN_CLIENT_REQUEST, 'fm-dashboard-open-client');
    assert.equal(OPEN_CLIENT_REPLY, 'fm-dashboard-open-client-reply');
    assert.notEqual(OPEN_CLIENT_REQUEST, DATA_REQUEST);
    assert.deepEqual([...OPEN_CLIENT_CODES], ['bad_parameter', 'no_press']);
  });

  it('takes a client id and nothing else', () => {
    assert.deepEqual(openClientRequest(open(CLIENT)), { id: 'o1', clientId: CLIENT });
    assert.deepEqual(openClientRequest(open(CLIENT, { id: 7 })), { id: 7, clientId: CLIENT });
  });

  it('refuses a text that is not an id, an address, and anything that is not a text', () => {
    const wrong: unknown[] = [
      'not-an-id',
      '',
      `https://agent.fiscalmind.app/#/clients/${CLIENT}`,
      `#/clients/${CLIENT}`,
      `${CLIENT}/../../admin`,
      ` ${CLIENT}`,
      'javascript:alert(1)',
      undefined,
      null,
      42,
      { id: CLIENT },
      [CLIENT],
    ];
    for (const clientId of wrong) assert.deepEqual(openClientRequest(open(clientId)), { id: 'o1', code: 'bad_parameter' }, String(clientId));
  });

  it('refuses another version', () => {
    assert.deepEqual(openClientRequest(open(CLIENT, { version: 2 })), { id: 'o1', code: 'bad_parameter' });
    assert.deepEqual(openClientRequest(open(CLIENT, { version: undefined })), { id: 'o1', code: 'bad_parameter' });
  });

  it('ignores a message of another type, and one with no id to answer to', () => {
    assert.equal(openClientRequest(request('clients')), null);
    assert.equal(openClientRequest(open(CLIENT, { type: OPEN_CLIENT_REPLY })), null);
    assert.equal(openClientRequest(open(CLIENT, { id: undefined })), null);
    assert.equal(openClientRequest(open(CLIENT, { id: { a: 1 } })), null);
    assert.equal(openClientRequest(null), null);
    assert.equal(openClientRequest('fm-dashboard-open-client'), null);
  });

  it('is not answered by the data bridge: an open request reads nothing from the server', () => {
    let reads = 0;
    const bridge = createDashboardBridge(async (address) => {
      reads += 1;
      return rowsOf(address);
    });
    assert.equal(bridge.answer(open(CLIENT)), null);
    assert.equal(reads, 0);
  });

  it('opens a tab only right after a press, and at most one per press', () => {
    const moment = (pressed: boolean, sinceLastOpenMs: number | null) => ({ pressed, sinceScreenPressMs: null, sinceLastOpenMs });
    assert.equal(mayOpenClientNow(moment(true, null)), true);
    assert.equal(mayOpenClientNow(moment(false, null)), false);
    assert.equal(mayOpenClientNow(moment(false, 60_000)), false);
    // The press is still "active" for the browser: a second request of the same press is refused.
    assert.equal(mayOpenClientNow(moment(true, 0)), false);
    assert.equal(mayOpenClientNow(moment(true, OPEN_CLIENT_GAP_MS - 1)), false);
    assert.equal(mayOpenClientNow(moment(true, OPEN_CLIENT_GAP_MS)), true);
  });

  it('does not take a press on the screen itself for a press inside the dashboard', () => {
    const moment = (sinceScreenPressMs: number | null) => ({ pressed: true, sinceScreenPressMs, sinceLastOpenMs: null });
    // The press that opened the dashboard: a request sent when the dashboard loads opens nothing.
    assert.equal(mayOpenClientNow(moment(0)), false);
    assert.equal(mayOpenClientNow(moment(SCREEN_PRESS_LIFE_MS - 1)), false);
    // The browser has forgotten the press on the screen: a press it reports now was inside the dashboard.
    assert.equal(mayOpenClientNow(moment(SCREEN_PRESS_LIFE_MS)), true);
    assert.equal(mayOpenClientNow(moment(null)), true);
    // Longer than the 5 seconds the browsers keep a press.
    assert.ok(SCREEN_PRESS_LIFE_MS > 5000);
  });

  it('answers with no data: only that the tab was asked for, or the code', () => {
    assert.deepEqual(openClientReply('o1', { ok: true }), { type: OPEN_CLIENT_REPLY, version: BRIDGE_VERSION, id: 'o1', ok: true });
    assert.deepEqual(openClientReply('o1', { ok: false, code: 'no_press' }), { type: OPEN_CLIENT_REPLY, version: BRIDGE_VERSION, id: 'o1', ok: false, code: 'no_press' });
  });
});
