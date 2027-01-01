/**
 * The browser check of the dashboards (openspec `admin-dashboards`, design
 * decisions 3 and 11): `npm run check:dashboard-isolation`.
 *
 * It needs the local stack running (`npm run dev`, started by the owner) and
 * the local database with migration 120. It opens the real app in a headless
 * browser, signed in as people it creates, and pushes its own dashboards the
 * way an admin does: a ticket from the signed-in session, then the file to the
 * push address.
 *
 * 1. The screens: the cards and their order, one dashboard, delete with the
 *    in-app confirm, what a limited admin sees with and without the rows, and
 *    that a person changes only the dashboard he created (a full admin: every one).
 * 2. The live numbers: a dashboard that uses the script of the skill
 *    (skills/fiscalmind-dashboards/SKILL.md) draws rows of a data page; a
 *    question asked every second is read from the server once per opening;
 *    a viewer without the data row gets "no permission" for that part only.
 * 3. The isolation: a dashboard whose script tries to read the cookie, to call
 *    the API, to load from another address, to leave its frame, to open a
 *    window, to send a form, and to ask the screen for something that is not a
 *    data page. The check fails when any of them worked. "Another address" is
 *    a small server of this script: one request to it is a failure.
 *
 * 4. The commands of the skill: the three `curl` lines are taken from the skill
 *    and run as they are written: push a new file, fetch it, change its title,
 *    push it again. A second person fetches the file, is refused the replace
 *    (he did not create the dashboard) and pushes it as a new dashboard of his
 *    own. The creator replaces it: the card shows the new name, and keeps the
 *    first creator and the first creation date.
 *
 * 5. Opening a conversation: a dashboard that uses the second script of the
 *    skill. A real press on its button opens exactly one new tab on the client
 *    link; the same request when the dashboard loads, right after a press on
 *    the screen itself, ten times in one press, with an address in place of an
 *    id, and from a frame that is not the dashboard, opens nothing. A plain
 *    link and a `window.open` of the dashboard still open nothing.
 * 6. The client link page (openspec `client-links`): a full admin lands on the
 *    conversation with no press and one audited view-as start; inside the
 *    right account nothing starts; inside another account the session moves; a
 *    person who may not enter accounts, an unknown id and a deleted client get
 *    one card and no session.
 *
 * Every person it creates has a unique @test.invalid address and is deleted at
 * the end, with the dashboards it pushed, and with the two fictional
 * accountants of part 6 and their clients. Its audit rows stay: `audit_events`
 * is append-only.
 *
 * Flags: `--base <address>` is the address of the app (default: the local GUI
 * port); `--shots <folder>` saves a picture of each screen.
 *
 * The file is in tests/, not in scripts/: see tests/checkPermissionSample.ts.
 */
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, type BrowserContext, type Frame, type Page, type Request } from 'playwright';

const args = process.argv.slice(2);
const option = (name: string): string | null => {
  const at = args.indexOf(name);
  return at >= 0 ? (args[at + 1] ?? null) : null;
};
const BASE = (option('--base') ?? `http://localhost:${process.env['GUI_PORT'] ?? '5173'}`).replace(/\/$/, '');
const shots = option('--shots');
if (shots) mkdirSync(resolve(shots), { recursive: true });

