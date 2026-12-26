import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Server } from 'node:http';

// The runner's env is read at import time; the token must exist before the server module loads.
process.env['BROWSER_RUNNER_TOKEN'] = 'test-token-test-token-test';
process.env['DOCUMENT_FETCH_SESSION_TTL_MS'] = '2000';
// A provider whose egress proxy is misconfigured (openspec `fetch-egress-proxy`).
process.env['DOCUMENT_FETCH_PROXY_BADPROXY'] = 'this is not a url';

const { createRunnerApp, closeAllSessions } = await import('../src/browserRunner/server.js');
const { attachCollector, debugShot } = await import('../src/browserRunner/launch.js');
const { RUNNER_PROTOCOL_VERSION } = await import('../src/browserRunner/protocol.js');

const TOKEN = 'test-token-test-token-test';
const auth = { authorization: `Bearer ${TOKEN}` };

/** A page stub rich enough for captureStep and for the listeners attachCollector registers. */
function stubPage() {
  const mainFrame = { url: () => 'https://site/login', content: async () => '<html><body>login</body></html>' };
  return {
    on: () => undefined,
    url: () => 'https://site/login',
    title: async () => 'Login',
    frames: () => [mainFrame],
    mainFrame: () => mainFrame,
    screenshot: async () => Buffer.from('PNGDATA'),
    context: () => ({
      newCDPSession: async () => ({ send: async () => ({ data: 'MHTML' }), detach: async () => undefined }),
    }),
  };
}

const launchedFor: string[] = [];
const launchedRoutes: Array<string | undefined> = [];
function stubLaunch() {
  const page = stubPage();
  const egress = { mode: 'proxy', host: 'proxy.test:8080' } as const;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  attachCollector(page as any, egress);
  return async (providerId?: string, route?: string) => {
    launchedFor.push(providerId ?? '');
    launchedRoutes.push(route);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { browser: { close: async () => undefined }, context: {}, page, egress } as any;
  };
}

/** A provider that records a step and then fails the login. */
const failingProvider = {
  id: 'stub',
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  startLogin: async (page: any) => {
    await debugShot(page, 'stub-01-login-page');
    throw new Error('the login button never appeared');
  },
  submitOtp: async () => undefined,
  downloadDocuments: async () => [],
};

async function listen(): Promise<{ base: string; server: Server }> {
  const app = createRunnerApp({ providers: { stub: failingProvider, badproxy: failingProvider }, launch: stubLaunch() });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return { base: `http://127.0.0.1:${port}`, server };
}

