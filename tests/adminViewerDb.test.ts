/**
 * The admin permissions against a real database (openspec
 * `granular-permissions`): the guards of the admin routes, the gate of a
 * view-as session, the per-request check of a view-as session, the stored
 * rules of a person's access and the routes that save it. The guards read the
 * person's rows on every request, so a pure test cannot cover them. Runs only
 * through `npm run test:db` (or with DB_TESTS=1) against the local stack's
 * DATABASE_URL with migration 117 applied; every row it creates uses a unique @test.invalid address and is
 * deleted at the end. Not part of `npm test`, which never opens a database.
 *
 * The middleware is called with a plain request object: mounting the real
 * router would load every agent and open the queues.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { Request, RequestHandler, Response } from 'express';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

interface Answer {
  status: number;
  body: { error?: string; code?: string } | null;
  passed: boolean;
  clearedCookies: string[];
}

/** Runs the handlers in order, as the router does, until one answers or all pass. */
async function run(handlers: RequestHandler[], req: Partial<Request>): Promise<Answer & { req: Request }> {
  const answer: Answer = { status: 200, body: null, passed: false, clearedCookies: [] };
  const res = {
    locals: {},
    status(code: number) {
      answer.status = code;
      return res;
    },
    json(body: Answer['body']) {
      answer.body = body;
      return res;
    },
    cookie() {
      return res;
    },
    clearCookie(name: string) {
      answer.clearedCookies.push(name);
      return res;
    },
    on() {
      return res;
    },
  } as unknown as Response;
  const request = { headers: {}, query: {}, params: {}, body: {}, ...req, res } as Request;
  for (const handler of handlers) {
    let next = false;
    await handler(request, res, (err?: unknown) => {
      if (err) throw err;
      next = true;
    });
    if (!next) return { ...answer, req: request };
  }
  return { ...answer, passed: true, req: request };
}

