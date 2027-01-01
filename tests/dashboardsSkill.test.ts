import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DATA_PAGES, LIST_PATH } from '../src/api/analysisData/index.js';
import { MAX_LIMIT } from '../src/api/analysisData/paging.js';
import { NO_PERMISSION_ERROR } from '../src/api/permissions/access.js';
import { MAX_TITLE_LENGTH } from '../src/dashboards/readHead.js';
import { PUSH_TICKET_TTL_MS } from '../src/dashboards/pushTicket.js';
import {
  BRIDGE_CODES,
  BRIDGE_VERSION,
  DATA_REPLY,
  DATA_REQUEST,
  FILTER_NAMES,
  MAX_READS,
  OPEN_CLIENT_CODES,
  OPEN_CLIENT_REPLY,
  OPEN_CLIENT_REQUEST,
  openClientReply,
  openClientRequest,
} from '../web/src/components/admin/dashboardBridge.js';

// The skill a person gives to Claude Code so it can build a dashboard and push
// it (openspec `admin-dashboards`, "A skill teaches Claude Code to build and
// push a dashboard"). One SKILL.md in the open Agent Skills format. This test
// keeps it in step with the routes, the refusal codes and the messages of the
// screen, and keeps tickets and keys out of it.
//
// The server files are read as text: importing dashboardPush.ts would open the database.