test('a failed login leaves its step items, listable and fetchable by the worker; wrong paths 404; no token 401', async () => {
  const { base, server } = await listen();
  try {
    const health = (await (await fetch(`${base}/healthz`)).json()) as { protocolVersion: number };
    assert.equal(health.protocolVersion, RUNNER_PROTOCOL_VERSION);
    assert.equal(RUNNER_PROTOCOL_VERSION, 8);

    const login = await fetch(`${base}/sessions`, {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1', provider: 'stub', credentials: { idNumber: '1' }, route: 'direct' }),
    });
    assert.equal(login.status, 502);
    const body = (await login.json()) as { error: string; code?: string; screenshotBase64?: string };
    assert.match(body.error, /login button never appeared/);
    // A generic failure carries no outcome code (the known outcomes: providerTypes.ts · stepFailureCode).
    assert.equal(body.code, undefined);
    assert.equal(Buffer.from(body.screenshotBase64 ?? '', 'base64').toString('utf8'), 'PNGDATA');

    // The browser is closed, but the evidence of the session is still served.
    const list = await fetch(`${base}/sessions/s1/evidence`, { headers: auth });
    assert.equal(list.status, 200);
    const { items } = (await list.json()) as {
      items: Array<{ seq: number; name: string; error: string | null; sizes: Record<string, number>; egress?: unknown }>;
    };
    assert.deepEqual(
      items.map((i) => [i.seq, i.name, i.error]),
      [
        [1, 'stub-01-login-page', null],
        [2, 'login-failed', 'the login button never appeared'],
      ],
    );
    assert.equal(items[0]?.sizes['screenshot'], 7);
    // The launcher got the provider id and the route the worker sent, and the route sits on the first record only.
    assert.deepEqual(launchedFor, ['stub']);
    assert.deepEqual(launchedRoutes, ['direct']);
    assert.deepEqual(items[0]?.egress, { mode: 'proxy', host: 'proxy.test:8080' });
    assert.equal(items[1]?.egress, undefined);

    // A misconfigured egress proxy refuses the session before any browser exists, naming the variable only.
    const bad = await fetch(`${base}/sessions`, {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's2', provider: 'badproxy', credentials: { idNumber: '1' }, route: 'proxy' }),
    });
    assert.equal(bad.status, 502);
    const badBody = (await bad.json()) as { error: string };
    assert.equal(badBody.error, 'DOCUMENT_FETCH_PROXY_BADPROXY is not a proxy URL');
    assert.deepEqual(launchedFor, ['stub']);
    assert.equal((await fetch(`${base}/sessions/s2/evidence`, { headers: auth })).status, 404);

    const shot = await fetch(`${base}/sessions/s1/evidence/1/screenshot`, { headers: auth });
    assert.equal(shot.status, 200);
    assert.equal(shot.headers.get('content-type'), 'image/png');
    assert.equal(shot.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(Buffer.from(await shot.arrayBuffer()).toString('utf8'), 'PNGDATA');

    const html = await fetch(`${base}/sessions/s1/evidence/2/html`, { headers: auth });
    assert.equal(html.status, 200);
    assert.match(await html.text(), /<body>login<\/body>/);

    assert.equal((await fetch(`${base}/sessions/s1/evidence/9/screenshot`, { headers: auth })).status, 404);
    assert.equal((await fetch(`${base}/sessions/s1/evidence/1/cookies`, { headers: auth })).status, 404);
    assert.equal((await fetch(`${base}/sessions/nope/evidence`, { headers: auth })).status, 404);
    assert.equal((await fetch(`${base}/sessions/s1/evidence`)).status, 401);

    // Confirming up to seq 1 releases it; seq 2 is still there.
    const after = (await (await fetch(`${base}/sessions/s1/evidence?after=1`, { headers: auth })).json()) as { items: Array<{ seq: number }> };
    assert.deepEqual(after.items.map((i) => i.seq), [2]);
    assert.equal((await fetch(`${base}/sessions/s1/evidence/1/screenshot`, { headers: auth })).status, 404);
  } finally {
    await closeAllSessions();
    await new Promise((resolve) => server.close(resolve));
  }
});