describe('the admin permissions (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let users: typeof import('../src/db/queries/users.js');
  let userPermissions: typeof import('../src/db/queries/userPermissions.js');
  let whitelist: typeof import('../src/db/queries/whitelist.js');
  let accountantStaff: typeof import('../src/db/queries/accountantStaff.js');
  let auth: typeof import('../src/api/auth.js');
  let guards: typeof import('../src/api/requireAdmin.js');
  let catalog: typeof import('../src/api/permissions/catalog.js');
  let activateAccountant: typeof import('../src/api/accountantActivation.js')['activateAccountant'];

  const stamp = Date.now();
  const emails: string[] = [];
  const fresh = (tag: string): string => {
    const e = `${tag}-${stamp}@test.invalid`;
    emails.push(e);
    return e;
  };
  let full: string;
  let limited: string;
  let limitedAccountant: string;
  let accountant: string;
  let plain: string;

  const person = async (tag: string): Promise<{ id: string; email: string }> => {
    const email = fresh(tag);
    return { id: (await users.signInByEmail({ googleSub: `sub-${tag}-${stamp}`, email, name: tag, pictureUrl: null })).id, email };
  };
  /** The person is an admin who holds exactly these rows and the rows they need (none: an admin with no permission yet). */
  const grant = (id: string, keys: string[]): Promise<void> =>
    userPermissions.replaceAccess(id, { admin: true, fullAdmin: false, permissions: catalog.closeUnder(keys), grantedBy: null });
  const makeFull = (id: string): Promise<void> => userPermissions.replaceAccess(id, { admin: true, fullAdmin: true, permissions: [], grantedBy: null });
  /** The person stops being an admin: the mark and every row go. */
  const removeAdmin = (id: string): Promise<void> => userPermissions.replaceAccess(id, { admin: false, fullAdmin: false, permissions: [], grantedBy: null });
  const rowsOf = async (id: string): Promise<string[]> => [...((await userPermissions.accessOfUser(id))?.permissions ?? [])].sort();

  /** A signed-in request of `realUserId`; with `viewAs` it also carries a valid view-as cookie for that accountant. */
  const signedIn = (realUserId: string, method: string, path: string, viewAs?: string, query: Record<string, string> = {}): Partial<Request> => {
    const cookies = [`fm_session=${encodeURIComponent(auth.sessionCookieValue(realUserId))}`];
    if (viewAs) cookies.push(`fm_impersonate=${encodeURIComponent(auth.impersonationCookieValue(realUserId, viewAs))}`);
    return { method, path, query, headers: { cookie: cookies.join('; ') } };
  };
  /** The chain of router.ts up to the paid-access gate. */
  const chain = (): RequestHandler[] => [auth.requireAuth, auth.adminViewerGate, auth.resolveStaffViewer, auth.viewerReadOnlyGate, auth.requireWhitelisted];
  const A = '/agents/a1';
  const C = `${A}/clients/c1`;

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    users = await import('../src/db/queries/users.js');
    userPermissions = await import('../src/db/queries/userPermissions.js');
    whitelist = await import('../src/db/queries/whitelist.js');
    accountantStaff = await import('../src/db/queries/accountantStaff.js');
    auth = await import('../src/api/auth.js');
    guards = await import('../src/api/requireAdmin.js');
    catalog = await import('../src/api/permissions/catalog.js');
    ({ activateAccountant } = await import('../src/api/accountantActivation.js'));

    full = (await person('full')).id;
    limited = (await person('limited')).id;
    limitedAccountant = (await person('limited-accountant')).id;
    accountant = (await person('accountant')).id;
    plain = (await person('plain')).id;
    await makeFull(full);
    await grant(limited, ['view_as.start']);
    await grant(limitedAccountant, ['view_as.start']);
    await whitelist.add(`limited-accountant-${stamp}@test.invalid`, null, null);
    await whitelist.add(`accountant-${stamp}@test.invalid`, null, null);
  });

  after(async () => {
    // The audit row of the ended view-as session is written on its own: let it land before the pool closes.
    await new Promise((resolve) => setTimeout(resolve, 300));
    const lower = emails.map((e) => e.toLowerCase());
    await pool.query('DELETE FROM accountant_staff WHERE email = ANY($1)', [lower]);
    await pool.query('DELETE FROM whitelisted_emails WHERE email = ANY($1)', [lower]);
    await pool.query('DELETE FROM users WHERE lower(email) = ANY($1)', [lower]);
    await pool.end();
  });

  describe('the guards of the admin routes', () => {
    const admin = (realUserId: string, guard: RequestHandler[], method = 'GET', query: Record<string, string> = {}) =>
      run(guard, { realUserId, userId: realUserId, method, path: '/admin/x', query });

    test('a full admin passes every guard, with no row of his own', async () => {
      const put = await admin(full, [guards.requirePermission('settings.budget')], 'PUT');
      assert.equal(put.passed, true);
      assert.equal(put.req.adminLevel, 'full');
      assert.equal(put.req.passedBy, undefined);
      assert.equal((await admin(full, [guards.requireFullAdmin], 'PUT')).passed, true);
      assert.equal((await admin(full, [guards.requireAnyAdmin])).passed, true);
      assert.deepEqual(await rowsOf(full), []);
    });

    test('a limited admin passes the guard of a row he holds, and is refused another as "no permission"', async () => {
      const p = await person('one-row');
      await grant(p.id, ['screen.settings']);
      const get = await admin(p.id, [guards.requirePermission('screen.settings')]);
      assert.equal(get.passed, true);
      assert.equal(get.req.adminLevel, 'limited');
      assert.equal(get.req.passedBy, 'screen.settings');
      const put = await admin(p.id, [guards.requirePermission('settings.budget')], 'PUT');
      assert.equal(put.passed, false);
      assert.equal(put.status, 403);
      assert.equal(put.body?.code, 'no_permission');
      assert.equal((await admin(p.id, [guards.requirePermission('screen.usage')])).body?.code, 'no_permission');

      await grant(p.id, ['settings.budget']);
      assert.equal((await admin(p.id, [guards.requirePermission('settings.budget')], 'PUT')).passed, true);
      assert.equal((await admin(p.id, [guards.requirePermission('settings.kill_switch')], 'PUT')).body?.code, 'no_permission');
    });

    test('a read that several screens share is served to a person who holds any one of them', async () => {
      const p = await person('shared-read');
      await grant(p.id, ['screen.usage']);
      const get = await admin(p.id, [guards.requirePermission('screen.accountants', 'screen.overview', 'screen.usage')]);
      assert.equal(get.passed, true);
      assert.equal(get.req.passedBy, 'screen.usage');
    });

    test('changing a person access is for a full admin only, whatever rows a limited admin holds', async () => {
      const p = await person('every-row');
      await grant(p.id, [...catalog.PERMISSION_KEYS]);
      assert.equal((await rowsOf(p.id)).length, catalog.PERMISSION_KEYS.length);
      const answer = await admin(p.id, [guards.requireFullAdmin], 'PUT');
      assert.equal(answer.passed, false);
      assert.equal(answer.body?.code, 'no_permission');
      assert.equal((await admin(p.id, [guards.requireAnyAdmin])).passed, true);
    });

    test('a person with no admin access is refused as "admin access required", also when he is an accountant', async () => {
      for (const id of [plain, accountant]) {
        for (const guard of [guards.requirePermission('screen.settings'), guards.requireAnyAdmin, guards.requireFullAdmin]) {
          const get = await admin(id, [guard]);
          assert.equal(get.passed, false);
          assert.equal(get.status, 403);
          assert.equal(get.body?.code, undefined);
          assert.equal(get.body?.error, 'Admin access required.');
        }
      }
    });

    test('a change of the rows takes effect on the next request', async () => {
      const p = await person('moving');
      const guard = [guards.requirePermission('screen.permissions')];
      assert.equal((await admin(p.id, guard)).passed, false);
      await grant(p.id, ['screen.permissions']);
      assert.equal((await admin(p.id, guard)).passed, true);
      await grant(p.id, []);
      assert.equal((await admin(p.id, guard)).body?.code, 'no_permission', 'his last row went off: he is still an admin');
      await removeAdmin(p.id);
      assert.equal((await admin(p.id, guard)).body?.error, 'Admin access required.');
    });

    test('an admin with no permission yet opens the admin panel and nothing in it', async () => {
      const p = await person('no-rows-yet');
      await grant(p.id, []);
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: false, isLimitedAdmin: true, permissions: [] });
      const any = await admin(p.id, [guards.requireAnyAdmin]);
      assert.equal(any.passed, true);
      assert.equal(any.req.adminLevel, 'limited');
      for (const key of ['screen.overview', 'screen.accountants', 'screen.permissions', 'view_as.start', 'data.usage']) {
        const refused = await admin(p.id, [guards.requirePermission(key)]);
        assert.equal(refused.status, 403, key);
        assert.equal(refused.body?.code, 'no_permission', key);
      }
      assert.equal((await admin(p.id, [guards.requireFullAdmin])).body?.code, 'no_permission');
      // He may in, like any admin, though he is no accountant.
      assert.deepEqual(await auth.resolveAccess((await users.getById(p.id))!), { whitelisted: true, role: 'accountant' });
      await removeAdmin(p.id);
      assert.equal((await auth.resolveAccess((await users.getById(p.id))!)).whitelisted, false);
    });

    test('a stored key the list does not know gives nothing', async () => {
      const p = await person('unknown-key');
      await pool.query("INSERT INTO user_permissions (user_id, permission) VALUES ($1, 'no.such.row')", [p.id]);
      assert.equal((await admin(p.id, [guards.requireAnyAdmin])).body?.error, 'Admin access required.');
    });

    test('a stored row of a person who was not made an admin gives nothing', async () => {
      const p = await person('row-no-mark');
      await pool.query("INSERT INTO user_permissions (user_id, permission) VALUES ($1, 'screen.usage')", [p.id]);
      assert.equal((await admin(p.id, [guards.requirePermission('screen.usage')])).body?.error, 'Admin access required.');
      assert.equal((await admin(p.id, [guards.requireAnyAdmin])).body?.error, 'Admin access required.');
    });

    test('a file opens by a reading row of a workspace only with the files row; by a screen it opens', async () => {
      const step = guards.requirePermission('screen.audit', 'see.code_steps');
      const bySee = await person('file-by-see');
      await grant(bySee.id, ['see.code_steps']);
      const refused = await admin(bySee.id, [step, guards.filesRowWhenBySee]);
      assert.equal(refused.passed, false);
      assert.equal(refused.body?.code, 'no_permission');
      assert.equal((await admin(bySee.id, [step])).passed, true, 'the step itself is served');
      await grant(bySee.id, ['see.code_steps', 'see.files']);
      assert.equal((await admin(bySee.id, [step, guards.filesRowWhenBySee])).passed, true);

      const byScreen = await person('file-by-screen');
      await grant(byScreen.id, ['screen.audit']);
      assert.equal((await admin(byScreen.id, [step, guards.filesRowWhenBySee])).passed, true);
    });

    test('the list of calls over every client is a screen; by a reading row it is one client at a time', async () => {
      const calls = [guards.requirePermission('screen.llm_calls', 'see.llm_calls'), guards.oneClientWhenBySee];
      const bySee = await person('calls-by-see');
      await grant(bySee.id, ['see.llm_calls']);
      assert.equal((await admin(bySee.id, calls)).body?.code, 'no_permission');
      assert.equal((await admin(bySee.id, calls, 'GET', { clientId: 'c1' })).passed, true);
      const byScreen = await person('calls-by-screen');
      await grant(byScreen.id, ['screen.llm_calls']);
      assert.equal((await admin(byScreen.id, calls)).passed, true);
    });
  });

  describe('a view-as session of a limited admin', () => {
    test('"view as" alone enters the workspace and reads nothing in it', async () => {
      const enter = await run(chain(), signedIn(limited, 'GET', '/agents', accountant));
      assert.equal(enter.passed, true);
      assert.equal(enter.req.userId, accountant);
      assert.equal(enter.req.realUserId, limited);
      assert.equal(enter.req.adminLevel, 'limited');
      assert.equal(enter.req.viewerRole, undefined, 'not a staff viewer');
      for (const path of [`${A}/clients`, C, `${C}/messages`, `${C}/files`, `${C}/documents`, `${A}/dashboard`, '/staff', '/mailbox', `${A}/client-sources/settings`]) {
        const answer = await run(chain(), signedIn(limited, 'GET', path, accountant));
        assert.equal(answer.passed, false, path);
        assert.equal(answer.status, 403);
        assert.equal(answer.body?.code, 'no_permission');
      }
    });

    test('each reading row opens its own item only', async () => {
      const p = await person('reader');
      await grant(p.id, ['see.conversation']);
      const get = (path: string, query: Record<string, string> = {}) => run(chain(), signedIn(p.id, 'GET', path, accountant, query));
      assert.equal((await get(`${A}/clients`)).passed, true);
      assert.equal((await get(C)).passed, true);
      assert.equal((await get(`${C}/messages`)).passed, true);
      assert.equal((await get(`${C}/files/f1/view`)).body?.code, 'no_permission');
      assert.equal((await get(`${C}/documents`)).body?.code, 'no_permission');
      assert.equal((await get(`${A}/clients`, { deleted: '1' })).body?.code, 'no_permission');
      await grant(p.id, ['see.conversation', 'see.files', 'see.deleted_clients']);
      assert.equal((await get(`${C}/files/f1/view`)).passed, true);
      assert.equal((await get(`${A}/clients`, { deleted: '1' })).passed, true);
      assert.equal((await get(`${C}/documents`)).body?.code, 'no_permission');
    });

    test('each change needs its own row, the conversation-flow actions included', async () => {
      const p = await person('reader-only');
      await grant(p.id, catalog.PRESET_SEES_EVERYTHING as string[]);
      const writes: [string, string, string][] = [
        ['PUT', `${C}/pause`, 'ws.conversation.pause'],
        ['POST', `${C}/send-now`, 'ws.conversation.send'],
        ['POST', `${C}/redraft`, 'ws.conversation.redraft'],
        ['POST', `${A}/clients`, 'ws.client.add'],
        ['DELETE', C, 'ws.client.delete'],
        ['POST', '/staff', 'ws.staff.edit'],
        ['PUT', `${A}/client-sources/settings`, 'ws.client_sources.edit'],
        ['POST', `${A}/clients/test`, 'ws.test_client.add'],
        ['POST', `${A}/clients/tax-advisor-backfill`, 'ws.tax_advisor.reread'],
        ['DELETE', '/monday-connection', 'ws.integrations.edit'],
      ];
      for (const [method, path] of writes) {
        const answer = await run(chain(), signedIn(p.id, method, path, accountant));
        assert.equal(answer.passed, false, `${method} ${path}`);
        assert.equal(answer.status, 403);
        assert.equal(answer.body?.code, 'no_permission');
      }
      await grant(p.id, [...catalog.PRESET_SEES_EVERYTHING, 'ws.conversation.pause']);
      for (const [method, path, key] of writes) {
        const answer = await run(chain(), signedIn(p.id, method, path, accountant));
        assert.equal(answer.passed, key === 'ws.conversation.pause', `${method} ${path}`);
      }
    });

    test('the reads that hand out a credential need the row that changes the thing', async () => {
      const p = await person('no-credentials');
      await grant(p.id, catalog.PRESET_SEES_EVERYTHING as string[]);
      const paths = ['/google-connection/picker', '/google-connection/url', '/monday-connection/url', `${A}/client-sources/google/spreadsheets/s1/meta`, `${A}/client-sources/monday/boards`];
      for (const path of paths) {
        const answer = await run(chain(), signedIn(p.id, 'GET', path, accountant));
        assert.equal(answer.passed, false, path);
        assert.equal(answer.body?.code, 'no_permission');
      }
      await grant(p.id, [...catalog.PRESET_SEES_EVERYTHING, 'ws.integrations.edit']);
      assert.equal((await run(chain(), signedIn(p.id, 'GET', '/monday-connection/url', accountant))).passed, true);
      assert.equal((await run(chain(), signedIn(p.id, 'GET', '/google-connection/picker', accountant))).body?.code, 'no_permission');
    });

    test('a request the map does not know is refused, a read too; a full admin is not limited', async () => {
      const p = await person('unknown-request');
      await grant(p.id, [...catalog.PERMISSION_KEYS]);
      for (const [method, path] of [['GET', `${C}/a-new-read`], ['POST', `${C}/a-new-action`]] as const) {
        assert.equal((await run(chain(), signedIn(p.id, method, path, accountant))).body?.code, 'no_permission', path);
        assert.equal((await run(chain(), signedIn(full, method, path, accountant))).passed, true, path);
      }
    });

    test('the admin routes pass the gate: each has its own guard', async () => {
      const answer = await run([auth.requireAuth, auth.adminViewerGate], signedIn(limited, 'GET', '/admin/clients/c1/conversation', accountant));
      assert.equal(answer.passed, true);
    });

    test('a full admin under view-as still reads and changes everything', async () => {
      const put = await run(chain(), signedIn(full, 'PUT', `${C}/pause`, accountant));
      assert.equal(put.passed, true);
      assert.equal(put.req.adminLevel, 'full');
      assert.equal((await run(chain(), signedIn(full, 'GET', '/google-connection/picker', accountant))).passed, true);
    });

    test('in his own workspace a limited admin who is an accountant changes like any accountant', async () => {
      const post = await run(chain(), signedIn(limitedAccountant, 'POST', `${A}/clients`));
      assert.equal(post.passed, true);
      assert.equal(post.req.userId, limitedAccountant);
      assert.equal(post.req.adminLevel, undefined, 'his admin rows do not apply here');
      assert.equal((await run(chain(), signedIn(limitedAccountant, 'GET', '/google-connection/picker'))).passed, true);
      assert.equal((await run(chain(), signedIn(limitedAccountant, 'DELETE', C))).passed, true);
    });
  });

  describe('a view-as session needs the "view as" row on every request', () => {
    test('the row is taken and other rows stay: the session ends, his screens and his own workspace still work', async () => {
      const p = await person('former');
      await whitelist.add(p.email, null, null);
      await grant(p.id, ['see.clients', 'screen.usage']);
      assert.equal((await run(chain(), signedIn(p.id, 'GET', `${A}/clients`, accountant))).passed, true);

      await grant(p.id, ['screen.usage']);
      for (const [method, path] of [['GET', `${A}/clients`], ['GET', '/agents'], ['PUT', `${C}/pause`]] as const) {
        const answer = await run(chain(), signedIn(p.id, method, path, accountant));
        assert.equal(answer.passed, false, `${method} ${path}`);
        assert.equal(answer.status, 409);
        assert.equal(answer.body?.code, 'impersonation_ended');
        assert.ok(answer.clearedCookies.includes('fm_impersonate'));
      }
      const screen = await run([auth.requireAuth, auth.adminViewerGate, guards.requirePermission('screen.usage')], signedIn(p.id, 'GET', '/admin/llm-usage/daily', accountant));
      assert.equal(screen.passed, true, 'the costs screen still opens');
      assert.equal(screen.req.userId, p.id, 'under his own identity');
      const own = await run(chain(), signedIn(p.id, 'POST', `${A}/clients`));
      assert.equal(own.passed, true);
      assert.equal(own.req.userId, p.id);
    });

    test('a former full admin: the change he sends under the open session is not served', async () => {
      const p = await person('exfull');
      await makeFull(p.id);
      assert.equal((await run(chain(), signedIn(p.id, 'DELETE', C, accountant))).passed, true, 'while he is a full admin the change passes');
      await grant(p.id, []);
      const answer = await run(chain(), signedIn(p.id, 'DELETE', C, accountant));
      assert.equal(answer.status, 409);
      assert.equal(answer.body?.code, 'impersonation_ended');
    });

    test('lowered from full to a limited admin during a session: the next change is refused, the reads he holds go on', async () => {
      const p = await person('lowered');
      await makeFull(p.id);
      assert.equal((await run(chain(), signedIn(p.id, 'PUT', `${C}/pause`, accountant))).passed, true);
      await grant(p.id, ['see.conversation']);
      const answer = await run(chain(), signedIn(p.id, 'PUT', `${C}/pause`, accountant));
      assert.equal(answer.status, 403);
      assert.equal(answer.body?.code, 'no_permission');
      assert.equal((await run(chain(), signedIn(p.id, 'GET', `${A}/clients`, accountant))).passed, true);
    });

    test('a session does not start without the row', async () => {
      const p = await person('no-view-as');
      await grant(p.id, ['screen.accountants']);
      const start = [guards.requirePermission('view_as.start')];
      assert.equal((await run(start, { realUserId: p.id, userId: p.id, method: 'POST', path: '/admin/impersonate' })).body?.code, 'no_permission');
      assert.equal((await run(start, { realUserId: limited, userId: limited, method: 'POST', path: '/admin/impersonate' })).passed, true);
    });

    test('with no admin access at all the admin panel is answered under his own identity, and refused there', async () => {
      const p = await person('panel');
      const answer = await run([auth.requireAuth, auth.adminViewerGate, guards.requirePermission('screen.permissions')], signedIn(p.id, 'GET', '/admin/people', accountant));
      assert.equal(answer.status, 403);
      assert.equal(answer.body?.error, 'Admin access required.');
      assert.equal(answer.req.userId, p.id);
    });
  });

  describe('the stored rules of a person access', () => {
    test('a full admin holds no rows: giving the full level removes them, and rows are saved exactly', async () => {
      const p = await person('stored');
      await grant(p.id, ['see.files', 'screen.usage']);
      assert.deepEqual(await rowsOf(p.id), ['screen.accountants', 'screen.usage', 'see.clients', 'see.files', 'view_as.start']);
      await grant(p.id, ['screen.usage']);
      assert.deepEqual(await rowsOf(p.id), ['screen.usage']);
      await makeFull(p.id);
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: true, isLimitedAdmin: false, permissions: [] });
      await grant(p.id, []);
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: false, isLimitedAdmin: true, permissions: [] });
      await grant(p.id, ['screen.usage']);
      await removeAdmin(p.id);
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: false, isLimitedAdmin: false, permissions: [] }, 'removing the admin takes the rows too');
      assert.equal(await userPermissions.accessOfUser('00000000-0000-4000-8000-000000000000'), null);
    });

    test('a row that stays keeps who gave it', async () => {
      const p = await person('giver');
      await userPermissions.replaceAccess(p.id, { admin: true, fullAdmin: false, permissions: ['screen.usage'], grantedBy: full });
      await userPermissions.replaceAccess(p.id, { admin: true, fullAdmin: false, permissions: ['screen.usage', 'screen.audit'], grantedBy: null });
      const { rows } = await pool.query<{ permission: string; granted_by: string | null }>(
        'SELECT permission, granted_by FROM user_permissions WHERE user_id = $1 ORDER BY permission',
        [p.id],
      );
      assert.deepEqual(rows, [
        { permission: 'screen.audit', granted_by: null },
        { permission: 'screen.usage', granted_by: full },
      ]);
    });

    test('only full admins count as admins and receive the alerts', async () => {
      const countBefore = await users.countAdmins();
      const p = await person('count');
      await grant(p.id, [...catalog.PERMISSION_KEYS]);
      assert.equal(await users.countAdmins(), countBefore, 'a limited admin does not count, whatever he holds');
      const recipients = (await users.listAdminEmails()).map((e) => e.toLowerCase());
      assert.ok(recipients.includes(`full-${stamp}@test.invalid`));
      assert.equal(recipients.includes(p.email), false);
      assert.equal(recipients.includes(`limited-${stamp}@test.invalid`), false);
    });

    test('the account of a person with admin access is not deleted', async () => {
      assert.equal(await users.deleteById(limited), null);
      assert.equal(await users.deleteById(full), null);
      assert.ok(await users.getById(limited));
      assert.ok((await rowsOf(limited)).includes('view_as.start'));
    });

    test('an invited person keeps his rows through the first sign-in', async () => {
      const email = fresh('invited-limited');
      const invited = await users.createInvited(email, null);
      assert.ok(invited);
      await grant(invited.id, ['screen.usage', 'view_as.start']);
      assert.equal(await users.hasSignedIn(email), false);
      const signed = await users.signInByEmail({ googleSub: `sub-il-${stamp}`, email, name: 'Invited', pictureUrl: null });
      assert.equal(signed.id, invited.id);
      assert.deepEqual(await rowsOf(signed.id), ['screen.accountants', 'screen.usage', 'view_as.start']);
    });

    test('the staff list check sees a full admin and a limited admin', async () => {
      assert.equal(await userPermissions.hasAdminAccessByEmail(`LIMITED-${stamp}@test.invalid`), true);
      assert.equal(await userPermissions.hasAdminAccessByEmail(`full-${stamp}@test.invalid`), true);
      assert.equal(await userPermissions.hasAdminAccessByEmail(`accountant-${stamp}@test.invalid`), false);
    });

    test('activation: accepted for a limited admin, refused for a full admin and for a staff address', async () => {
      const ok = await activateAccountant(`limited-${stamp}@test.invalid`, null, null);
      assert.equal(ok.ok, true);
      assert.equal(await whitelist.isWhitelisted(`limited-${stamp}@test.invalid`), true);
      await whitelist.remove(`limited-${stamp}@test.invalid`);

      const admin = await activateAccountant(`FULL-${stamp}@test.invalid`, null, null);
      assert.deepEqual(admin, { ok: false, refusal: 'full_admin' });
      assert.equal(await whitelist.isWhitelisted(`full-${stamp}@test.invalid`), false);

      const staffEmail = fresh('staff');
      await accountantStaff.add(accountant, staffEmail, accountant);
      assert.deepEqual(await activateAccountant(staffEmail, null, null), { ok: false, refusal: 'staff_address' });

      assert.deepEqual(await activateAccountant(`accountant-${stamp}@test.invalid`, null, null), { ok: false, refusal: 'duplicate' });

      const newcomer = fresh('newcomer');
      const created = await activateAccountant(newcomer, 'New', null);
      assert.equal(created.ok, true);
      assert.ok(created.ok && created.invitedUserId, 'activation makes the invited account right away');
    });
  });

  describe('changing a person access', () => {
    let adminAccess: typeof import('../src/api/adminAccess.js');
    let auditAdminMutation: typeof import('../src/audit/adminAudit.js')['auditAdminMutation'];
    before(async () => {
      adminAccess = await import('../src/api/adminAccess.js');
      ({ auditAdminMutation } = await import('../src/audit/adminAudit.js'));
    });
    const save = (actor: string, userId: string, body: unknown) =>
      run([adminAccess.adminSetPermissions], { realUserId: actor, userId: actor, method: 'PUT', params: { userId }, body: body as Request['body'] });
    const locals = (answer: { req: Request }): Record<string, unknown> => (answer.req.res?.locals ?? {}) as Record<string, unknown>;

    test('giving rows is stored with the rows added, as a warning; "sees everything" is critical', async () => {
      const p = await person('rows');
      const given = await save(full, p.id, { admin: true, fullAdmin: false, permissions: ['view_as.start', 'screen.accountants'] });
      assert.equal(given.status, 200);
      assert.deepEqual(await rowsOf(p.id), ['screen.accountants', 'view_as.start']);
      assert.equal(locals(given)['auditSeverity'], 'warning', 'rows given one by one alert nobody');
      assert.deepEqual(locals(given)['auditTarget'], { type: 'user', id: p.id });
      assert.deepEqual(locals(given)['auditDetail'], {
        person: p.email,
        added: ['screen.accountants', 'view_as.start'],
        removed: [],
        adminBefore: false,
        adminAfter: true,
        fullAdminBefore: false,
        fullAdminAfter: false,
      });
      const { rows } = await pool.query<{ granted_by: string }>('SELECT DISTINCT granted_by FROM user_permissions WHERE user_id = $1', [p.id]);
      assert.deepEqual(rows, [{ granted_by: full }]);

      const lowered = await save(full, p.id, { admin: true, fullAdmin: false, permissions: ['screen.accountants'] });
      assert.equal(lowered.status, 200);
      assert.deepEqual(await rowsOf(p.id), ['screen.accountants']);
      assert.equal(locals(lowered)['auditSeverity'], 'warning');
      assert.deepEqual((locals(lowered)['auditDetail'] as { removed: string[] }).removed, ['view_as.start']);

      const mixed = await save(full, p.id, { admin: true, fullAdmin: false, permissions: ['screen.usage'] });
      assert.equal(locals(mixed)['auditSeverity'], 'warning');
      assert.deepEqual(await rowsOf(p.id), ['screen.usage']);

      // Every row of "sees everything": the full admins are alerted, once.
      const preset = [...catalog.PRESET_SEES_EVERYTHING];
      const seesAll = await save(full, p.id, { admin: true, fullAdmin: false, permissions: preset });
      assert.equal(seesAll.status, 200);
      assert.equal(locals(seesAll)['auditSeverity'], 'critical');
      const oneMore = await save(full, p.id, { admin: true, fullAdmin: false, permissions: [...preset, 'ws.client.delete'] });
      assert.equal(oneMore.status, 200);
      assert.equal(locals(oneMore)['auditSeverity'], 'warning', 'he already saw everything');
    });

    test('a set that misses a row one of its rows needs is refused and nothing is saved', async () => {
      const p = await person('broken');
      await grant(p.id, ['screen.usage']);
      const refused = await save(full, p.id, { admin: true, fullAdmin: false, permissions: ['ws.client.delete', 'view_as.start', 'screen.accountants'] });
      assert.equal(refused.status, 400);
      assert.equal(refused.body?.code, 'missing_requirement');
      const unknown = await save(full, p.id, { admin: true, fullAdmin: false, permissions: ['screen.usage', 'no.such.row'] });
      assert.equal(unknown.status, 400);
      assert.equal(unknown.body?.code, 'unknown_permission');
      assert.deepEqual(await rowsOf(p.id), ['screen.usage']);
    });

    test('rows go together with an accountant account; the full level does not', async () => {
      const p = await person('combo');
      await whitelist.add(p.email, null, null);
      assert.equal((await save(full, p.id, { admin: true, fullAdmin: false, permissions: ['screen.usage'] })).status, 200);
      const refused = await save(full, p.id, { admin: true, fullAdmin: true, permissions: [] });
      assert.equal(refused.status, 409);
      assert.equal(refused.body?.code, 'accountant_account');
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: false, isLimitedAdmin: true, permissions: ['screen.usage'] }, 'a refused change leaves the access as it was');
    });

    test('the full level replaces the rows, and lowering gives the chosen rows back', async () => {
      const p = await person('to-full');
      await grant(p.id, ['screen.usage']);
      const raised = await save(full, p.id, { admin: true, fullAdmin: true, permissions: ['screen.usage'] });
      assert.equal(raised.status, 200);
      assert.equal(locals(raised)['auditSeverity'], 'critical');
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: true, isLimitedAdmin: false, permissions: [] });
      const lowered = await save(full, p.id, { admin: true, fullAdmin: false, permissions: ['screen.audit'] });
      assert.equal(lowered.status, 200);
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: false, isLimitedAdmin: true, permissions: ['screen.audit'] });
    });

    test('a person is made an admin with no permission, stays one when his last row goes off, and is removed with his rows', async () => {
      const p = await person('made');
      await whitelist.add(p.email, null, null);
      const made = await save(full, p.id, { admin: true, fullAdmin: false, permissions: [] });
      assert.equal(made.status, 200);
      assert.deepEqual(made.body, { userId: p.id, admin: true, fullAdmin: false, permissions: [] });
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: false, isLimitedAdmin: true, permissions: [] });
      assert.equal(locals(made)['auditSeverity'], 'warning', 'an admin with no permission alerts nobody');
      assert.deepEqual(locals(made)['auditDetail'], {
        person: p.email,
        added: [],
        removed: [],
        adminBefore: false,
        adminAfter: true,
        fullAdminBefore: false,
        fullAdminAfter: false,
      });
      assert.equal(await whitelist.isWhitelisted(p.email), true, 'his accountant account is as it was');

      assert.equal((await save(full, p.id, { admin: true, fullAdmin: false, permissions: ['screen.usage', 'screen.audit'] })).status, 200);
      assert.equal((await save(full, p.id, { admin: true, fullAdmin: false, permissions: [] })).status, 200);
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: false, isLimitedAdmin: true, permissions: [] }, 'no row is left, and he is still an admin');

      await grant(p.id, ['screen.usage', 'screen.audit']);
      const removed = await save(full, p.id, { admin: false, fullAdmin: false, permissions: [] });
      assert.equal(removed.status, 200);
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: false, isLimitedAdmin: false, permissions: [] });
      assert.equal(locals(removed)['auditSeverity'], 'warning');
      assert.deepEqual(locals(removed)['auditDetail'], {
        person: p.email,
        added: [],
        removed: ['screen.usage', 'screen.audit'],
        adminBefore: true,
        adminAfter: false,
        fullAdminBefore: false,
        fullAdminAfter: false,
      });
      assert.equal(await whitelist.isWhitelisted(p.email), true);
    });

    test('a permission for a person who is not an admin is refused and nothing is saved', async () => {
      const p = await person('not-admin-rows');
      const rows = await save(full, p.id, { admin: false, fullAdmin: false, permissions: ['screen.usage'] });
      assert.equal(rows.status, 400);
      assert.equal(rows.body?.code, 'not_admin');
      const fullLevel = await save(full, p.id, { admin: false, fullAdmin: true, permissions: [] });
      assert.equal(fullLevel.status, 400);
      assert.equal(fullLevel.body?.code, 'not_admin');
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: false, isLimitedAdmin: false, permissions: [] });
    });

    test('removing a full admin takes the full level away, and never from the last one', async () => {
      const p = await person('second-full');
      await makeFull(p.id);
      const removed = await save(full, p.id, { admin: false, fullAdmin: false, permissions: [] });
      assert.equal(removed.status, 200);
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: false, isLimitedAdmin: false, permissions: [] });
      assert.equal((locals(removed)['auditDetail'] as { fullAdminBefore: boolean }).fullAdminBefore, true);
    });

    test('a staff address gets no admin access', async () => {
      const p = await person('staff-rows');
      await accountantStaff.add(accountant, p.email, accountant);
      const refused = await save(full, p.id, { admin: true, fullAdmin: false, permissions: ['screen.usage'] });
      assert.equal(refused.status, 409);
      assert.equal(refused.body?.code, 'staff_address');
      const bare = await save(full, p.id, { admin: true, fullAdmin: false, permissions: [] });
      assert.equal(bare.status, 409, 'also an admin with no permission');
      assert.equal(bare.body?.code, 'staff_address');
      assert.deepEqual(await userPermissions.accessOfUser(p.id), { isAdmin: false, isLimitedAdmin: false, permissions: [] });
    });

    test('nobody changes his own access; an unknown person and a wrong body are refused', async () => {
      const own = await save(full, full, { admin: true, fullAdmin: false, permissions: [] });
      assert.equal(own.status, 400);
      assert.equal(own.body?.code, 'own_level');
      assert.equal((await users.getById(full))?.is_admin, true);
      assert.equal((await save(full, '00000000-0000-4000-8000-000000000000', { admin: true, fullAdmin: false, permissions: [] })).status, 404);
      assert.equal((await save(full, 'not-an-id', { admin: true, fullAdmin: false, permissions: [] })).status, 404);
      assert.equal((await save(full, limited, { level: 'viewer' })).status, 400);
      assert.equal((await save(full, limited, { admin: true, fullAdmin: false })).status, 400);
      assert.equal((await save(full, limited, { fullAdmin: false, permissions: [] })).status, 400, 'the body says whether the person is an admin');
    });

    test('adding the address of a person who already has an account makes him an admin and leaves his accountant account', async () => {
      const add = (body: Record<string, unknown>) => run([adminAccess.adminAddPerson], { realUserId: full, userId: full, method: 'POST', body });
      const acc = await person('add-accountant');
      await whitelist.add(acc.email, null, null);
      const asFull = await add({ email: acc.email, fullAdmin: true, permissions: [] });
      assert.equal(asFull.status, 409);
      assert.equal(asFull.body?.code, 'accountant_account');
      assert.deepEqual(await userPermissions.accessOfUser(acc.id), { isAdmin: false, isLimitedAdmin: false, permissions: [] }, 'a refused add changes nothing');

      const made = await add({ email: acc.email.toUpperCase(), name: 'Another Name', fullAdmin: false, permissions: [] });
      assert.equal(made.status, 200, 'the person was already known');
      assert.equal((made.body as unknown as { userId: string }).userId, acc.id, 'his own row, so his page opens');
      assert.deepEqual(await userPermissions.accessOfUser(acc.id), { isAdmin: false, isLimitedAdmin: true, permissions: [] });
      assert.equal(await whitelist.isWhitelisted(acc.email), true);
      assert.equal((await users.getById(acc.id))?.name, 'add-accountant', 'the name of a known person is not replaced');
      assert.equal(locals(made)['auditSeverity'], 'warning');
      assert.deepEqual((locals(made)['auditDetail'] as Record<string, unknown>)['adminAfter'], true);

      const again = await add({ email: acc.email, fullAdmin: false, permissions: ['screen.usage'] });
      assert.equal(again.status, 409);
      assert.equal(again.body?.code, 'already_listed');
      assert.deepEqual(await rowsOf(acc.id), [], 'a person who is already an admin is changed on his page only');

      const known = await person('add-known');
      const withRows = await add({ email: known.email, fullAdmin: false, permissions: ['screen.usage'] });
      assert.equal(withRows.status, 200);
      assert.deepEqual(await userPermissions.accessOfUser(known.id), { isAdmin: false, isLimitedAdmin: true, permissions: ['screen.usage'] });

      const staffMember = await person('add-staff');
      await accountantStaff.add(accountant, staffMember.email, accountant);
      const staffAdd = await add({ email: staffMember.email, fullAdmin: false, permissions: [] });
      assert.equal(staffAdd.status, 409);
      assert.equal(staffAdd.body?.code, 'staff_address');
      assert.deepEqual(await userPermissions.accessOfUser(staffMember.id), { isAdmin: false, isLimitedAdmin: false, permissions: [] });
    });

    test('an address that was added as an admin and never signed in is an admin at its first sign-in', async () => {
      const email = fresh('invited-admin');
      const add = await run([adminAccess.adminAddPerson], { realUserId: full, userId: full, method: 'POST', body: { email, fullAdmin: false, permissions: [] } });
      assert.equal(add.status, 201);
      const invited = await users.getByEmailAnyCase(email);
      assert.ok(invited);
      assert.equal(invited.google_sub, null);
      const signed = await users.signInByEmail({ googleSub: `sub-invited-admin-${stamp}`, email, name: 'Invited', pictureUrl: null });
      assert.equal(signed.id, invited.id, 'the sign-in joins the invited row');
      assert.deepEqual(await userPermissions.accessOfUser(signed.id), { isAdmin: false, isLimitedAdmin: true, permissions: [] });
      assert.equal((await run([guards.requireAnyAdmin], { realUserId: signed.id, userId: signed.id, method: 'GET', path: '/admin/x', query: {} })).passed, true);
    });

    test('adding a person by email: the invited row carries the rows, and never an accountant account', async () => {
      const email = fresh('added');
      const add = (body: Record<string, unknown>) => run([adminAccess.adminAddPerson], { realUserId: full, userId: full, method: 'POST', body });
      const created = await add({ email: email.toUpperCase(), fullAdmin: false, permissions: ['screen.accountants', 'view_as.start'] });
      assert.equal(created.status, 201);
      const row = await users.getByEmailAnyCase(email);
      assert.ok(row);
      assert.equal(row.google_sub, null, 'invited: no Google identity yet');
      assert.deepEqual(await rowsOf(row.id), ['screen.accountants', 'view_as.start']);
      assert.equal(await whitelist.isWhitelisted(email), false, 'adding creates no accountant account');
      assert.equal(locals(created)['auditSeverity'], 'warning', 'a few rows alert nobody');
      const withPreset = await add({ email: fresh('added-preset'), fullAdmin: false, permissions: [...catalog.PRESET_SEES_EVERYTHING] });
      assert.equal(withPreset.status, 201);
      assert.equal(locals(withPreset)['auditSeverity'], 'critical');

      const again = await add({ email, fullAdmin: false, permissions: ['screen.usage'] });
      assert.equal(again.status, 409);
      assert.equal(again.body?.code, 'already_listed');
      assert.equal((await add({ email: fresh('brokenadd'), fullAdmin: false, permissions: ['view_as.start'] })).body?.code, 'missing_requirement');
      assert.equal((await add({ email: 'not an email', fullAdmin: false, permissions: ['screen.usage'] })).status, 400);
      // The old form sent the accountant account with the add: the route no longer takes it.
      const withAccount = fresh('withaccount');
      assert.equal((await add({ email: withAccount, fullAdmin: false, permissions: ['screen.usage'], accountant: true })).status, 400);
      assert.equal(await users.getByEmailAnyCase(withAccount), null);
      assert.equal(await whitelist.isWhitelisted(withAccount), false);
      assert.equal(await users.getByEmailAnyCase(`brokenadd-${stamp}@test.invalid`), null, 'a refused add creates no row');

      const rowsOnly = fresh('added-limited');
      assert.equal((await add({ email: rowsOnly, fullAdmin: false, permissions: ['screen.usage'] })).status, 201);
      assert.deepEqual(await rowsOf((await users.getByEmailAnyCase(rowsOnly))!.id), ['screen.usage']);
      assert.equal(await whitelist.isWhitelisted(rowsOnly), false);

      // No permissions yet: the person is an admin who holds nothing, and nobody is alerted.
      const nothing = fresh('nothing');
      const bare = await add({ email: nothing, fullAdmin: false, permissions: [] });
      assert.equal(bare.status, 201);
      const bareRow = await users.getByEmailAnyCase(nothing);
      assert.ok(bareRow);
      assert.equal((bare.body as unknown as { userId: string }).userId, bareRow.id, 'the reply names the row, so the page of the person opens');
      assert.equal(bareRow.is_admin, false);
      assert.deepEqual(await userPermissions.accessOfUser(bareRow.id), { isAdmin: false, isLimitedAdmin: true, permissions: [] });
      assert.equal(await whitelist.isWhitelisted(nothing), false);
      assert.equal(locals(bare)['auditSeverity'], 'warning');

      const fullOne = fresh('added-full');
      const fullAdded = await add({ email: fullOne, fullAdmin: true, permissions: [] });
      assert.equal(fullAdded.status, 201);
      assert.equal((await users.getByEmailAnyCase(fullOne))?.is_admin, true);
      assert.equal(locals(fullAdded)['auditSeverity'], 'critical');
    });

    test('the list of permissions is served for the person page', async () => {
      const answer = await run([adminAccess.adminGetPermissionCatalog], { realUserId: full, userId: full, method: 'GET' });
      const body = answer.body as unknown as { permissions: unknown[]; sections: unknown[]; preset: string[] };
      assert.equal(body.permissions.length, 99);
      assert.equal(body.preset.length, 42);
      assert.ok(body.sections.length > 10);
    });

    test('the audit entry names the person as the target, with the rows added and taken away', async () => {
      const p = await person('audited');
      let finish: () => void = () => {};
      const req = {
        method: 'PUT',
        path: `/admin/users/${p.id}/permissions`,
        route: { path: '/admin/users/:userId/permissions' },
        params: { userId: p.id },
        body: { admin: true, fullAdmin: false, permissions: [] },
        realUserId: full,
      } as unknown as Request;
      const res = {
        statusCode: 200,
        // Taking a row away: a warning. (The full level or "sees everything" is critical and would email the full admins of this database.)
        locals: {
          auditSeverity: 'warning',
          auditTarget: { type: 'user', id: p.id },
          auditDetail: { person: p.email, added: [], removed: ['screen.usage'], fullAdminBefore: false, fullAdminAfter: false },
        },
        on(_event: string, cb: () => void) {
          finish = cb;
        },
      } as unknown as Response;
      auditAdminMutation(req, res);
      finish();
      interface AuditRow { action: string; severity: string; actor_user_id: string; target_type: string; detail: Record<string, unknown> }
      let row: AuditRow | undefined;
      for (let i = 0; i < 20 && !row; i++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        ({ rows: [row] } = await pool.query<AuditRow>("SELECT action, severity, actor_user_id, target_type, detail FROM audit_events WHERE target_id = $1 AND action = 'admin.permissions_set'", [p.id]));
      }
      assert.ok(row, 'the audit row was written');
      assert.equal(row.severity, 'warning');
      assert.equal(row.actor_user_id, full);
      assert.equal(row.target_type, 'user');
      assert.deepEqual(row.detail['removed'], ['screen.usage']);
      assert.deepEqual(row.detail['added'], []);
      assert.equal(row.detail['person'], p.email);
      assert.equal(row.detail['route'], 'PUT /admin/users/:userId/permissions');
    });
  });
});