const FOLDER = 'fiscalmind-dashboards';
const SITE = 'https://agent.fiscalmind.app';
const folderUrl = new URL(`../skills/${FOLDER}/`, import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const text = read(`../skills/${FOLDER}/SKILL.md`);
const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(text);
const field = (name: string): string | undefined => new RegExp(`^${name}: (.*)$`, 'm').exec(frontmatter?.[1] ?? '')?.[1]?.trim();
const body = frontmatter ? text.slice(frontmatter[0].length) : text;
const router = read('../src/api/router.ts');
const pushSource = read('../src/api/dashboardPush.ts');
const adminSource = read('../src/api/dashboardsAdmin.ts');

/** The script of the skill that a dashboard file holds: the first html block of the "Live numbers" section. */
export function skillScript(): string {
  const found = /```html\n<script>\n([\s\S]*?)<\/script>\n```/.exec(body);
  assert.ok(found, 'the skill holds the script of the live numbers');
  return found[1]!;
}

/** The second script of the skill: the one that asks the screen to open the conversation of a client. */
export function skillOpenScript(): string {
  const found = [...body.matchAll(/```html\n<script>\n([\s\S]*?)<\/script>\n```/g)].map((m) => m[1]!).find((block) => block.includes('function fmOpenClient('));
  assert.ok(found, 'the skill holds the script that opens the conversation of a client');
  return found;
}

/**
 * Runs the open script of the skill against a stub of the screen. `screen` is
 * what the stub does with a request of the dashboard: the reply it sends back
 * (`answer`), or nothing. `atDisk` = the file is opened from the disk, so it has no screen.
 */
function runOpenScript(options: { atDisk?: boolean } = {}) {
  const sent: unknown[] = [];
  const timers: (() => void)[] = [];
  let cleared = 0;
  const listeners = new Set<(event: { source: unknown; data: unknown }) => void>();
  const top = { postMessage: (message: unknown) => void sent.push(message) };
  const fakeWindow: Record<string, unknown> = {
    addEventListener: (_name: string, listener: (event: { source: unknown; data: unknown }) => void) => void listeners.add(listener),
    removeEventListener: (_name: string, listener: (event: { source: unknown; data: unknown }) => void) => void listeners.delete(listener),
  };
  fakeWindow.top = options.atDisk ? fakeWindow : top;
  const setTimer = (run: () => void) => timers.push(run);
  const clearTimer = () => void (cleared += 1);
  const fmOpenClient = new Function('window', 'setTimeout', 'clearTimeout', `${skillOpenScript()}\nreturn fmOpenClient;`)(fakeWindow, setTimer, clearTimer) as (clientId: unknown) => Promise<boolean>;
  return {
    fmOpenClient,
    sent,
    top,
    listening: () => listeners.size,
    cleared: () => cleared,
    /** The screen, or another window, sends a message to the dashboard. */
    deliver: (source: unknown, data: unknown) => [...listeners].forEach((listener) => listener({ source, data })),
    /** The wait of the helper ends with no answer. */
    endWait: () => timers.forEach((run) => run()),
  };
}

describe('the skill of the dashboards', () => {
  it('is one instructions file in its folder, with no script file', () => {
    assert.deepEqual(readdirSync(folderUrl), ['SKILL.md']);
    assert.ok(frontmatter, 'SKILL.md starts with a YAML frontmatter between two --- lines');
  });

  it('has a name and a description of the open format', () => {
    const name = field('name');
    assert.equal(name, FOLDER);
    assert.match(name!, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    const description = field('description');
    assert.ok(description && description.length >= 1 && description.length <= 1024, `${description?.length} characters`);
    assert.match(description!, /Use when/);
    const compatibility = field('compatibility');
    assert.ok(compatibility === undefined || (compatibility.length >= 1 && compatibility.length <= 500));
    const fields = [...(frontmatter?.[1] ?? '').matchAll(/^([a-z_-]+):/gm)].map((m) => m[1]!);
    for (const one of fields) assert.ok(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools'].includes(one), one);
  });

  it('stays short: under 500 lines', () => {
    assert.ok(text.split('\n').length < 500);
  });

  it('names only addresses the server has', () => {
    // Behind the sign-in: the ticket, the cards, and the list of the data pages.
    assert.ok(router.includes("apiRouter.post('/admin/dashboards/push-ticket', wrap(requirePermission('dashboards.create')), adminGiveDashboardPushTicket);"));
    assert.ok(body.includes("fetch('/api/admin/dashboards/push-ticket', { method: 'POST', credentials: 'include' })"));
    assert.ok(router.includes("apiRouter.get('/admin/dashboards', wrap(requirePermission('screen.dashboards')), wrap(adminListDashboards));"));
    assert.ok(body.includes(`${SITE}/api/admin/dashboards\``));
    assert.ok(router.includes(`apiRouter.get('${LIST_PATH}', wrap(requireAnyAdmin), adminListAnalysisData);`));
    assert.ok(body.includes(`${SITE}/api${LIST_PATH}\n`));
    // The screen of a dashboard, as the server and the app write it.
    assert.ok(adminSource.includes('return `/#/dashboards/${id}`;'));
    assert.ok(body.includes(`${SITE}/#/dashboards/DASHBOARD-ID`));
    // Every `/api/...` path of the skill is one of these.
    const paths = [...new Set([...body.matchAll(/\/api\/[A-Za-z/-]+/g)].map((m) => m[0]))].sort();
    assert.deepEqual(paths, ['/api/admin/analysis-data', '/api/admin/dashboards', '/api/admin/dashboards/push-ticket']);
  });

  it('sends the file as the push routes take it', () => {
    // The three push routes, and the reply fields the skill reads.
    for (const route of ["dashboardPushRouter.post('/', requirePushTicket('dashboards.create')", "dashboardPushRouter.put('/:id', requirePushTicket('dashboards.create')", "dashboardPushRouter.get('/:id', requirePushTicket('dashboards.create')"]) {
      assert.ok(pushSource.includes(route), route);
    }
    assert.ok(body.includes('curl -sS -X POST "PUSH-ADDRESS" -H "Authorization: Bearer TICKET" -H "Content-Type: text/html; charset=utf-8" --data-binary "@dashboard.html"'));
    assert.ok(body.includes('curl -sS -X PUT "PUSH-ADDRESS/DASHBOARD-ID" -H "Authorization: Bearer TICKET" -H "Content-Type: text/html; charset=utf-8" --data-binary "@dashboard.html"'));
    assert.ok(body.includes('curl -sS "PUSH-ADDRESS/DASHBOARD-ID" -H "Authorization: Bearer TICKET" -o dashboard.html'));
    assert.ok(pushSource.includes("express.text({ type: 'text/html'"));
    assert.ok(adminSource.includes('res.json({ ticket, expiresAt: new Date(expiresAt).toISOString(), pushAddress:'));
    for (const word of ['`ticket`', '`expiresAt`', '`pushAddress`', '`id`', '`name`', '`address`']) assert.ok(body.includes(word), word);
    assert.ok(pushSource.includes('return { id: row.id, name: row.name, address:'));
  });

  it('names the limits the server has', () => {
    assert.equal(PUSH_TICKET_TTL_MS, 10 * 60 * 1000);
    assert.ok(body.includes('10 minutes'));
    assert.equal(MAX_TITLE_LENGTH, 120);
    assert.ok(body.includes('1 to 120 characters'));
    assert.ok(pushSource.includes('export const MAX_DASHBOARD_BYTES = 2 * 1024 * 1024;'));
    assert.ok(body.includes('At most 2 MB'));
    assert.ok(body.includes(`up to ${MAX_LIMIT}`));
    assert.ok(body.includes(`more than ${MAX_READS} times`));
  });

  it('names every refusal code of the push routes and of the screen, and no other', () => {
    const pushCodes = [...pushSource.slice(pushSource.indexOf('export const PUSH_REFUSALS'), pushSource.indexOf('} as const;')).matchAll(/^\s{2}([a-z_]+): \{ status: (\d+)/gm)].map((m) => ({ code: m[1]!, status: m[2]! }));
    assert.deepEqual(pushCodes.map((c) => c.code).sort(), ['bad_ticket', 'no_title', 'not_creator', 'not_found', 'not_html', 'too_large']);
    for (const { code, status } of pushCodes) assert.ok(new RegExp(`Status \`${status}\` with code \`${code}\``).test(body), `${status} ${code}`);
    assert.ok(body.includes(`Status \`403\` with code \`${NO_PERMISSION_ERROR.code}\``));

    const named = new Set([...body.matchAll(/`([a-z]+_[a-z_]+)`/g)].map((m) => m[1]!));
    const known = new Set<string>([...pushCodes.map((c) => c.code), ...BRIDGE_CODES, ...OPEN_CLIENT_CODES]);
    for (const code of named) assert.ok(known.has(code), `the skill names the code ${code}, which nothing sends`);
    // `failed` has no underscore, so each code of the screen is looked for by its own name.
    for (const code of BRIDGE_CODES) assert.ok(body.includes(`\`${code}\``), `the skill does not say what ${code} means`);
    for (const code of OPEN_CLIENT_CODES) assert.ok(body.includes(`For the code \`${code}\``) || body.includes(`For \`${code}\``), `the skill does not say what ${code} means for an open request`);
  });

  it('says that a person changes only a dashboard he created, and offers a copy for the dashboard of another person', () => {
    // The card reply tells who may change a dashboard, and the skill reads it there.
    assert.ok(adminSource.includes('    canChange,\n'));
    assert.ok(body.includes('`canChange`'));
    assert.match(body, /A user changes only a dashboard he created/);
    assert.match(body, /only its creator and the owner of the platform can change it/);
    assert.match(body, /as a new dashboard of his own/);
    assert.match(body, /only after he agrees/);
    // The refusal sends the same text as the delete route, written once.
    assert.ok(pushSource.includes('not_creator: { status: 403, error: NOT_CREATOR_ERROR.error },'));
    assert.ok(adminSource.includes("code: 'not_creator',"));
    // No word of the two permissions that are gone.
    assert.equal(/permission to edit|dashboards\.edit|dashboards\.delete/.test(text), false);
  });

  it('holds the script of the live numbers, and it speaks the messages of the screen', () => {
    const script = skillScript();
    assert.ok(script.includes(`type: '${DATA_REQUEST}', version: ${BRIDGE_VERSION}, id: id, page: page, filters: filters || {}`));
    assert.ok(script.includes(`reply.type !== '${DATA_REPLY}'`));
    assert.ok(script.includes('event.source !== window.top'), 'the dashboard reads a reply of its screen only');
    assert.ok(script.includes('window.top.postMessage('));
    for (const part of ['reply.ok', 'reply.rows', 'reply.next', 'reply.code', 'reply.parameter', 'window.FM_SAMPLE_ROWS']) assert.ok(script.includes(part), part);
    // The script itself keeps the rules of a dashboard file: no network, no eval, no timer.
    for (const banned of [/\bfetch\(/, /XMLHttpRequest/, /\beval\(/, /new Function/, /setInterval/, /setTimeout/, /localStorage/, /document\.cookie/]) assert.equal(banned.test(script), false, String(banned));
    // It parses as JavaScript.
    assert.doesNotThrow(() => new Function(script));
  });

  it('holds the script that opens the conversation of a client, and it speaks the messages of the screen', () => {
    const script = skillOpenScript();
    assert.notEqual(script, skillScript());
    assert.ok(body.indexOf('function fmOpenClient(') > body.indexOf('function fmAllRows('), 'the open script comes after the script of the live numbers');
    assert.ok(script.includes(`type: '${OPEN_CLIENT_REQUEST}', version: ${BRIDGE_VERSION}, id: id, clientId: clientId`));
    assert.ok(script.includes(`reply.type !== '${OPEN_CLIENT_REPLY}'`));
    assert.ok(script.includes('event.source !== window.top'), 'the dashboard reads a reply of its screen only');
    // It opens nothing itself and reads nothing: the screen opens the tab.
    for (const banned of [/\bfetch\(/, /XMLHttpRequest/, /\beval\(/, /new Function/, /setInterval/, /localStorage/, /document\.cookie/, /window\.open/, /location/, /href/]) assert.equal(banned.test(script), false, String(banned));
    // One timer: the wait for the answer. It sends nothing again.
    assert.equal([...script.matchAll(/setTimeout/g)].length, 1);
    assert.equal([...script.matchAll(/postMessage\(/g)].length, 1);
    assert.doesNotThrow(() => new Function(script));
  });

  it('sends a request the screen takes, and gives the answer of the screen', async () => {
    const clientId = ['3fc3a3c6', '0c0b', '4721', 'ba3b', '45126f978a9d'].join('-');
    // The screen opened the tab.
    const opened = runOpenScript();
    const first = opened.fmOpenClient(clientId);
    assert.equal(opened.sent.length, 1);
    const asked = openClientRequest(opened.sent[0]);
    assert.ok(asked && 'clientId' in asked, 'the screen takes the request of the skill');
    assert.equal(asked.clientId, clientId);
    // A message of another window, and a reply to another request, are not the answer.
    opened.deliver({}, openClientReply(asked.id, { ok: true }));
    opened.deliver(opened.top, openClientReply('another', { ok: true }));
    assert.equal(opened.listening(), 1);
    opened.deliver(opened.top, openClientReply(asked.id, { ok: true }));
    assert.equal(await first, true);
    assert.equal(opened.listening(), 0);
    assert.equal(opened.cleared(), 1);

    // The screen refused: the code reaches the dashboard.
    for (const code of OPEN_CLIENT_CODES) {
      const refused = runOpenScript();
      const pending = refused.fmOpenClient(code === 'bad_parameter' ? 'not-an-id' : clientId);
      const request = refused.sent[0] as { id: string };
      refused.deliver(refused.top, openClientReply(request.id, { ok: false, code }));
      await assert.rejects(pending, (refusal: { code: string }) => refusal.code === code);
    }
  });

  it('gives up when the screen does not answer, and does nothing when the file is opened from the disk', async () => {
    const silent = runOpenScript();
    const pending = silent.fmOpenClient('any');
    silent.endWait();
    await assert.rejects(pending, (refusal: { code: string }) => refusal.code === 'failed');
    assert.equal(silent.listening(), 0);
    // A late answer changes nothing, and the wait ends once.
    silent.endWait();

    const atDisk = runOpenScript({ atDisk: true });
    assert.equal(await atDisk.fmOpenClient('any'), false);
    assert.equal(atDisk.sent.length, 0);
    assert.equal(atDisk.listening(), 0);
  });

  it('tells the rules of a list of clients', () => {
    for (const rule of [
      /Client ids only/,
      /A real `<button>` per row/,
      /Call the helper directly in the click handler/,
      /a link inside a dashboard opens nothing/,
      /only right after a press inside the dashboard/,
      /not even whether the client exists/,
      /Opened from the disk, the helper opens nothing/,
    ]) {
      assert.match(body, rule);
    }
  });

  it('names the filters the screen passes on, and no data page and no column', () => {
    for (const filter of FILTER_NAMES) assert.ok(body.includes(`\`${filter}\``), filter);
    for (const page of DATA_PAGES) assert.equal(new RegExp(`['"\`/]${page.name}['"\`]`).test(body), false, `the skill names the data page ${page.name}`);
    assert.ok(body.includes("'PAGE-NAME-FROM-THE-LIST'"));
    const named = new Set<string>(['accountantId', 'agentInstanceId', 'clientId', 'isTest', 'deletedAt', 'timeColumn', 'rowIs', 'expiresAt', 'pushAddress']);
    const columns = new Set(DATA_PAGES.flatMap((page) => page.columns.map((column) => column.name)).filter((name) => /[A-Z]/.test(name) && !named.has(name)));
    assert.ok(columns.size > 50);
    for (const column of columns) assert.equal(new RegExp(`\\b${column}\\b`).test(body), false, `the skill names the column ${column}`);
  });

  it('tells the rules of a dashboard file, of live numbers and of personal data', () => {
    for (const rule of [
      /Everything is inside the file/,
      /No network/,
      /No `eval`/,
      /The `<title>` is the name of the dashboard/,
      /Read once, when the dashboard loads/,
      /Set no timer/,
      /You have no permission for these numbers\./,
      /Never guess the name of a data page or of a column/,
      /No personal data/,
      /Never write into the file a name, a phone number, an email address, an ID number, the text of a message or the name of a file/,
      /Tell the user the `address`/,
      /never ask for one/,
      /Change only dashboards/,
    ]) {
      assert.match(body, rule);
    }
  });

  it('holds nothing that looks like a ticket, a key, a password, an address of a person or an id of a row', () => {
    assert.equal(/dp1\.[^\s<]/.test(text), false, 'a push ticket');
    assert.equal(/sk-[A-Za-z0-9_-]{8,}/.test(text), false, 'an API key');
    // The only bearer value is the placeholder of the commands.
    assert.deepEqual([...new Set([...text.matchAll(/Bearer\s+(\S+)/g)].map((m) => m[1]!))], ['TICKET"']);
    assert.equal(/(password|secret|api[_-]?key|cookie)\s*[:=]\s*\S+/i.test(text), false, 'a credential');
    const noAddresses = text.replace(/https?:\/\/\S+/g, '').replace(/\/api\/[A-Za-z/-]+/g, '');
    assert.equal(/[A-Za-z0-9+/_=-]{40,}/.test(noAddresses), false, 'a long opaque value');
    assert.equal(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(text.replace('"@dashboard.html"', '')), false, 'an email address');
    assert.equal(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(text), false, 'an id of a row');
    assert.equal(/[\u0590-\u05FF]/.test(text), false, 'the instructions are English');
  });
});