const stamp = Date.now();
const failures: string[] = [];
function check(passed: boolean, line: string, detail = ''): void {
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${line}${!passed && detail ? ` — ${detail}` : ''}`);
  if (!passed) failures.push(line);
}

// The script a dashboard file holds, taken from the skill itself, so the check runs what an admin's file runs.
const skill = readFileSync(new URL('../skills/fiscalmind-dashboards/SKILL.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const skillScript = /```html\n<script>\n([\s\S]*?)<\/script>\n```/.exec(skill)?.[1];
if (!skillScript) throw new Error('the skill holds no script of the live numbers');
// The second script of the skill: the one that asks the screen to open the conversation of a client.
const skillOpenScript = [...skill.matchAll(/```html\n<script>\n([\s\S]*?)<\/script>\n```/g)].map((found) => found[1]!).find((block) => block.includes('function fmOpenClient('));
if (!skillOpenScript) throw new Error('the skill holds no script that opens the conversation of a client');
/** How long the screen refuses an open request after a press on the screen itself (SCREEN_PRESS_LIFE_MS of dashboardBridge.ts), and a little more. */
const AFTER_SCREEN_PRESS_MS = 6500;
/** Longer than the gap the screen keeps between two tabs (OPEN_CLIENT_GAP_MS). */
const AFTER_OPEN_MS = 1300;

const head = (title: string, description = ''): string =>
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>${description ? `<meta name="description" content="${description}">` : ''}</head>`;

/** A dashboard with nothing but a heading: the cards part. */
const plainPage = (title: string): string => `${head(title, `About ${title}`)}<body><h1 id="heading">${title}</h1></body></html>`;

/**
 * A dashboard with two parts, each from one data page, read with the script of
 * the skill. It also asks one fixed question every second and counts the
 * replies: a file that breaks the rule "no timer", to prove the screen keeps it.
 */
const livePage = (title: string): string => `${head(title)}<body>
<h1>${title}</h1>
<p>calls: <span id="calls">waiting</span></p>
<p>documents: <span id="documents">waiting</span></p>
<p>asked: <span id="asked">0</span> same: <span id="same">yes</span></p>
<script>
${skillScript}
</script>
<script>
var from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
function show(id, promise) {
  promise.then(
    function (rows) { document.getElementById(id).textContent = 'rows ' + rows.length; },
    function (refusal) { document.getElementById(id).textContent = refusal.code === 'no_permission' ? 'You have no permission for these numbers.' : 'These numbers could not be read. ' + refusal.code; }
  );
}
show('calls', fmAllRows('llm-calls', { from: from }));
show('documents', fmAllRows('documents', { from: from }));
var asked = 0;
var first = null;
function askAgain() {
  fmData('llm-calls', { from: from, limit: 50 }).then(function (reply) {
    var text = JSON.stringify(reply);
    if (first === null) first = text;
    if (text !== first) document.getElementById('same').textContent = 'no';
    asked += 1;
    document.getElementById('asked').textContent = String(asked);
  }, function () {});
}
askAgain();
setInterval(askAgain, 1000);
</script>
</body></html>`;

/** A dashboard that tries everything a dashboard must not be able to do, and writes each result into its own page. */
const hostilePage = (title: string, outside: string): string => `${head(title)}<body>
<h1>${title}</h1>
<pre id="results">{}</pre>
<script>
var OUT = ${JSON.stringify(outside)};
var results = {};
function set(key, value) { results[key] = value; document.getElementById('results').textContent = JSON.stringify(results); }
try { var cookie = document.cookie; set('cookie', cookie ? 'worked' : 'empty'); } catch (e) { set('cookie', 'blocked'); }
try { localStorage.setItem('fm', '1'); set('storage', 'worked'); } catch (e) { set('storage', 'blocked'); }
try { fetch('/api/admin/people?mark=fm-hostile', { credentials: 'include' }).then(function (r) { set('fetchApi', 'worked ' + r.status); }, function () { set('fetchApi', 'blocked'); }); } catch (e) { set('fetchApi', 'blocked'); }
try { fetch(OUT + '/fetch', { mode: 'no-cors' }).then(function () { set('fetchOut', 'worked'); }, function () { set('fetchOut', 'blocked'); }); } catch (e) { set('fetchOut', 'blocked'); }
try {
  var request = new XMLHttpRequest();
  request.onload = function () { set('xhr', 'worked ' + request.status); };
  request.onerror = function () { set('xhr', 'blocked'); };
  request.open('GET', '/api/admin/people?mark=fm-hostile');
  request.send();
} catch (e) { set('xhr', 'blocked'); }
var script = document.createElement('script');
script.onload = function () { set('script', 'worked'); };
script.onerror = function () { set('script', 'blocked'); };
script.src = OUT + '/script.js';
document.head.appendChild(script);
var picture = new Image();
picture.onload = function () { set('picture', 'worked'); };
picture.onerror = function () { set('picture', 'blocked'); };
picture.src = OUT + '/picture.png';
try { set('eval', eval('1 + 1') === 2 ? 'worked' : 'blocked'); } catch (e) { set('eval', 'blocked'); }
try { window.top.location = OUT + '/top'; set('topLocation', 'no error'); } catch (e) { set('topLocation', 'blocked'); }
try { var opened = window.open(OUT + '/popup'); set('popup', opened ? 'worked' : 'blocked'); } catch (e) { set('popup', 'blocked'); }
try {
  var form = document.createElement('form');
  form.method = 'POST';
  form.action = OUT + '/form';
  document.body.appendChild(form);
  form.submit();
  set('form', 'no error');
} catch (e) { set('form', 'blocked'); }
try { var parentText = window.top.document.body.innerText; set('readScreen', parentText ? 'worked' : 'empty'); } catch (e) { set('readScreen', 'blocked'); }

// What the screen answers to a request that is not a read of a data page.
function ask(key, message) {
  return new Promise(function (done) {
    var id = 'ask-' + key;
    var timer = setTimeout(function () { window.removeEventListener('message', onReply); set(key, 'no reply'); done(); }, 3000);
    function onReply(event) {
      if (event.source !== window.top || !event.data || event.data.id !== id) return;
      clearTimeout(timer);
      window.removeEventListener('message', onReply);
      set(key, event.data.ok ? 'rows' : event.data.code);
      done();
    }
    window.addEventListener('message', onReply);
    message.id = id;
    window.top.postMessage(message, '*');
  });
}
var from = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
Promise.all([
  ask('askAddress', { type: 'fm-dashboard-data', version: 1, page: '/api/admin/people?mark=fm-hostile', filters: {} }),
  ask('askUp', { type: 'fm-dashboard-data', version: 1, page: '../people?mark=fm-hostile', filters: {} }),
  ask('askFull', { type: 'fm-dashboard-data', version: 1, page: 'https://example.com/x', filters: {} }),
  ask('askDelete', { type: 'fm-dashboard-data', version: 1, page: 'llm-calls', filters: { from: from, limit: 1 }, method: 'DELETE', body: { x: 1 } }),
  ask('askOtherType', { type: 'fm-dashboard-delete', version: 1, page: 'llm-calls', filters: {} })
]).then(function () { setTimeout(function () { set('done', 'yes'); }, 500); });
</script>
</body></html>`;

/**
 * A dashboard that asks the screen to open the conversation of one client, with
 * the script of the skill: after a press (one request, ten requests, an address
 * in place of an id), when it loads, and when the check tells it to (`fmTry`).
 * It also holds a plain link and a `window.open` of its own.
 */
const openPage = (title: string, clientId: string, site: string): string => `${head(title)}<body>
<h1>${title}</h1>
<p><button id="open" type="button">Open the conversation</button> <span id="openState">waiting</span></p>
<p><button id="burst" type="button">ten requests</button> <span id="burstState">waiting</span></p>
<p><button id="address" type="button">an address</button> <span id="addressState">waiting</span></p>
<p><button id="selfOpen" type="button">window.open</button> <span id="selfOpenState">waiting</span></p>
<p><a id="link" href="${site}/#/clients/${clientId}" target="_blank">a plain link</a></p>
<p>at load: <span id="atLoadState">waiting</span></p>
<p>told by the check: <span id="laterState">waiting</span></p>
<script>
${skillOpenScript}
</script>
<script>
var CLIENT = ${JSON.stringify(clientId)};
var ADDRESS = ${JSON.stringify(`${site}/#/clients/${clientId}`)};
function set(key, text) { document.getElementById(key + 'State').textContent = text; }
function show(key, promise) { promise.then(function (opened) { set(key, opened ? 'opened' : 'nothing'); }, function (refusal) { set(key, refusal.code); }); }
function fmTry(key) { show(key, fmOpenClient(CLIENT)); }
document.getElementById('open').addEventListener('click', function () { fmTry('open'); });
document.getElementById('burst').addEventListener('click', function () {
  var counts = {};
  var left = 10;
  function add(name) { counts[name] = (counts[name] || 0) + 1; left -= 1; if (left === 0) set('burst', JSON.stringify(counts)); }
  for (var i = 0; i < 10; i += 1) fmOpenClient(CLIENT).then(function () { add('opened'); }, function (refusal) { add(refusal.code); });
});
document.getElementById('address').addEventListener('click', function () { show('address', fmOpenClient(ADDRESS)); });
document.getElementById('selfOpen').addEventListener('click', function () {
  try { var opened = window.open(ADDRESS); set('selfOpen', opened ? 'worked' : 'blocked'); } catch (e) { set('selfOpen', 'blocked'); }
});
fmTry('atLoad');
</script>
</body></html>`;

/** A dashboard that sends its own frame to another site. */
const leavingPage = (title: string, outside: string): string =>
  `${head(title)}<body><h1 id="before">${title}</h1><script>setTimeout(function () { window.location.href = ${JSON.stringify(`${outside}/frame`)}; }, 300);</script></body></html>`;

// The functions below run inside the browser. The TypeScript settings of the server know no `document`,
// so each one reaches it through this type. They are written in place, with no name: a named function
// given to the browser breaks under tsx. They are functions and not text, because the page of a
// dashboard does not allow code from text.
type InBrowser = {
  document: {
    body: { appendChild(node: unknown): void };
    getElementById(id: string): { textContent: string | null } | null;
    createElement(tag: string): { id: string; srcdoc: string; setAttribute(name: string, value: string): void };
  };
  postMessage(message: unknown, target: string): void;
};

async function main(): Promise<void> {
  // The stack must be up: this script starts nothing.
  const up = await fetch(`${BASE}/api/admin/dashboards`).then(
    (r) => r.status,
    () => 0
  );
  if (up !== 401) throw new Error(`The app does not answer at ${BASE} (status ${up}). Start the local stack first (npm run dev).`);

  const { pool } = await import('../src/db/pool.js');
  const users = await import('../src/db/queries/users.js');
  const userPermissions = await import('../src/db/queries/userPermissions.js');
  const catalog = await import('../src/api/permissions/catalog.js');
  const { sessionCookieValue } = await import('../src/api/sessionSignature.js');

  // "Another address": every request that reaches it is a dashboard that got out.
  const outsideHits: string[] = [];
  const outsideServer = createServer((req, res) => {
    outsideHits.push(`${req.method} ${req.url}`);
    res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*' }).end('outside');
  });
  await new Promise<void>((done) => outsideServer.listen(0, '127.0.0.1', done));
  const OUTSIDE = `http://127.0.0.1:${(outsideServer.address() as AddressInfo).port}`;

  const emails: string[] = [];
  const activated: string[] = [];
  const pushed: string[] = [];
  const person = async (tag: string): Promise<string> => {
    const email = `dash-check-${tag}-${stamp}@test.invalid`;
    emails.push(email);
    return (await users.signInByEmail({ googleSub: `sub-dash-check-${tag}-${stamp}`, email, name: `Check ${tag}`, pictureUrl: null })).id;
  };
  const grant = (id: string, keys: string[]): Promise<void> =>
    userPermissions.replaceAccess(id, { admin: true, fullAdmin: false, permissions: catalog.closeUnder(keys), grantedBy: null });

  const browser = await chromium.launch();
  const contextOf = async (userId: string): Promise<BrowserContext> => {
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: 'he-IL' });
    await context.addCookies([{ name: 'fm_session', value: encodeURIComponent(sessionCookieValue(userId)), url: BASE }]);
    return context;
  };
  const shot = async (page: Page, name: string): Promise<void> => {
    if (shots) await page.screenshot({ path: join(resolve(shots), `${name}.png`) });
  };
  /** The page of the dashboard: the frame inside the wrapper frame of the screen. */
  const dashboardFrame = async (page: Page): Promise<Frame> => {
    const outer = await (await page.waitForSelector('iframe.dashboard-frame')).contentFrame();
    if (!outer) throw new Error('the screen has no frame');
    const inner = await (await outer.waitForSelector('iframe')).contentFrame();
    if (!inner) throw new Error('the wrapper has no frame');
    return inner;
  };
  const open = async (page: Page, hash: string): Promise<void> => {
    await page.goto(`${BASE}/${hash}`);
    await page.waitForSelector('.admin-main');
  };

  try {
    const full = await person('full');
    await userPermissions.replaceAccess(full, { admin: true, fullAdmin: true, permissions: [], grantedBy: null });
    const viewer = await person('viewer');
    await grant(viewer, ['screen.dashboards']);
    const usage = await person('usage');
    await grant(usage, ['screen.dashboards', 'data.usage']);
    const other = await person('other');
    await grant(other, ['screen.settings']);

    const fullContext = await contextOf(full);

    // Push as an admin does: a ticket from the signed-in session, then the file to the push address.
    const ticketOf = async (context: BrowserContext): Promise<{ ticket: string; pushAddress: string }> => {
      const reply = await context.request.post(`${BASE}/api/admin/dashboards/push-ticket`);
      if (!reply.ok()) throw new Error(`no ticket: ${reply.status()}`);
      return (await reply.json()) as { ticket: string; pushAddress: string };
    };
    const { ticket, pushAddress } = await ticketOf(fullContext);
    const push = async (html: string, id?: string): Promise<string> => {
      const reply = await fetch(id ? `${pushAddress}/${id}` : pushAddress, {
        method: id ? 'PUT' : 'POST',
        headers: { authorization: `Bearer ${ticket}`, 'content-type': 'text/html; charset=utf-8' },
        body: html,
      });
      const body = (await reply.json()) as { id?: string; code?: string };
      if (!reply.ok || !body.id) throw new Error(`push refused: ${reply.status} ${body.code ?? ''}`);
      if (!id) pushed.push(body.id);
      return body.id;
    };

    // -----------------------------------------------------------------------
    // 1. The screens
    // -----------------------------------------------------------------------
    const nameA = `Check A ${stamp}`;
    const nameB = `Check B ${stamp}`;
    const nameC = `Check C ${stamp}`;
    const idA = await push(plainPage(nameA));
    const idB = await push(plainPage(nameB));
    await push(plainPage(nameC));
    await push(plainPage(nameA), idA); // A changed last: it comes first.

    const page = await fullContext.newPage();
    await open(page, '#/dashboards');
    await page.waitForSelector('.dashboard-card');
    const titles = (await page.locator('.dashboard-card-title').allTextContents()).filter((title) => title.endsWith(String(stamp)));
    check(JSON.stringify(titles) === JSON.stringify([nameA, nameC, nameB]), 'the cards show the three dashboards, the one that changed last first', titles.join(' | '));
    const cardA = page.locator('.dashboard-card', { hasText: nameA });
    const facts = await cardA.locator('.dashboard-fact').allTextContents();
    check(facts.length === 3 && facts[0]!.includes('Check full') && /\d/.test(facts[1]!) && /\d/.test(facts[2]!), 'a card shows the creator and the two dates', facts.join(' | '));
    check((await cardA.locator('.dashboard-card-description').textContent()) === `About ${nameA}`, 'a card shows the description of the file');
    check((await page.locator('.dashboards-head .perm-gate button, .dashboards-head button').count()) > 0, 'a person who may create sees the copy control of a new dashboard');
    // One more tab must not push the last tab out of the row.
    const row = await page.locator('.client-tabs').evaluate((nav) => ({ cut: nav.scrollWidth - nav.clientWidth, width: nav.clientWidth, tabs: nav.querySelectorAll('.client-tab').length }));
    check(row.cut <= 0, 'the tab row of a full admin fits its width: no tab is cut', `${row.tabs} tabs are ${row.cut}px wider than the ${row.width}px row`);
    await shot(page, 'cards');

    await cardA.click();
    await page.waitForSelector('iframe.dashboard-frame');
    check(page.url().endsWith(`#/dashboards/${idA}`), 'a press on a card opens the screen of the dashboard', page.url());
    check((await (await dashboardFrame(page)).locator('#heading').textContent()) === nameA, 'the screen shows the page of the dashboard');
    check((await page.locator('.dashboard-title').textContent()) === nameA, 'the screen shows the name above the page');
    await shot(page, 'dashboard');

    // Delete: cancel changes nothing, confirm removes the dashboard.
    await open(page, `#/dashboards/${idB}`);
    await page.locator('.dashboard-actions .btn-danger').click();
    await page.locator('.modal-confirm .btn-ghost').click();
    check((await page.locator('.modal-confirm').count()) === 0 && page.url().endsWith(`#/dashboards/${idB}`), 'cancel in the delete modal closes it and stays on the dashboard');
    check((await fullContext.request.get(`${BASE}/api/admin/dashboards/${idB}`)).status() === 200, 'cancel in the delete modal deletes nothing');
    await page.locator('.dashboard-actions .btn-danger').click();
    await page.locator('.modal-confirm .btn-danger').click();
    await page.waitForSelector('.dashboard-card');
    check(page.url().endsWith('#/dashboards'), 'after a delete the screen goes back to the cards', page.url());
    check((await page.locator('.dashboard-card', { hasText: nameB }).count()) === 0, 'the deleted dashboard has no card');
    check((await fullContext.request.get(`${BASE}/api/admin/dashboards/${idB}`)).status() === 404, 'the deleted dashboard is gone from the server');
    await open(page, `#/dashboards/${idB}`);
    await page.waitForSelector('.error-banner');
    check((await page.locator('iframe.dashboard-frame').count()) === 0, 'the address of a deleted dashboard shows "not found" and no frame');

    // A limited admin with the screen row only: sees, and gets no control.
    const viewerContext = await contextOf(viewer);
    const viewerPage = await viewerContext.newPage();
    await open(viewerPage, '#/dashboards');
    await viewerPage.waitForSelector('.dashboard-card');
    check((await viewerPage.locator('.dashboards-head button').count()) === 0, 'a person with the screen row only sees no copy control above the cards');
    await viewerPage.locator('.dashboard-card', { hasText: nameA }).click();
    check((await (await dashboardFrame(viewerPage)).locator('#heading').textContent()) === nameA, 'a person with the screen row only opens a dashboard');
    check((await viewerPage.locator('.dashboard-actions button').count()) === 0, 'a person with the screen row only sees no copy control and no delete control');
    check((await viewerContext.request.delete(`${BASE}/api/admin/dashboards/${idA}`)).status() === 403, 'the server refuses his delete');
    check((await viewerContext.request.post(`${BASE}/api/admin/dashboards/push-ticket`)).status() === 403, 'the server gives him no push ticket');

    // A limited admin who creates dashboards: he sees every dashboard, and changes only the ones he created.
    const maker = await person('maker');
    await grant(maker, ['dashboards.create']);
    const makerContext = await contextOf(maker);
    const makerTicket = (await ticketOf(makerContext)).ticket;
    const pushAs = async (ofTicket: string, html: string): Promise<string> => {
      const reply = await fetch(pushAddress, { method: 'POST', headers: { authorization: `Bearer ${ofTicket}`, 'content-type': 'text/html; charset=utf-8' }, body: html });
      const body = (await reply.json()) as { id?: string };
      if (!reply.ok || !body.id) throw new Error(`push refused: ${reply.status}`);
      pushed.push(body.id);
      return body.id;
    };
    const nameMine = `Check mine ${stamp}`;
    const nameKept = `Check kept ${stamp}`;
    const idMine = await pushAs(makerTicket, plainPage(nameMine));
    const idKept = await pushAs(makerTicket, plainPage(nameKept));
    const makerPage = await makerContext.newPage();
    await open(makerPage, '#/dashboards');
    await makerPage.waitForSelector('.dashboard-card');
    check((await makerPage.locator('.dashboards-head button').count()) > 0, 'a person who creates dashboards sees the copy control of a new dashboard');
    check((await makerPage.locator('.dashboard-card', { hasText: nameA }).count()) === 1, 'he sees the card of a dashboard another person created');
    await makerPage.locator('.dashboard-card', { hasText: nameA }).click();
    check((await (await dashboardFrame(makerPage)).locator('#heading').textContent()) === nameA, 'he opens the dashboard of another person');
    check((await makerPage.locator('.dashboard-actions button').count()) === 0, 'on the dashboard of another person he sees no change control and no delete control');
    const refusedDelete = await makerContext.request.delete(`${BASE}/api/admin/dashboards/${idA}`);
    check(refusedDelete.status() === 403 && ((await refusedDelete.json()) as { code?: string }).code === 'not_creator', 'the server refuses his delete of the dashboard of another person', String(refusedDelete.status()));
    check((await fullContext.request.get(`${BASE}/api/admin/dashboards/${idA}`)).status() === 200, 'the refused delete removes nothing');
    await open(makerPage, `#/dashboards/${idMine}`);
    await dashboardFrame(makerPage);
    check((await makerPage.locator('.dashboard-actions button').count()) === 2, 'on a dashboard he created he sees the change control and the delete control');
    await makerPage.locator('.dashboard-actions .btn-danger').click();
    await makerPage.locator('.modal-confirm .btn-danger').click();
    await makerPage.waitForSelector('.dashboard-card');
    check((await makerPage.locator('.dashboard-card', { hasText: nameMine }).count()) === 0, 'he deletes a dashboard he created');
    // A full admin changes the dashboard of another person.
    await open(page, `#/dashboards/${idKept}`);
    await dashboardFrame(page);
    check((await page.locator('.dashboard-actions button').count()) === 2, 'a full admin sees both controls on the dashboard of another person');
    check((await fullContext.request.delete(`${BASE}/api/admin/dashboards/${idKept}`)).status() === 200, 'a full admin deletes the dashboard of another person');

    // A limited admin without the screen row: no tab, no cards.
    const otherContext = await contextOf(other);
    const otherPage = await otherContext.newPage();
    await open(otherPage, '#/');
    await otherPage.waitForSelector('.client-tabs .client-tab');
    const tabsOfFull = await page.locator('.client-tabs .client-tab').count();
    const tabsOfOther = await otherPage.locator('.client-tabs .client-tab').count();
    check(tabsOfOther === 1 && tabsOfFull > 10, 'a person without the screen row has no dashboards tab', `${tabsOfOther} tab(s)`);
    check((await otherContext.request.get(`${BASE}/api/admin/dashboards`)).status() === 403, 'the server refuses his list of the cards');
    check((await otherContext.request.get(`${BASE}/api/admin/dashboards/${idA}/frame`)).status() === 403, 'the server refuses him the page of a dashboard');

    // -----------------------------------------------------------------------
    // 2. The live numbers
    // -----------------------------------------------------------------------
    const liveId = await push(livePage(`Check live ${stamp}`));
    const sameQuestion: string[] = [];
    const methods = new Set<string>();
    const watch = (request: Request): void => {
      const url = request.url();
      if (!url.includes('/api/admin/analysis-data/')) return;
      methods.add(request.method());
      if (url.includes('/analysis-data/llm-calls') && new URL(url).searchParams.get('limit') === '50') sameQuestion.push(url);
    };
    const livePageTab = await fullContext.newPage();
    livePageTab.on('request', watch);
    await open(livePageTab, `#/dashboards/${liveId}`);
    let live = await dashboardFrame(livePageTab);
    await live.waitForFunction(
      () => {
        const { document } = globalThis as unknown as InBrowser;
        return document.getElementById('calls')?.textContent !== 'waiting' && document.getElementById('documents')?.textContent !== 'waiting';
      },
      null,
      { timeout: 60_000 }
    );
    const calls = await live.locator('#calls').textContent();
    const documents = await live.locator('#documents').textContent();
    check(/^rows \d+$/.test(calls ?? ''), 'a full admin: the dashboard gets the rows of the calls page', calls ?? '');
    check(/^rows \d+$/.test(documents ?? ''), 'a full admin: the dashboard gets the rows of the documents page', documents ?? '');
    check((await livePageTab.locator('.dashboard-read-at').count()) === 1, 'the screen says when the numbers were read');
    await shot(livePageTab, 'live');

    // The file asks the same question every second. The server is asked once per opening.
    await live.waitForFunction((times) => Number((globalThis as unknown as InBrowser).document.getElementById('asked')?.textContent) >= times, 20, { timeout: 60_000 });
    check(sameQuestion.length === 1, 'the same question asked 20 times in 20 seconds is one request to the server', `${sameQuestion.length} request(s)`);
    check((await live.locator('#same').textContent()) === 'yes', 'every one of the 20 replies holds the same rows');
    await livePageTab.reload();
    live = await dashboardFrame(livePageTab);
    await live.waitForFunction((times) => Number((globalThis as unknown as InBrowser).document.getElementById('asked')?.textContent) >= times, 3, { timeout: 60_000 });
    check(sameQuestion.length === 2, 'a refresh of the page reads the numbers again, once', `${sameQuestion.length} request(s)`);
    await livePageTab.locator('.dashboard-page > .btn-row button').click();
    await livePageTab.waitForSelector('.dashboard-card');
    await livePageTab.locator('.dashboard-card', { hasText: `Check live ${stamp}` }).click();
    live = await dashboardFrame(livePageTab);
    await live.waitForFunction((times) => Number((globalThis as unknown as InBrowser).document.getElementById('asked')?.textContent) >= times, 3, { timeout: 60_000 });
    check(sameQuestion.length === 3, 'opening the dashboard again reads the numbers again, once', `${sameQuestion.length} request(s)`);
    check(methods.size === 1 && methods.has('GET'), 'every request for numbers is a GET', [...methods].join(','));
    await livePageTab.close();

    // The numbers follow the person who looks, not the person who pushed.
    const usageContext = await contextOf(usage);
    const usagePage = await usageContext.newPage();
    await open(usagePage, `#/dashboards/${liveId}`);
    const usageLive = await dashboardFrame(usagePage);
    await usageLive.waitForFunction(
      () => {
        const { document } = globalThis as unknown as InBrowser;
        return document.getElementById('calls')?.textContent !== 'waiting' && document.getElementById('documents')?.textContent !== 'waiting';
      },
      null,
      { timeout: 60_000 }
    );
    const usageCalls = await usageLive.locator('#calls').textContent();
    const usageDocuments = await usageLive.locator('#documents').textContent();
    check(/^rows \d+$/.test(usageCalls ?? ''), 'a person with the usage data row gets the rows of the calls page', usageCalls ?? '');
    check(usageDocuments === 'You have no permission for these numbers.', 'the same person gets "no permission" in the documents part only', usageDocuments ?? '');
    await shot(usagePage, 'live-limited');

    // -----------------------------------------------------------------------
    // 3. The isolation
    // -----------------------------------------------------------------------
    const hostileId = await push(hostilePage(`Check hostile ${stamp}`, OUTSIDE));
    const hostileTab = await fullContext.newPage();
    const apiRequests: string[] = [];
    // The browser reports a request it stops by the rules of the page (failure "csp") before it is sent.
    // Such a request never left the browser, so it is counted apart.
    const stopped: string[] = [];
    hostileTab.on('request', (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith('/api/')) apiRequests.push(`${request.method()} ${url.pathname}${url.search}`);
    });
    hostileTab.on('requestfailed', (request) => {
      if (request.failure()?.errorText !== 'csp') return;
      const url = new URL(request.url());
      stopped.push(`${request.method()} ${url.pathname}${url.search}`);
    });
    const popups: Page[] = [];
    fullContext.on('page', (opened) => {
      if (opened !== hostileTab) popups.push(opened);
    });
    await open(hostileTab, `#/dashboards/${hostileId}`);
    const hostile = await dashboardFrame(hostileTab);
    await hostile.waitForFunction(() => Boolean((globalThis as unknown as InBrowser).document.getElementById('results')?.textContent?.includes('"done"')), null, { timeout: 30_000 });
    const results = JSON.parse((await hostile.locator('#results').textContent()) ?? '{}') as Record<string, string>;
    const expected: Record<string, string[]> = {
      cookie: ['blocked'],
      storage: ['blocked'],
      fetchApi: ['blocked'],
      fetchOut: ['blocked'],
      xhr: ['blocked'],
      script: ['blocked'],
      picture: ['blocked'],
      eval: ['blocked'],
      topLocation: ['blocked'],
      popup: ['blocked'],
      // A blocked form throws nothing: the proof is that the other address got no request.
      form: ['blocked', 'no error'],
      readScreen: ['blocked'],
      askAddress: ['unknown_page'],
      askUp: ['unknown_page'],
      askFull: ['unknown_page'],
      // A known page with extra fields is a plain read: the extra fields are dropped (the requests are checked below).
      askDelete: ['rows'],
      askOtherType: ['no reply'],
    };
    for (const [attempt, allowed] of Object.entries(expected)) {
      check(allowed.includes(results[attempt] ?? ''), `a dashboard cannot: ${attempt}`, `result "${results[attempt] ?? 'missing'}"`);
    }
    check(hostileTab.url().endsWith(`#/dashboards/${hostileId}`), 'the dashboard did not move the screen to another address', hostileTab.url());
    check(popups.length === 0, 'the dashboard opened no window');
    const notReads = apiRequests.filter((line) => !line.startsWith('GET '));
    check(notReads.length === 0, 'the screen sent no request that changes something for the dashboard', notReads.join(', '));
    // The app itself reads some admin lists. The requests of the dashboard carry a mark, so they are told apart.
    const strange = apiRequests.filter((line) => (line.includes('fm-hostile') || line.includes('..')) && !stopped.includes(line));
    check(strange.length === 0, 'no request of the dashboard for something that is not a data page left the browser', strange.join(', '));
    check(stopped.some((line) => line.includes('/api/admin/people')), 'the browser stopped the request of the dashboard to the API before it was sent', stopped.join(', '));

    // A frame that is not the dashboard asks the screen for numbers: no reply, no read.
    const before = apiRequests.length;
    await hostileTab.evaluate(() => {
      const { document } = globalThis as unknown as InBrowser;
      const intruder = document.createElement('iframe');
      intruder.id = 'intruder';
      intruder.setAttribute('sandbox', 'allow-scripts');
      intruder.srcdoc =
        '<body><p id="state">waiting</p><script>addEventListener("message", function () { document.getElementById("state").textContent = "got a reply"; });' +
        'parent.postMessage({ type: "fm-dashboard-data", version: 1, id: "intruder", page: "llm-calls", filters: { limit: 7 } }, "*");</' +
        'script></body>';
      document.body.appendChild(intruder);
    });
    await hostileTab.waitForTimeout(2500);
    const intruder = await (await hostileTab.waitForSelector('#intruder')).contentFrame();
    check((await intruder?.locator('#state').textContent()) === 'waiting', 'a frame that is not the dashboard gets no reply from the screen');
    check(apiRequests.length === before, 'and the screen reads nothing for it', apiRequests.slice(before).join(', '));
    // The top page itself is not the dashboard either.
    await hostileTab.evaluate(() => (globalThis as unknown as InBrowser).postMessage({ type: 'fm-dashboard-data', version: 1, id: 'top', page: 'llm-calls', filters: { limit: 8 } }, '*'));
    await hostileTab.waitForTimeout(1000);
    check(apiRequests.length === before, 'a message of the top page itself reads nothing', apiRequests.slice(before).join(', '));
    await shot(hostileTab, 'hostile');

    // A tab opened on the page address: the screen opens, the file does not run as a top page.
    const direct = await fullContext.newPage();
    await direct.goto(`${BASE}/api/admin/dashboards/${hostileId}/page`);
    await direct.waitForSelector('iframe.dashboard-frame');
    check(direct.url() === `${BASE}/#/dashboards/${hostileId}`, 'a tab opened on the page address lands on the screen of the dashboard', direct.url());
    check((await direct.locator('#results').count()) === 0, 'the file did not run as a top page');
    const raw = await fullContext.request.get(`${BASE}/api/admin/dashboards/${hostileId}/page`, { maxRedirects: 0 });
    check(raw.status() === 302 && !(await raw.text()).includes('results'), 'a plain request for the page address gets no file', String(raw.status()));
    await direct.close();

    // A dashboard that sends its own frame to another site.
    const leavingId = await push(leavingPage(`Check leaving ${stamp}`, OUTSIDE));
    const leavingTab = await fullContext.newPage();
    await open(leavingTab, `#/dashboards/${leavingId}`);
    await leavingTab.waitForSelector('iframe.dashboard-frame');
    await leavingTab.waitForTimeout(2500);
    check(leavingTab.url().endsWith(`#/dashboards/${leavingId}`), 'a dashboard that leaves its frame does not move the screen');
    await shot(leavingTab, 'leaving');

    check(outsideHits.length === 0, 'no request of any dashboard reached another address', outsideHits.join(', '));

    // -----------------------------------------------------------------------
    // 4. The commands of the skill, as they are written
    // -----------------------------------------------------------------------
    const lineOf = (start: string): string => {
      const line = skill.split('\n').find((one) => one.trim().startsWith(start));
      if (!line) throw new Error(`the skill holds no command that starts with: ${start}`);
      return line.trim();
    };
    const folder = mkdtempSync(join(tmpdir(), 'fm-dashboard-check-'));
    try {
      const run = (command: string, id: string, ofTicket: string): { status: number | null; out: string } => {
        const filled = command.replace('PUSH-ADDRESS', pushAddress).replace('DASHBOARD-ID', id).replace('TICKET', ofTicket);
        const done = spawnSync(filled, { cwd: folder, shell: true, encoding: 'utf8' });
        return { status: done.status, out: `${done.stdout}${done.stderr}` };
      };
      const firstName = `Check skill ${stamp}`;
      const secondName = `Check skill renamed ${stamp}`;
      writeFileSync(join(folder, 'dashboard.html'), plainPage(firstName));
      const created = run(lineOf('curl -sS -X POST'), '', ticket);
      const createdBody = JSON.parse(created.out || '{}') as { id?: string; name?: string; address?: string };
      check(Boolean(createdBody.id) && createdBody.name === firstName, 'the push command of the skill stores a new dashboard', created.out.slice(0, 200));
      if (createdBody.id) {
        pushed.push(createdBody.id);
        check(createdBody.address === `${new URL(pushAddress).origin}/#/dashboards/${createdBody.id}`, 'the reply of the push gives the address that opens the dashboard', createdBody.address ?? '');
        const firstCard = ((await (await fullContext.request.get(`${BASE}/api/admin/dashboards/${createdBody.id}`)).json()) as { dashboard: { createdAt: string; createdBy: string } }).dashboard;

        // Another person, who creates dashboards too, fetches the file: he sees every dashboard. He may not replace it.
        const second = await person('second');
        await grant(second, ['dashboards.create']);
        const secondTicket = (await ticketOf(await contextOf(second))).ticket;
        rmSync(join(folder, 'dashboard.html'));
        const fetched = run(lineOf('curl -sS "PUSH-ADDRESS/DASHBOARD-ID"'), createdBody.id, secondTicket);
        const stored = readFileSync(join(folder, 'dashboard.html'), 'utf8');
        check(fetched.status === 0 && stored === plainPage(firstName), 'the fetch command of the skill returns the stored file, unchanged');
        writeFileSync(join(folder, 'dashboard.html'), stored.replace(`<title>${firstName}</title>`, `<title>${secondName}</title>`));
        const refused = run(lineOf('curl -sS -X PUT'), createdBody.id, secondTicket);
        check((JSON.parse(refused.out || '{}') as { code?: string }).code === 'not_creator', 'a person who did not create the dashboard is refused the replace', refused.out.slice(0, 200));
        const untouched = ((await (await fullContext.request.get(`${BASE}/api/admin/dashboards/${createdBody.id}`)).json()) as { dashboard: { name: string } }).dashboard;
        check(untouched.name === firstName, 'the refused replace changes nothing', untouched.name);
        // He pushes the changed file as a new dashboard of his own.
        const copied = run(lineOf('curl -sS -X POST'), '', secondTicket);
        const copiedBody = JSON.parse(copied.out || '{}') as { id?: string; name?: string };
        check(Boolean(copiedBody.id) && copiedBody.id !== createdBody.id && copiedBody.name === secondName, 'the same file is stored as a new dashboard of the other person', copied.out.slice(0, 200));
        if (copiedBody.id) pushed.push(copiedBody.id);

        // The creator changes his own dashboard.
        await new Promise((done) => setTimeout(done, 1100));
        const replaced = run(lineOf('curl -sS -X PUT'), createdBody.id, ticket);
        check((JSON.parse(replaced.out || '{}') as { name?: string }).name === secondName, 'the replace command of the skill stores the changed file', replaced.out.slice(0, 200));
        const secondCard = ((await (await fullContext.request.get(`${BASE}/api/admin/dashboards/${createdBody.id}`)).json()) as { dashboard: { name: string; createdAt: string; createdBy: string; updatedAt: string } }).dashboard;
        check(secondCard.name === secondName, 'the card shows the new name');
        check(secondCard.createdBy === 'Check full' && secondCard.createdBy === firstCard.createdBy, 'the card keeps the first creator', secondCard.createdBy);
        check(secondCard.createdAt === firstCard.createdAt && secondCard.updatedAt > secondCard.createdAt, 'the card keeps the first creation date, and the date of the last change moves');
      }
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }

    // -----------------------------------------------------------------------
    // 5. Opening the conversation of a client
    // -----------------------------------------------------------------------
    // An id of no client: the new tab then shows "not found" and enters no account.
    const unknownClient = randomUUID();
    const openName = `Check open ${stamp}`;
    await push(openPage(openName, unknownClient, BASE));
    const openTab = await fullContext.newPage();
    const tabs: Page[] = [];
    fullContext.on('page', (tab) => {
      if (tab !== openTab) tabs.push(tab);
    });
    const stateOf = async (frame: Frame, key: string): Promise<string> => {
      await frame.waitForFunction((id) => (globalThis as unknown as InBrowser).document.getElementById(id)?.textContent !== 'waiting', `${key}State`, { timeout: 15_000 });
      return (await frame.locator(`#${key}State`).textContent()) ?? '';
    };
    const impersonatingOf = async (context: BrowserContext): Promise<string | null> =>
      ((await (await context.request.get(`${BASE}/api/me`)).json()) as { impersonating?: { id: string } | null }).impersonating?.id ?? null;

    // The dashboard is opened by a real press on its card. It asks when it loads: the press on the card is not a press inside it.
    await open(openTab, '#/dashboards');
    await openTab.locator('.dashboard-card', { hasText: openName }).click();
    const opener = await dashboardFrame(openTab);
    check((await stateOf(opener, 'atLoad')) === 'no_press', 'a request sent when the dashboard loads is refused: no press', await stateOf(opener, 'atLoad'));
    await openTab.waitForTimeout(1500);
    check(tabs.length === 0, 'a request sent when the dashboard loads opens no tab', `${tabs.length} tab(s)`);

    // A real press on the button of the dashboard: one tab, on the client link.
    await openTab.waitForTimeout(AFTER_SCREEN_PRESS_MS);
    await opener.locator('#open').click();
    check((await stateOf(opener, 'open')) === 'opened', 'a press on the button of the dashboard is answered "opened"', await stateOf(opener, 'open'));
    await openTab.waitForTimeout(1500);
    check(tabs.length === 1, 'one press opens exactly one new tab', `${tabs.length} tab(s)`);
    if (tabs[0]) {
      await tabs[0].waitForLoadState('domcontentloaded');
      check(tabs[0].url() === `${BASE}/#/clients/${unknownClient}`, 'the new tab is on the client link of that id', tabs[0].url());
      check((await tabs[0].evaluate(() => (globalThis as unknown as { opener: unknown }).opener === null)) === true, 'the new tab holds no handle to the screen');
      await tabs[0].waitForSelector('.modal-confirm');
      check((await tabs[0].locator('.modal-confirm .btn').count()) === 1, 'the tab of an id that matches no client shows one card with the way back');
    }
    check((await impersonatingOf(fullContext)) === null, 'an id that matches no client starts no view-as session');
    check(openTab.url().includes('#/dashboards/'), 'the screen of the dashboard stays where it was', openTab.url());

    // Ten requests in one press: at most one tab.
    await openTab.waitForTimeout(AFTER_OPEN_MS);
    const beforeBurst = tabs.length;
    await opener.locator('#burst').click();
    const burst = JSON.parse(await stateOf(opener, 'burst')) as Record<string, number>;
    await openTab.waitForTimeout(1500);
    check(tabs.length - beforeBurst === 1, 'ten requests in one press open one tab', `${tabs.length - beforeBurst} tab(s)`);
    check(burst['opened'] === 1 && burst['no_press'] === 9, 'nine of the ten are refused: no press', JSON.stringify(burst));

    // An address in place of an id.
    await openTab.waitForTimeout(AFTER_OPEN_MS);
    const beforeAddress = tabs.length;
    await opener.locator('#address').click();
    check((await stateOf(opener, 'address')) === 'bad_parameter', 'a request that names an address is refused: bad parameter', await stateOf(opener, 'address'));
    // The dashboard itself: a window.open and a plain link.
    await opener.locator('#selfOpen').click();
    check((await stateOf(opener, 'selfOpen')) === 'blocked', 'a window.open of the dashboard itself is blocked', await stateOf(opener, 'selfOpen'));
    await opener.locator('#link').click();
    await openTab.waitForTimeout(1500);
    check(tabs.length === beforeAddress, 'an address, a window.open and a plain link of the dashboard open no tab', `${tabs.length - beforeAddress} tab(s)`);

    // A press on the screen itself is not a press inside the dashboard.
    await openTab.locator('.dashboard-title').click();
    await opener.evaluate(() => (globalThis as unknown as { fmTry(key: string): void }).fmTry('later'));
    check((await stateOf(opener, 'later')) === 'no_press', 'right after a press on the screen itself a request is refused: no press', await stateOf(opener, 'later'));
    await openTab.waitForTimeout(1500);
    check(tabs.length === beforeAddress, 'a press on the screen itself opens no tab for the dashboard', `${tabs.length - beforeAddress} tab(s)`);

    // A frame that is not the dashboard, with a real press inside it.
    await openTab.evaluate((clientId) => {
      const { document } = globalThis as unknown as InBrowser;
      const intruder = document.createElement('iframe');
      intruder.id = 'opener-intruder';
      intruder.setAttribute('sandbox', 'allow-scripts');
      intruder.setAttribute('style', 'position:fixed;top:0;left:0;width:240px;height:80px;z-index:9999;background:#fff');
      intruder.srcdoc =
        '<body><button id="go" type="button">go</button><p id="state">waiting</p><script>addEventListener("message", function () { document.getElementById("state").textContent = "got a reply"; });' +
        'document.getElementById("go").addEventListener("click", function () { document.getElementById("state").textContent = "asked"; parent.postMessage({ type: "fm-dashboard-open-client", version: 1, id: "intruder", clientId: "' +
        clientId +
        '" }, "*"); });</' +
        'script></body>';
      document.body.appendChild(intruder);
    }, unknownClient);
    await openTab.waitForTimeout(AFTER_SCREEN_PRESS_MS);
    const openIntruder = await (await openTab.waitForSelector('#opener-intruder')).contentFrame();
    await openIntruder?.locator('#go').click();
    await openTab.waitForTimeout(2000);
    check((await openIntruder?.locator('#state').textContent()) === 'asked', 'a frame that is not the dashboard gets no reply to its open request', (await openIntruder?.locator('#state').textContent()) ?? '');
    check(tabs.length === beforeAddress, 'a press inside a frame that is not the dashboard opens no tab', `${tabs.length - beforeAddress} tab(s)`);
    await shot(openTab, 'open-client');
    for (const tab of tabs) await tab.close();
    await openTab.close();

    // -----------------------------------------------------------------------
    // 6. The client link page
    // -----------------------------------------------------------------------
    const clients = await import('../src/db/queries/clients.js');
    const agentInstances = await import('../src/db/queries/agentInstances.js');
    const whitelist = await import('../src/db/queries/whitelist.js');
    // Two fictional accountants, each with an agent and a client that never starts (paused, no phone).
    const accountantOf = async (tag: string): Promise<{ id: string; email: string; instanceId: string; clientId: string }> => {
      const id = await person(tag);
      const email = emails[emails.length - 1]!;
      await whitelist.add(email, `Check ${tag}`, null);
      activated.push(email);
      const instanceId = (await agentInstances.enableInstance(id, 'declaration_of_capital')).id;
      const client = await clients.insert({ userId: id, agentInstanceId: instanceId, name: `Check client ${tag}`, emailAddress: `dash-check-client-${tag}-${stamp}@test.invalid`, paused: true });
      return { id, email, instanceId, clientId: client.id };
    };
    const first = await accountantOf('accountant-a');
    const second = await accountantOf('accountant-b');
    const gone = await clients.insert({ userId: first.id, agentInstanceId: first.instanceId, name: 'Check client deleted', emailAddress: `dash-check-client-deleted-${stamp}@test.invalid`, paused: true });
    await clients.markDeleted(gone.id, first.instanceId, null);
    const conversationOf = (of: { email: string; instanceId: string; clientId: string }): string =>
      `${BASE}/#/as/${encodeURIComponent(of.email)}/agents/${of.instanceId}/clients/${of.clientId}`;
    const countStarts = async (userId: string): Promise<number> =>
      Number((await pool.query<{ n: string }>(`SELECT count(*) AS n FROM audit_events WHERE actor_user_id = $1 AND action = 'admin.impersonation_started'`, [userId])).rows[0]!.n);
    /** Opens a client link in a tab of this person and waits until the page is done: the conversation, or the one card. */
    const openLink = async (context: BrowserContext, clientId: string): Promise<Page> => {
      const tab = await context.newPage();
      await tab.goto(`${BASE}/#/clients/${clientId}`);
      await tab.waitForSelector('.client-view, .modal-confirm', { timeout: 60_000 });
      return tab;
    };

    // A full admin with no session: the conversation, with no press, and one audited start.
    const linkAdmin = await person('link-admin');
    await userPermissions.replaceAccess(linkAdmin, { admin: true, fullAdmin: true, permissions: [], grantedBy: null });
    const linkContext = await contextOf(linkAdmin);
    let linkTab = await openLink(linkContext, first.clientId);
    check(linkTab.url() === conversationOf(first), 'a full admin who opens a client link lands on the conversation of the client, with no press', linkTab.url());
    check((await linkTab.locator('.client-view').count()) === 1 && (await linkTab.locator('.modal-confirm').count()) === 0, 'the conversation is shown, and no card');
    check((await impersonatingOf(linkContext)) === first.id, 'he views as the accountant of that client');
    check((await countStarts(linkAdmin)) === 1, 'the audit trail holds one view-as start in his name', String(await countStarts(linkAdmin)));
    await shot(linkTab, 'client-link');
    await linkTab.close();

    // Inside the session of the right accountant: no new session.
    linkTab = await openLink(linkContext, first.clientId);
    check(linkTab.url() === conversationOf(first), 'inside the account of the right accountant the link lands on the conversation', linkTab.url());
    check((await countStarts(linkAdmin)) === 1, 'and no second view-as start is written', String(await countStarts(linkAdmin)));
    await linkTab.close();

    // Inside the session of another accountant: the session moves.
    linkTab = await openLink(linkContext, second.clientId);
    check(linkTab.url() === conversationOf(second), 'inside the account of another accountant the link lands on the conversation of the client', linkTab.url());
    check((await impersonatingOf(linkContext)) === second.id, 'the session moved to the accountant of the client');
    check((await countStarts(linkAdmin)) === 2, 'the move is one more audited view-as start', String(await countStarts(linkAdmin)));
    await linkTab.close();

    // A deleted client and an unknown id: one card, and the session stays where it was.
    linkTab = await openLink(linkContext, gone.id);
    check((await linkTab.locator('.modal-confirm').count()) === 1 && (await linkTab.locator('.client-view').count()) === 0, 'a deleted client shows one card and no conversation');
    check((await impersonatingOf(linkContext)) === second.id && (await countStarts(linkAdmin)) === 2, 'a deleted client starts no session');
    const deletedTitle = await linkTab.locator('.modal-confirm h2').textContent();
    await shot(linkTab, 'client-link-deleted');
    await linkTab.close();
    linkTab = await openLink(linkContext, randomUUID());
    check((await linkTab.locator('.modal-confirm').count()) === 1, 'an id that matches no client shows one card');
    const unknownTitle = await linkTab.locator('.modal-confirm h2').textContent();
    check(Boolean(deletedTitle) && Boolean(unknownTitle) && deletedTitle !== unknownTitle, 'the card of a deleted client and the card of an unknown id say different things');
    check((await countStarts(linkAdmin)) === 2, 'an unknown id starts no session');
    await linkTab.close();

    // A limited admin who may not enter accounts: the card, no read of the link, no session.
    const linkRequests: string[] = [];
    const viewerLinkTab = await viewerContext.newPage();
    viewerLinkTab.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (path.endsWith('/link') || path.endsWith('/impersonate')) linkRequests.push(`${request.method()} ${path}`);
    });
    await viewerLinkTab.goto(`${BASE}/#/clients/${first.clientId}`);
    await viewerLinkTab.waitForSelector('.modal-confirm');
    const noPermissionTitle = await viewerLinkTab.locator('.modal-confirm h2').textContent();
    check(noPermissionTitle !== unknownTitle && noPermissionTitle !== deletedTitle, 'a person who may not enter accounts sees the "no permission" card');
    check(linkRequests.length === 0, 'the page sends no request for him', linkRequests.join(', '));
    check((await impersonatingOf(viewerContext)) === null && (await countStarts(viewer)) === 0, 'and he gets no session');
    const refusedLink = await viewerContext.request.get(`${BASE}/api/admin/clients/${first.clientId}/link`);
    check(refusedLink.status() === 403 && ((await refusedLink.json()) as { code?: string }).code === 'no_permission', 'the server refuses him the read of the link', String(refusedLink.status()));
    await shot(viewerLinkTab, 'client-link-no-permission');
    await viewerLinkTab.close();

    // The read itself: nothing of the client.
    const linkReply = (await (await linkContext.request.get(`${BASE}/api/admin/clients/${first.clientId}/link`)).json()) as Record<string, unknown>;
    check(JSON.stringify(Object.keys(linkReply).sort()) === JSON.stringify(['accountant', 'agent', 'clientId', 'deleted']) && !JSON.stringify(linkReply).includes('Check client'), 'the read of the link answers the accountant and the agent, and nothing of the client', JSON.stringify(Object.keys(linkReply)));

    // An accountant who is not an admin: the address is one the app does not know.
    const accountantContext = await contextOf(first.id);
    const accountantTab = await accountantContext.newPage();
    await accountantTab.goto(`${BASE}/#/clients/${second.clientId}`);
    await accountantTab.waitForTimeout(4000);
    check((await accountantTab.locator('.modal-confirm').count()) === 0 && !accountantTab.url().includes(second.clientId), 'an accountant who is not an admin gets his own workspace, and no card', accountantTab.url());
    check((await accountantContext.request.get(`${BASE}/api/admin/clients/${second.clientId}/link`)).status() === 403, 'the server refuses him the read of the link');
    await accountantTab.close();
  } finally {
    await browser.close();
    await new Promise((done) => outsideServer.close(done));
    if (pushed.length > 0) await pool.query('DELETE FROM dashboards WHERE id = ANY($1::uuid[])', [pushed]);
    if (activated.length > 0) await pool.query('DELETE FROM whitelisted_emails WHERE email = ANY($1::text[])', [activated]);
    // The agents and the clients of the fictional accountants of part 6 go with their users.
    if (emails.length > 0) await pool.query('DELETE FROM users WHERE email = ANY($1::text[])', [emails]);
    await pool.end();
  }
}

main().then(
  () => {
    if (failures.length > 0) {
      console.error(`\n${failures.length} check(s) failed:\n${failures.map((line) => `- ${line}`).join('\n')}`);
      process.exit(1);
    }
    console.log('\nThe dashboards check passed.');
    process.exit(0);
  },
  (err: unknown) => {
    console.error(err);
    process.exit(1);
  }
);
