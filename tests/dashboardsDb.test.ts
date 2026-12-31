/**
 * The dashboards of the admin panel against a real database (openspec
 * `admin-dashboards`): the stored rows, who may read, push, replace and delete
 * (a person changes only the dashboard he created; a full admin changes every
 * one), the push ticket, the refusals, the headers that isolate the page, and
 * the audit rows. Runs only through `npm run test:db` (or with DB_TESTS=1) against
 * the local stack's DATABASE_URL with migrations 120 and 121 applied. Not part of
 * `npm test`, which never opens a database.
 *
 * The requests go over real HTTP to a small app that mounts the push router as
 * router.ts does, and the admin routes behind `requireAuth` and the same guard
 * router.ts gives each one (the first test reads router.ts and fails when a
 * guard there differs). Mounting the real router would load every agent and
 * open the queues.
 *
 * Every person it creates has a unique @test.invalid address and is deleted at
 * the end, with the dashboards it stored. Its audit rows stay: `audit_events`
 * is append-only.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

const MARKER = 'MARKER-ONLY-IN-THE-HTML-9f3a';
const page = (title: string, extra = ''): string =>
  `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title>${extra}</head><body><h1>${title}</h1><p>${MARKER}</p><script>document.body.dataset.ran = '1';</script></body></html>`;

interface Reply {
  status: number;
  headers: Headers;
  text: string;
  json: Record<string, unknown> | null;
}

describe('the dashboards (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let users: typeof import('../src/db/queries/users.js');
  let userPermissions: typeof import('../src/db/queries/userPermissions.js');
  let queries: typeof import('../src/db/queries/dashboards.js');
  let auth: typeof import('../src/api/auth.js');
  let catalog: typeof import('../src/api/permissions/catalog.js');
  let tickets: typeof import('../src/dashboards/pushTicket.js');
  let admin: typeof import('../src/api/dashboardsAdmin.js');
  let server: Server;
  let base: string;

  const stamp = Date.now();
  const emails: string[] = [];
  const stored: string[] = [];
  let full: string;
  let viewer: string;
  let creator: string;
  /** Another limited admin who creates dashboards: he never changes the ones of `creator`. */
  let second: string;
  /** A limited admin who holds the two rows that are gone from the list (`dashboards.edit`, `dashboards.delete`) and no create row. */
  let stale: string;
  let plain: string;

  const person = async (tag: string): Promise<string> => {
    const email = `dash-${tag}-${stamp}@test.invalid`;
    emails.push(email);
    return (await users.signInByEmail({ googleSub: `sub-dash-${tag}-${stamp}`, email, name: `Dash ${tag}`, pictureUrl: null })).id;
  };
  const grant = (id: string, keys: string[]): Promise<void> =>
    userPermissions.replaceAccess(id, { admin: true, fullAdmin: false, permissions: catalog.closeUnder(keys), grantedBy: null });

  const send = async (method: string, path: string, init: { cookieOf?: string; ticket?: string | null; html?: string; headers?: Record<string, string> } = {}): Promise<Reply> => {
    const headers: Record<string, string> = { ...init.headers };
    if (init.cookieOf) headers['cookie'] = `fm_session=${encodeURIComponent(auth.sessionCookieValue(init.cookieOf))}`;
    if (init.ticket) headers['authorization'] = `Bearer ${init.ticket}`;
    if (init.html !== undefined && !headers['content-type']) headers['content-type'] = 'text/html; charset=utf-8';
    const response = await fetch(`${base}${path}`, { method, headers, body: init.html, redirect: 'manual' });
    const text = await response.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = null;
    }
    return { status: response.status, headers: response.headers, text, json };
  };
  const ticketOf = async (userId: string): Promise<string> => {
    const reply = await send('POST', '/api/admin/dashboards/push-ticket', { cookieOf: userId });
    assert.equal(reply.status, 200, reply.text);
    return reply.json!['ticket'] as string;
  };
  /** Pushes a new dashboard as this person and returns its id. */
  const push = async (userId: string, title: string): Promise<string> => {
    const reply = await send('POST', '/api/dashboard-push', { ticket: await ticketOf(userId), html: page(title) });
    assert.equal(reply.status, 201, reply.text);
    stored.push(reply.json!['id'] as string);
    return reply.json!['id'] as string;
  };
  const countRows = async (): Promise<number> => Number((await pool.query('SELECT count(*) AS n FROM dashboards WHERE id = ANY($1)', [stored])).rows[0].n);
  const auditOf = async (userId: string, action: string): Promise<{ target_id: string; severity: string; detail: Record<string, unknown> }[]> => {
    // The audit row is written after the reply, on its own.
    await new Promise((resolve) => setTimeout(resolve, 400));
    return (await pool.query('SELECT target_id, severity, detail FROM audit_events WHERE actor_user_id = $1 AND action = $2 ORDER BY occurred_at', [userId, action])).rows;
  };

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    users = await import('../src/db/queries/users.js');
    userPermissions = await import('../src/db/queries/userPermissions.js');
    queries = await import('../src/db/queries/dashboards.js');
    auth = await import('../src/api/auth.js');
    catalog = await import('../src/api/permissions/catalog.js');
    tickets = await import('../src/dashboards/pushTicket.js');
    admin = await import('../src/api/dashboardsAdmin.js');
    const { default: express } = await import('express');
    const { requirePermission } = await import('../src/api/requireAdmin.js');
    const { dashboardPushRouter } = await import('../src/api/dashboardPush.js');

    full = await person('full');
    viewer = await person('viewer');
    creator = await person('creator');
    second = await person('second');
    stale = await person('stale');
    plain = await person('plain');
    await userPermissions.replaceAccess(full, { admin: true, fullAdmin: true, permissions: [], grantedBy: null });
    await grant(viewer, ['screen.dashboards']);
    await grant(creator, ['dashboards.create']);
    await grant(second, ['dashboards.create']);
    await grant(stale, ['screen.dashboards']);
    // Rows of the keys the list no longer holds, as a database that was not cleaned would have them.
    await pool.query("INSERT INTO user_permissions (user_id, permission) VALUES ($1, 'dashboards.edit'), ($1, 'dashboards.delete')", [stale]);

    // The same order as src/webhook/app.ts and router.ts: the JSON reader, the push router before requireAuth, then the admin routes.
    const app = express();
    app.use(express.json());
    const api = express.Router();
    api.use('/dashboard-push', dashboardPushRouter);
    api.use(auth.requireAuth);
    api.get('/admin/dashboards', requirePermission('screen.dashboards'), admin.adminListDashboards);
    api.post('/admin/dashboards/push-ticket', requirePermission('dashboards.create'), admin.adminGiveDashboardPushTicket);
    api.get('/admin/dashboards/:id', requirePermission('screen.dashboards'), admin.adminGetDashboard);
    api.get('/admin/dashboards/:id/frame', requirePermission('screen.dashboards'), admin.adminServeDashboardFrame);
    api.get('/admin/dashboards/:id/page', requirePermission('screen.dashboards'), admin.adminServeDashboardPage);
    api.delete('/admin/dashboards/:id', requirePermission('dashboards.create'), admin.adminDeleteDashboard);
    // Any other admin route: it is here to show that a push ticket does not open it.
    api.get('/admin/people', requirePermission('screen.permissions'), (_req, res) => void res.json({ people: [] }));
    app.use('/api', api);
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    await new Promise((resolve) => server.close(resolve));
    await pool.query('DELETE FROM dashboards WHERE id = ANY($1)', [stored]);
    await pool.query('DELETE FROM users WHERE lower(email) = ANY($1)', [emails.map((e) => e.toLowerCase())]);
    await pool.end();
  });

  test('router.ts gives each dashboard route the guard this test mounts it with', () => {
    const source = readFileSync(new URL('../src/api/router.ts', import.meta.url), 'utf8');
    for (const line of [
      "apiRouter.get('/admin/dashboards', wrap(requirePermission('screen.dashboards')), wrap(adminListDashboards));",
      "apiRouter.post('/admin/dashboards/push-ticket', wrap(requirePermission('dashboards.create')), adminGiveDashboardPushTicket);",
      "apiRouter.get('/admin/dashboards/:id', wrap(requirePermission('screen.dashboards')), wrap(adminGetDashboard));",
      "apiRouter.get('/admin/dashboards/:id/frame', wrap(requirePermission('screen.dashboards')), adminServeDashboardFrame);",
      "apiRouter.get('/admin/dashboards/:id/page', wrap(requirePermission('screen.dashboards')), wrap(adminServeDashboardPage));",
      "apiRouter.delete('/admin/dashboards/:id', wrap(requirePermission('dashboards.create')), wrap(adminDeleteDashboard));",
    ]) {
      assert.ok(source.includes(line), line);
    }
    // The push router is mounted before the sign-in gate: its guard is the ticket.
    assert.ok(source.indexOf("apiRouter.use('/dashboard-push', dashboardPushRouter);") > 0);
    assert.ok(source.indexOf("apiRouter.use('/dashboard-push', dashboardPushRouter);") < source.indexOf('apiRouter.use(requireAuth);'));
  });

  test('the rows: create, list without the file, replace keeps the creator, delete', async () => {
    const file = { name: 'Rows A', description: 'first', html: page('Rows A'), sizeBytes: 10 };
    const made = await queries.createDashboard(file, { userId: creator, label: 'The Creator' });
    stored.push(made.id);
    assert.equal(made.created_by_label, 'The Creator');

    const listed = (await queries.listDashboards()).find((row) => row.id === made.id)!;
    assert.deepEqual(Object.keys(listed).sort(), ['created_at', 'created_by', 'created_by_label', 'description', 'id', 'name', 'size_bytes', 'updated_at']);
    assert.equal(await queries.getDashboardHtml(made.id), file.html);

    await new Promise((resolve) => setTimeout(resolve, 20));
    const replaced = (await queries.replaceDashboard(made.id, { name: 'Rows B', description: null, html: page('Rows B'), sizeBytes: 11 }, full))!;
    assert.deepEqual([replaced.name, replaced.description, replaced.created_by, replaced.created_by_label], ['Rows B', null, creator, 'The Creator']);
    assert.equal(replaced.created_at.getTime(), made.created_at.getTime());
    assert.ok(replaced.updated_at.getTime() > made.updated_at.getTime());
    assert.equal(await queries.replaceDashboard('00000000-0000-4000-8000-000000000000', file, full), null);

    assert.equal((await queries.deleteDashboard(made.id))?.id, made.id);
    assert.equal(await queries.getDashboard(made.id), null);
    assert.equal(await queries.deleteDashboard(made.id), null);
  });

  test('the card still names its creator after his account is removed', async () => {
    const email = `dash-gone-${stamp}@test.invalid`;
    emails.push(email);
    const gone = (await users.signInByEmail({ googleSub: `sub-dash-gone-${stamp}`, email, name: 'Gone Person', pictureUrl: null })).id;
    const made = await queries.createDashboard({ name: 'Orphan', description: null, html: page('Orphan'), sizeBytes: 5 }, { userId: gone, label: 'Gone Person' });
    stored.push(made.id);
    await pool.query('DELETE FROM users WHERE id = $1', [gone]);
    const card = (await queries.getDashboard(made.id))!;
    assert.deepEqual([card.created_by, card.created_by_label], [null, 'Gone Person']);
  });

  test('a push stores a dashboard named by its title, with the pusher as its creator', async () => {
    const reply = await send('POST', '/api/dashboard-push', {
      ticket: await ticketOf(creator),
      html: page('Cost per accountant', '<meta name="description" content="The cost of each accountant per day">'),
    });
    assert.equal(reply.status, 201, reply.text);
    const id = reply.json!['id'] as string;
    stored.push(id);
    assert.equal(reply.json!['name'], 'Cost per accountant');
    assert.ok((reply.json!['address'] as string).endsWith(`/#/dashboards/${id}`));

    const list = await send('GET', '/api/admin/dashboards', { cookieOf: viewer });
    assert.equal(list.status, 200);
    const card = (list.json!['dashboards'] as Record<string, unknown>[]).find((c) => c['id'] === id)!;
    assert.deepEqual([card['name'], card['description'], card['createdBy']], ['Cost per accountant', 'The cost of each accountant per day', 'Dash creator']);
    assert.ok(card['createdAt'] && card['updatedAt']);
    // The list never carries a file.
    assert.ok(!list.text.includes(MARKER) && !('html' in card));

    const one = await send('GET', `/api/admin/dashboards/${id}`, { cookieOf: viewer });
    assert.equal((one.json!['dashboard'] as Record<string, unknown>)['name'], 'Cost per accountant');
    assert.ok(!one.text.includes(MARKER));
  });

  test('the list shows the dashboard that changed last first', async () => {
    const first = await push(creator, 'Order first');
    const second = await push(creator, 'Order second');
    await send('PUT', `/api/dashboard-push/${first}`, { ticket: await ticketOf(creator), html: page('Order first, changed') });
    const ids = ((await send('GET', '/api/admin/dashboards', { cookieOf: full })).json!['dashboards'] as { id: string }[]).map((c) => c.id);
    assert.ok(ids.indexOf(first) < ids.indexOf(second));
  });

  test('a replace changes the file, the name and the date, and keeps the creator; a fetch returns the file as it was pushed', async () => {
    const id = await push(creator, 'Before');
    const before = ((await send('GET', `/api/admin/dashboards/${id}`, { cookieOf: viewer })).json!['dashboard'] as Record<string, string>);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const html = page('After, December', '<meta name="description" content="new">');
    const replaced = await send('PUT', `/api/dashboard-push/${id}`, { ticket: await ticketOf(creator), html });
    assert.equal(replaced.status, 200, replaced.text);
    assert.equal(replaced.json!['name'], 'After, December');

    const now = ((await send('GET', `/api/admin/dashboards/${id}`, { cookieOf: viewer })).json!['dashboard'] as Record<string, string>);
    assert.deepEqual([now['name'], now['createdBy'], now['createdAt']], ['After, December', 'Dash creator', before['createdAt']]);
    assert.ok(new Date(now['updatedAt']!).getTime() > new Date(before['updatedAt']!).getTime());

    const fetched = await send('GET', `/api/dashboard-push/${id}`, { ticket: await ticketOf(creator) });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.text, html);
    assert.match(fetched.headers.get('content-disposition') ?? '', /^attachment/);
  });

  test('who may read: the screen row opens the cards and the page, nothing else does', async () => {
    const id = await push(creator, 'Readable');
    for (const path of ['/api/admin/dashboards', `/api/admin/dashboards/${id}`, `/api/admin/dashboards/${id}/frame`, `/api/admin/dashboards/${id}/page`]) {
      const frame = { 'sec-fetch-dest': 'iframe' };
      assert.equal((await send('GET', path, { cookieOf: viewer, headers: frame })).status, 200, path);
      assert.equal((await send('GET', path, { cookieOf: full, headers: frame })).status, 200, path);
      assert.equal((await send('GET', path, { cookieOf: plain, headers: frame })).status, 403, path);
      assert.equal((await send('GET', path, { headers: frame })).status, 401, path);
    }
    // A limited admin who holds another screen only.
    const other = await person('other-screen');
    await grant(other, ['screen.usage']);
    const refused = await send('GET', '/api/admin/dashboards', { cookieOf: other });
    assert.deepEqual([refused.status, refused.json!['code']], [403, 'no_permission']);
    assert.equal((await send('GET', '/api/admin/dashboards/not-an-id', { cookieOf: viewer })).status, 404);
    assert.equal((await send('GET', '/api/admin/dashboards/00000000-0000-4000-8000-000000000000', { cookieOf: viewer })).status, 404);
  });

  test('the page is served to a frame only, sandboxed, with no network', async () => {
    const id = await push(creator, 'Isolated');
    const framed = await send('GET', `/api/admin/dashboards/${id}/page`, { cookieOf: viewer, headers: { 'sec-fetch-dest': 'iframe' } });
    assert.equal(framed.status, 200);
    assert.ok(framed.text.includes(MARKER));
    assert.equal(
      framed.headers.get('content-security-policy'),
      "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'; frame-ancestors 'self'",
    );
    assert.equal(framed.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(framed.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(framed.headers.get('cache-control'), 'private, no-store');
    assert.match(framed.headers.get('content-type') ?? '', /^text\/html/);

    // A tab opened on the address, or a script that fetches it: sent to the screen, and the file is not in the reply.
    for (const dest of ['document', 'empty', undefined]) {
      const direct = await send('GET', `/api/admin/dashboards/${id}/page`, { cookieOf: viewer, headers: dest ? { 'sec-fetch-dest': dest } : {} });
      assert.equal(direct.status, 302, String(dest));
      assert.equal(direct.headers.get('location'), `/#/dashboards/${id}`);
      assert.ok(!direct.text.includes(MARKER));
    }
  });

  test('the wrapper page holds one sandboxed frame on the page and no script', async () => {
    const id = await push(creator, 'Wrapped');
    const wrapper = await send('GET', `/api/admin/dashboards/${id}/frame`, { cookieOf: viewer });
    assert.equal(wrapper.status, 200);
    assert.equal(wrapper.headers.get('content-security-policy'), "default-src 'none'; frame-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'");
    assert.equal(wrapper.headers.get('x-content-type-options'), 'nosniff');
    assert.equal((wrapper.text.match(/<iframe\b/g) ?? []).length, 1);
    assert.ok(wrapper.text.includes('<iframe sandbox="allow-scripts" src="page"'));
    assert.ok(!/<script\b/i.test(wrapper.text) && !/\son[a-z]+\s*=/i.test(wrapper.text));
    assert.ok(!wrapper.text.includes(MARKER) && !wrapper.text.includes('Wrapped'));
  });

  test('a push ticket is given only with the create row, or to a full admin', async () => {
    for (const id of [creator, second, full]) {
      const reply = await send('POST', '/api/admin/dashboards/push-ticket', { cookieOf: id });
      assert.equal(reply.status, 200);
      assert.equal(tickets.readPushTicket(reply.json!['ticket'] as string), id);
      assert.ok((reply.json!['pushAddress'] as string).endsWith('/api/dashboard-push'));
      assert.ok(new Date(reply.json!['expiresAt'] as string).getTime() > Date.now());
    }
    // `stale` holds only the two rows that are gone from the list: they give him nothing.
    for (const id of [viewer, stale, plain]) {
      const reply = await send('POST', '/api/admin/dashboards/push-ticket', { cookieOf: id });
      assert.equal(reply.status, 403);
      assert.ok(!('ticket' in (reply.json ?? {})));
    }
  });

  const cardFor = async (userId: string, id: string): Promise<Record<string, unknown>> =>
    (await send('GET', `/api/admin/dashboards/${id}`, { cookieOf: userId })).json!['dashboard'] as Record<string, unknown>;

  test('a person changes only the dashboard he created', async () => {
    const id = await push(creator, 'Guarded');
    const rows = await countRows();
    // Another person who creates dashboards: no replace and no delete of this one.
    const secondTicket = await ticketOf(second);
    for (const reply of [
      await send('PUT', `/api/dashboard-push/${id}`, { ticket: secondTicket, html: page('Stolen') }),
      await send('DELETE', `/api/admin/dashboards/${id}`, { cookieOf: second }),
    ]) {
      assert.deepEqual([reply.status, reply.json!['code']], [403, 'not_creator']);
    }
    // No create row: refused before the dashboard is looked at. The two rows that are gone from the list give nothing.
    for (const userId of [viewer, stale]) {
      const reply = await send('DELETE', `/api/admin/dashboards/${id}`, { cookieOf: userId });
      assert.deepEqual([reply.status, reply.json!['code']], [403, 'no_permission']);
    }
    assert.equal(await countRows(), rows);
    assert.equal(await queries.getDashboardHtml(id), page('Guarded'));

    // The card tells each viewer whether he may change it; the list says the same.
    for (const [userId, expected] of [[creator, true], [second, false], [viewer, false], [stale, false], [full, true]] as const) {
      assert.equal((await cardFor(userId, id))['canChange'], expected, userId);
      const listed = ((await send('GET', '/api/admin/dashboards', { cookieOf: userId })).json!['dashboards'] as Record<string, unknown>[]).find((c) => c['id'] === id)!;
      assert.equal(listed['canChange'], expected, userId);
    }

    // The creator replaces and deletes his own.
    assert.equal((await send('PUT', `/api/dashboard-push/${id}`, { ticket: await ticketOf(creator), html: page('Guarded, changed') })).status, 200);
    assert.equal((await send('DELETE', `/api/admin/dashboards/${id}`, { cookieOf: creator })).status, 200);
    assert.equal(await queries.getDashboard(id), null);
  });

  test('a full admin replaces and deletes the dashboard of another person, and the creator stays', async () => {
    const id = await push(creator, 'Of the creator');
    const replaced = await send('PUT', `/api/dashboard-push/${id}`, { ticket: await ticketOf(full), html: page('Fixed by the owner') });
    assert.equal(replaced.status, 200, replaced.text);
    const card = await cardFor(creator, id);
    assert.deepEqual([card['name'], card['createdBy'], card['canChange']], ['Fixed by the owner', 'Dash creator', true]);
    // The creator still changes it after the full admin did.
    assert.equal((await send('PUT', `/api/dashboard-push/${id}`, { ticket: await ticketOf(creator), html: page('Mine again') })).status, 200);
    assert.equal((await send('DELETE', `/api/admin/dashboards/${id}`, { cookieOf: full })).status, 200);
    assert.equal(await queries.getDashboard(id), null);
  });

  test('a dashboard whose creator is gone is changed by a full admin only', async () => {
    const email = `dash-left-${stamp}@test.invalid`;
    emails.push(email);
    const left = (await users.signInByEmail({ googleSub: `sub-dash-left-${stamp}`, email, name: 'Left Person', pictureUrl: null })).id;
    const made = await queries.createDashboard({ name: 'No creator', description: null, html: page('No creator'), sizeBytes: 5 }, { userId: left, label: 'Left Person' });
    stored.push(made.id);
    await pool.query('DELETE FROM users WHERE id = $1', [left]);

    for (const reply of [
      await send('PUT', `/api/dashboard-push/${made.id}`, { ticket: await ticketOf(second), html: page('Adopted') }),
      await send('DELETE', `/api/admin/dashboards/${made.id}`, { cookieOf: second }),
    ]) {
      assert.deepEqual([reply.status, reply.json!['code']], [403, 'not_creator']);
    }
    assert.equal((await cardFor(second, made.id))['canChange'], false);
    assert.equal((await cardFor(full, made.id))['canChange'], true);
    assert.equal(await queries.getDashboardHtml(made.id), page('No creator'));

    assert.equal((await send('PUT', `/api/dashboard-push/${made.id}`, { ticket: await ticketOf(full), html: page('Kept by the owner') })).status, 200);
    assert.equal((await send('DELETE', `/api/admin/dashboards/${made.id}`, { cookieOf: full })).status, 200);
  });

  test('a creator who lost the create row no longer changes his dashboard', async () => {
    const lost = await person('lost');
    await grant(lost, ['dashboards.create']);
    const id = await push(lost, 'Was mine');
    const ticket = await ticketOf(lost);
    await grant(lost, ['screen.dashboards']);

    const replaced = await send('PUT', `/api/dashboard-push/${id}`, { ticket, html: page('Too late') });
    assert.deepEqual([replaced.status, replaced.json!['code']], [403, 'no_permission']);
    const removed = await send('DELETE', `/api/admin/dashboards/${id}`, { cookieOf: lost });
    assert.deepEqual([removed.status, removed.json!['code']], [403, 'no_permission']);
    assert.equal((await cardFor(lost, id))['canChange'], false);
    assert.equal(await queries.getDashboardHtml(id), page('Was mine'));
  });

  test('a person fetches the file of another person and pushes the copy as his own', async () => {
    const id = await push(creator, 'Original');
    const ticket = await ticketOf(second);
    const fetched = await send('GET', `/api/dashboard-push/${id}`, { ticket });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.text, page('Original'));

    const copy = await send('POST', '/api/dashboard-push', { ticket, html: fetched.text.replace(/Original/g, 'Copy') });
    assert.equal(copy.status, 201, copy.text);
    const copyId = copy.json!['id'] as string;
    stored.push(copyId);
    assert.notEqual(copyId, id);
    const mine = await cardFor(second, copyId);
    assert.deepEqual([mine['name'], mine['createdBy'], mine['canChange']], ['Copy', 'Dash second', true]);
    // The dashboard of the other person is as it was.
    const theirs = await cardFor(second, id);
    assert.deepEqual([theirs['name'], theirs['createdBy'], theirs['canChange']], ['Original', 'Dash creator', false]);
    assert.equal(await queries.getDashboardHtml(id), page('Original'));
  });

  test('a bad ticket is refused: none, broken, old, or of a person who is no admin', async () => {
    const id = await push(creator, 'Ticketed');
    const rows = await countRows();
    const old = tickets.makePushTicket(creator, Date.now() - 11 * 60 * 1000).ticket;
    const good = await ticketOf(creator);
    for (const ticket of [null, 'nonsense', old, `${good}0`, good.replace(creator, second)]) {
      for (const reply of [
        await send('POST', '/api/dashboard-push', { ticket, html: page('Bad ticket') }),
        await send('PUT', `/api/dashboard-push/${id}`, { ticket, html: page('Bad ticket') }),
        await send('GET', `/api/dashboard-push/${id}`, { ticket }),
      ]) {
        assert.deepEqual([reply.status, reply.json!['code']], [401, 'bad_ticket'], String(ticket));
      }
    }
    // The session cookie does not open the push routes.
    assert.equal((await send('POST', '/api/dashboard-push', { cookieOf: full, html: page('By cookie') })).status, 401);
    // A valid ticket of a person who is not an admin (it could only be made by the server).
    const refused = await send('POST', '/api/dashboard-push', { ticket: tickets.makePushTicket(plain).ticket, html: page('By nobody') });
    assert.deepEqual([refused.status, refused.json!['code']], [403, 'no_permission']);
    assert.equal(await countRows(), rows);
  });

  test('a permission taken away after the ticket was given stops the push', async () => {
    const leaving = await person('leaving');
    await grant(leaving, ['dashboards.create']);
    const ticket = await ticketOf(leaving);
    await grant(leaving, ['screen.dashboards']);
    const rows = await countRows();
    const reply = await send('POST', '/api/dashboard-push', { ticket, html: page('Too late') });
    assert.deepEqual([reply.status, reply.json!['code']], [403, 'no_permission']);
    assert.equal(await countRows(), rows);
    assert.equal((await pool.query("SELECT count(*) AS n FROM dashboards WHERE name = 'Too late'")).rows[0].n, '0');
  });

  test('a bad file is refused and nothing is stored or changed', async () => {
    const id = await push(creator, 'Kept');
    const createTicket = await ticketOf(creator);
    const cases: { html: string; headers?: Record<string, string>; status: number; code: string }[] = [
      { html: '<html><body>no title</body></html>', status: 400, code: 'no_title' },
      { html: page('   '), status: 400, code: 'no_title' },
      { html: page('a'.repeat(121)), status: 400, code: 'no_title' },
      { html: page('Plain text'), headers: { 'content-type': 'text/plain' }, status: 400, code: 'not_html' },
      { html: JSON.stringify({ html: page('In JSON') }), headers: { 'content-type': 'application/json' }, status: 400, code: 'not_html' },
      { html: '   ', status: 400, code: 'not_html' },
      { html: page('Big', `<!-- ${'x'.repeat(3 * 1024 * 1024)} -->`), status: 413, code: 'too_large' },
    ];
    for (const c of cases) {
      const created = await send('POST', '/api/dashboard-push', { ticket: createTicket, html: c.html, headers: c.headers });
      assert.deepEqual([created.status, created.json?.['code']], [c.status, c.code], `create: ${c.code}`);
      const replaced = await send('PUT', `/api/dashboard-push/${id}`, { ticket: createTicket, html: c.html, headers: c.headers });
      assert.deepEqual([replaced.status, replaced.json?.['code']], [c.status, c.code], `replace: ${c.code}`);
    }
    const missing = '00000000-0000-4000-8000-000000000000';
    for (const reply of [
      await send('PUT', `/api/dashboard-push/${missing}`, { ticket: createTicket, html: page('Nowhere') }),
      await send('PUT', '/api/dashboard-push/not-an-id', { ticket: createTicket, html: page('Nowhere') }),
      await send('GET', `/api/dashboard-push/${missing}`, { ticket: createTicket }),
    ]) {
      assert.deepEqual([reply.status, reply.json!['code']], [404, 'not_found']);
    }
    assert.equal((await pool.query("SELECT count(*) AS n FROM dashboards WHERE name IN ('Plain text', 'Big', 'Nowhere', 'In JSON')")).rows[0].n, '0');
    assert.equal(await queries.getDashboardHtml(id), page('Kept'));
    // A file of exactly the limit is stored.
    const limit = 2 * 1024 * 1024;
    const head = page('At the limit', '<!--');
    const exact = head.replace('<!--', `<!--${'x'.repeat(limit - Buffer.byteLength(head) - 3)}-->`);
    assert.equal(Buffer.byteLength(exact), limit);
    const atLimit = await send('POST', '/api/dashboard-push', { ticket: createTicket, html: exact });
    assert.equal(atLimit.status, 201, atLimit.text.slice(0, 200));
    stored.push(atLimit.json!['id'] as string);
  });

  test('a delete removes the dashboard for everyone', async () => {
    const id = await push(creator, 'To delete');
    const removed = await send('DELETE', `/api/admin/dashboards/${id}`, { cookieOf: creator });
    assert.equal(removed.status, 200, removed.text);
    assert.equal((await send('GET', `/api/admin/dashboards/${id}`, { cookieOf: viewer })).status, 404);
    assert.equal((await send('GET', `/api/admin/dashboards/${id}/page`, { cookieOf: viewer, headers: { 'sec-fetch-dest': 'iframe' } })).status, 404);
    assert.equal((await send('DELETE', `/api/admin/dashboards/${id}`, { cookieOf: creator })).status, 404);

    const audit = await auditOf(creator, 'admin.dashboard_deleted');
    const row = audit.find((a) => a.target_id === id)!;
    assert.ok(row, 'the delete is in the audit trail');
    assert.deepEqual([row.detail['name'], row.detail['statusCode']], ['To delete', 200]);
  });

  test('a push and a replace are audited with the name and the size, and without the file', async () => {
    const auditor = await person('auditor');
    await grant(auditor, ['dashboards.create']);
    const ticket = await ticketOf(auditor);
    const html = page('Audited');
    const created = await send('POST', '/api/dashboard-push', { ticket, html });
    const id = created.json!['id'] as string;
    stored.push(id);
    await send('PUT', `/api/dashboard-push/${id}`, { ticket, html: page('Audited again') });
    // A refused push of a known person is written too.
    await send('POST', '/api/dashboard-push', { ticket, html: '<html><body>no title</body></html>' });

    const createdRows = await auditOf(auditor, 'admin.dashboard_created');
    const replacedRows = await auditOf(auditor, 'admin.dashboard_replaced');
    const ok = createdRows.find((a) => a.target_id === id)!;
    assert.deepEqual([ok.detail['name'], ok.detail['sizeBytes'], ok.detail['statusCode']], ['Audited', Buffer.byteLength(html), 201]);
    assert.deepEqual([replacedRows[0]!.target_id, replacedRows[0]!.detail['name']], [id, 'Audited again']);
    const refused = createdRows.find((a) => a.detail['statusCode'] === 400)!;
    assert.ok(refused, 'the refused push is in the audit trail');
    for (const row of [...createdRows, ...replacedRows]) assert.ok(!JSON.stringify(row).includes(MARKER), 'the audit row holds no part of the file');
    // A replace and a delete of the dashboard of another person are refused, and written with the dashboard and the refusal.
    const foreign = await push(creator, 'Not of the auditor');
    await send('PUT', `/api/dashboard-push/${foreign}`, { ticket, html: page('Taken over') });
    await send('DELETE', `/api/admin/dashboards/${foreign}`, { cookieOf: auditor });
    const refusedReplace = (await auditOf(auditor, 'admin.dashboard_replaced')).find((a) => a.detail['dashboardId'] === foreign)!;
    assert.ok(refusedReplace, 'the refused replace is in the audit trail, with the dashboard');
    assert.deepEqual([refusedReplace.detail['name'], refusedReplace.detail['refused'], refusedReplace.detail['statusCode']], ['Not of the auditor', 'not_creator', 403]);
    assert.ok(!JSON.stringify(refusedReplace).includes(MARKER), 'the refused replace holds no part of the file');
    const refusedDelete = (await auditOf(auditor, 'admin.dashboard_deleted')).find((a) => a.detail['dashboardId'] === foreign)!;
    assert.ok(refusedDelete, 'the refused delete is in the audit trail, with the dashboard');
    assert.deepEqual([refusedDelete.detail['refused'], refusedDelete.detail['statusCode']], ['not_creator', 403]);
    // The ticket is not in the audit row of the request that gave it.
    const given = await auditOf(auditor, 'admin.dashboard_push_ticket_given');
    assert.ok(given.length >= 1 && !JSON.stringify(given).includes(ticket));
  });

  test('a push ticket opens nothing but the push routes', async () => {
    const ticket = await ticketOf(full);
    for (const path of ['/api/admin/people', '/api/admin/dashboards']) {
      const reply = await send('GET', path, { ticket });
      assert.equal(reply.status, 401, path);
    }
    assert.equal((await send('GET', '/api/admin/people', { cookieOf: full })).status, 200);
  });
});