// openspec `pension-all-year-files`: a site that searches more than one
// report type keeps the files of the searches that worked (no site does today:
// Migdal searches one type since 2026-12-26, so this tests the rule alone).
// The download answer then carries the files, the place of each file on the
// site, and the searches that failed.
test('a download whose later search failed answers the files of the earlier search and names the failed search', async () => {
  const { noteFailedSearches, noteSiteLists } = await import('../src/browserRunner/providerTypes.js');
  const { failureKeepsFiles } = await import('../src/browserRunner/migdal.js');
  const keysSeen: string[][] = [];
  const partialProvider = {
    id: 'partial',
    startLogin: async () => undefined,
    submitOtp: async () => undefined,
    downloadDocuments: async (_page: unknown, options: { taxYear: number; documentKeys: string[] }) => {
      keysSeen.push(options.documentKeys);
      const docs = [
        {
          buffer: Buffer.from('%PDF-short'),
          filename: 'short.pdf',
          contentType: 'application/pdf',
          title: 'דוח שנתי מקוצר',
          kind: 'pension_annual',
          siteGroup: 'דוח שנתי מקוצר / פנסיה',
        },
      ];
      // The search of the second report type failed after the first one gave a file: the file is kept.
      assert.equal(failureKeepsFiles(1, docs.length), true);
      noteFailedSearches(docs, [{ search: 'הצהרת הון / פנסיה', error: 'the results never loaded' }]);
      // The lists the provider read on the reports page: sent with the answer, cleaned (openspec `document-fetch`).
      noteSiteLists(docs, [
        { list: 'מוצר (דוח שנתי מקוצר)', options: ['  כל המוצרים ', 'פנסיה', '', 'גמל\nלהשקעה'] },
        { list: 'שנה', options: [] },
      ]);
      return docs;
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const app = createRunnerApp({ providers: { partial: partialProvider as any }, launch: stubLaunch() });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const address = server.address();
  const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  const json = { ...auth, 'content-type': 'application/json' };
  try {
    const login = await fetch(`${base}/sessions`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ sessionId: 'p1', provider: 'partial', credentials: { idNumber: '1' }, route: 'direct' }),
    });
    assert.equal(login.status, 201);
    const download = await fetch(`${base}/sessions/p1/download`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ taxYear: 2025, documentKeys: ['pension_annual', 'other'] }),
    });
    assert.equal(download.status, 200);
    const body = (await download.json()) as {
      documents: Array<{ filename: string; kind: string | null; siteGroup: string | null; dataBase64: string }>;
      failedSearches: Array<{ search: string; error: string }>;
      siteLists: Array<{ list: string; options: string[] }>;
    };
    assert.deepEqual(
      body.documents.map((d) => [d.filename, d.kind, d.siteGroup, Buffer.from(d.dataBase64, 'base64').toString()]),
      [['short.pdf', 'pension_annual', 'דוח שנתי מקוצר / פנסיה', '%PDF-short']],
    );
    assert.deepEqual(body.failedSearches, [{ search: 'הצהרת הון / פנסיה', error: 'the results never loaded' }]);
    // Labels on one line, the empty option and the list with no option left out.
    assert.deepEqual(body.siteLists, [{ list: 'מוצר (דוח שנתי מקוצר)', options: ['כל המוצרים', 'פנסיה', 'גמל להשקעה'] }]);
    assert.deepEqual(keysSeen, [['pension_annual', 'other']]);
    // A failure of the first report type, or with no file yet, fails the whole download.
    assert.equal(failureKeepsFiles(0, 1), false);
    assert.equal(failureKeepsFiles(1, 0), false);
  } finally {
    await closeAllSessions();
    await new Promise((resolve) => server.close(resolve));
  }
});

// openspec `document-fetch`, "the lists a site showed stay in the trace".
test('the lists of a download are cut to their limits, and one list is one line of text', async () => {
  const { boundedSiteLists, siteListLine, MAX_SITE_LISTS, MAX_SITE_LIST_OPTIONS, MAX_SITE_LIST_LABEL_CHARS } = await import('../src/browserRunner/protocol.js');
  const many = Array.from({ length: MAX_SITE_LISTS + 5 }, (_, i) => ({ list: `list ${i}`, options: ['a'] }));
  assert.equal(boundedSiteLists(many).length, MAX_SITE_LISTS);
  const wide = boundedSiteLists([{ list: 'מוצר', options: Array.from({ length: MAX_SITE_LIST_OPTIONS + 5 }, (_, i) => `option ${i}`) }]);
  assert.equal(wide[0]!.options.length, MAX_SITE_LIST_OPTIONS);
  const long = boundedSiteLists([{ list: 'מוצר', options: ['x'.repeat(MAX_SITE_LIST_LABEL_CHARS + 50)] }]);
  assert.equal(long[0]!.options[0]!.length, MAX_SITE_LIST_LABEL_CHARS);
  assert.deepEqual(boundedSiteLists([{ list: '  ', options: ['a'] }]), []);
  assert.equal(siteListLine({ list: 'מוצר', options: ['כל המוצרים', 'פנסיה', 'בריאות'] }), 'מוצר: כל המוצרים · פנסיה · בריאות');
});

test('a download with no list noted answers an empty list of lists', async () => {
  const { siteListsOf } = await import('../src/browserRunner/providerTypes.js');
  assert.deepEqual(siteListsOf([]), []);
});
