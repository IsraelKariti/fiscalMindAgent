/**
 * The read-only admin against a real database (openspec
 * `admin-viewer-permissions`): the admin gate, the gate of a view-as session,
 * the per-request check of a view-as session, and the stored rules of a
 * person's access. The gates read the users row on every request, so a pure
 * test cannot cover them. Runs only through `npm run test:db` (or with
 * DB_TESTS=1) against the local stack's DATABASE_URL with migration 116
 * applied; every row it creates uses a unique @test.invalid address and is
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

describe('the read-only admin (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let users: typeof import('../src/db/queries/users.js');
  let whitelist: typeof import('../src/db/queries/whitelist.js');
  let accountantStaff: typeof import('../src/db/queries/accountantStaff.js');
  let auth: typeof import('../src/api/auth.js');
  let requireAdmin: RequestHandler;
  let activateAccountant: typeof import('../src/api/accountantActivation.js')['activateAccountant'];

  const stamp = Date.now();
  const emails: string[] = [];
  const fresh = (tag: string): string => {
    const e = `${tag}-${stamp}@test.invalid`;
    emails.push(e);
    return e;
  };
  let full: string;
  let viewer: string;
  let viewerAccountant: string;
  let accountant: string;
  let plain: string;

  /** A signed-in request of `realUserId`; with `viewAs` it also carries a valid view-as cookie for that accountant. */
  const signedIn = (realUserId: string, method: string, path: string, viewAs?: string): Partial<Request> => {
    const cookies = [`fm_session=${encodeURIComponent(auth.sessionCookieValue(realUserId))}`];
    if (viewAs) cookies.push(`fm_impersonate=${encodeURIComponent(auth.impersonationCookieValue(realUserId, viewAs))}`);
    return { method, path, headers: { cookie: cookies.join('; ') } };
  };
  /** The chain of router.ts up to the paid-access gate. */
  const chain = (): RequestHandler[] => [auth.requireAuth, auth.adminViewerGate, auth.resolveStaffViewer, auth.viewerReadOnlyGate, auth.requireWhitelisted];

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    users = await import('../src/db/queries/users.js');
    whitelist = await import('../src/db/queries/whitelist.js');
    accountantStaff = await import('../src/db/queries/accountantStaff.js');
    auth = await import('../src/api/auth.js');
    ({ requireAdmin } = await import('../src/api/requireAdmin.js'));
    ({ activateAccountant } = await import('../src/api/accountantActivation.js'));

    const make = async (tag: string): Promise<string> =>
      (await users.signInByEmail({ googleSub: `sub-${tag}-${stamp}`, email: fresh(tag), name: tag, pictureUrl: null })).id;
    full = await make('full');
    viewer = await make('viewer');
    viewerAccountant = await make('viewer-accountant');
    accountant = await make('accountant');
    plain = await make('plain');
    await users.setAdminLevel(full, 'full');
    await users.setAdminLevel(viewer, 'viewer');
    await users.setAdminLevel(viewerAccountant, 'viewer');
    await whitelist.add(`viewer-accountant-${stamp}@test.invalid`, null, null);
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

  describe('the admin gate', () => {
    const admin = (realUserId: string, method: string, path: string) => run([requireAdmin], { realUserId, userId: realUserId, method, path });

    test('a full admin reads and changes', async () => {
      assert.equal((await admin(full, 'GET', '/admin/llm-budget')).passed, true);
      const put = await admin(full, 'PUT', '/admin/llm-budget');
      assert.equal(put.passed, true);
      assert.equal(put.req.adminLevel, 'full');
      assert.equal(put.req.adminViewOnly, undefined);
    });

    test('a read-only admin reads, and is refused a change as "view only"', async () => {
      const get = await admin(viewer, 'GET', '/admin/llm-budget');
      assert.equal(get.passed, true);
      assert.equal(get.req.adminViewOnly, true);
      const put = await admin(viewer, 'PUT', '/admin/llm-budget');
      assert.equal(put.passed, false);
      assert.equal(put.status, 403);
      assert.equal(put.body?.code, 'read_only');
      assert.equal((await admin(viewer, 'POST', '/admin/llm-calls/c1/rerun')).body?.code, 'read_only');
      assert.equal((await admin(viewer, 'PUT', '/admin/users/u1/admin-access')).body?.code, 'read_only');
    });

    test('a read-only admin starts and stops a view-as session', async () => {
      assert.equal((await admin(viewer, 'POST', '/admin/impersonate')).passed, true);
      assert.equal((await admin(viewer, 'POST', '/admin/impersonate/stop')).passed, true);
    });

    test('a person with no admin level is refused as "admin access required", also when he is an accountant', async () => {
      for (const id of [plain, accountant]) {
        const get = await admin(id, 'GET', '/admin/llm-budget');
        assert.equal(get.passed, false);
        assert.equal(get.status, 403);
        assert.equal(get.body?.code, undefined);
        assert.equal(get.body?.error, 'Admin access required.');
      }
    });

    test('a change of the level takes effect on the next request', async () => {
      const id = (await users.signInByEmail({ googleSub: `sub-moving-${stamp}`, email: fresh('moving'), name: null, pictureUrl: null })).id;
      assert.equal((await admin(id, 'GET', '/admin/people')).passed, false);
      await users.setAdminLevel(id, 'viewer');
      assert.equal((await admin(id, 'GET', '/admin/people')).passed, true);
      await users.setAdminLevel(id, 'none');
      assert.equal((await admin(id, 'GET', '/admin/people')).passed, false);
    });
  });

  describe('a view-as session of a read-only admin', () => {
    test('reads of the workspace and of the account routes pass, with the accountant as the effective user', async () => {
      const get = await run(chain(), signedIn(viewer, 'GET', '/agents/a1/clients/c1', accountant));
      assert.equal(get.passed, true);
      assert.equal(get.req.userId, accountant);
      assert.equal(get.req.realUserId, viewer);
      assert.equal(get.req.adminViewOnly, true);
      assert.equal(get.req.viewerRole, undefined, 'not a staff viewer: test and deleted clients stay visible');
      assert.equal((await run(chain(), signedIn(viewer, 'GET', '/staff', accountant))).passed, true);
    });

    test('every change is refused as "view only", the conversation-flow actions included', async () => {
      const writes: [string, string][] = [
        ['PUT', '/agents/a1/clients/c1/pause'],
        ['POST', '/agents/a1/clients/c1/send-now'],
        ['POST', '/agents/a1/clients/c1/redraft'],
        ['POST', '/agents/a1/clients'],
        ['DELETE', '/agents/a1/clients/c1'],
        ['POST', '/staff'],
        ['PUT', '/agents/a1/client-sources/settings'],
      ];
      for (const [method, path] of writes) {
        const answer = await run(chain(), signedIn(viewer, method, path, accountant));
        assert.equal(answer.passed, false, `${method} ${path}`);
        assert.equal(answer.status, 403);
        assert.equal(answer.body?.code, 'read_only');
      }
    });

    test('the reads that hand out a credential are refused', async () => {
      for (const path of ['/google-connection/picker', '/google-connection/url', '/monday-connection/url', '/agents/a1/client-sources/google/spreadsheets/s1/meta']) {
        const answer = await run(chain(), signedIn(viewer, 'GET', path, accountant));
        assert.equal(answer.passed, false, path);
        assert.equal(answer.body?.code, 'read_only');
      }
    });

    test('a full admin under view-as still changes', async () => {
      const put = await run(chain(), signedIn(full, 'PUT', '/agents/a1/clients/c1/pause', accountant));
      assert.equal(put.passed, true);
      assert.equal(put.req.adminViewOnly, undefined);
      assert.equal((await run(chain(), signedIn(full, 'GET', '/google-connection/picker', accountant))).passed, true);
    });

    test('in his own workspace a read-only admin who is an accountant changes like any accountant', async () => {
      const post = await run(chain(), signedIn(viewerAccountant, 'POST', '/agents/a1/clients'));
      assert.equal(post.passed, true);
      assert.equal(post.req.userId, viewerAccountant);
      assert.equal(post.req.adminViewOnly, undefined);
      assert.equal((await run(chain(), signedIn(viewerAccountant, 'GET', '/google-connection/picker'))).passed, true);
    });
  });

  describe('a view-as session needs a current admin level', () => {
    test('a former admin who is an accountant: the session ends, his own workspace still works', async () => {
      const id = (await users.signInByEmail({ googleSub: `sub-former-${stamp}`, email: fresh('former'), name: null, pictureUrl: null })).id;
      await whitelist.add(`former-${stamp}@test.invalid`, null, null);
      await users.setAdminLevel(id, 'viewer');
      assert.equal((await run(chain(), signedIn(id, 'GET', '/agents/a1/clients', accountant))).passed, true);

      await users.setAdminLevel(id, 'none');
      for (const [method, path] of [['GET', '/agents/a1/clients'], ['PUT', '/agents/a1/clients/c1/pause']] as const) {
        const answer = await run(chain(), signedIn(id, method, path, accountant));
        assert.equal(answer.passed, false, `${method} ${path}`);
        assert.equal(answer.status, 409);
        assert.equal(answer.body?.code, 'impersonation_ended');
        assert.ok(answer.clearedCookies.includes('fm_impersonate'));
      }
      const own = await run(chain(), signedIn(id, 'POST', '/agents/a1/clients'));
      assert.equal(own.passed, true);
      assert.equal(own.req.userId, id);
    });

    test('a former full admin: the change he sends under the open session is not served', async () => {
      const id = (await users.signInByEmail({ googleSub: `sub-exfull-${stamp}`, email: fresh('exfull'), name: null, pictureUrl: null })).id;
      await whitelist.add(`exfull-${stamp}@test.invalid`, null, null);
      await users.setAdminLevel(id, 'full');
      assert.equal((await run(chain(), signedIn(id, 'DELETE', '/agents/a1/clients/c1', accountant))).passed, true, 'while he is a full admin the change passes');
      await users.setAdminLevel(id, 'none');
      const answer = await run(chain(), signedIn(id, 'DELETE', '/agents/a1/clients/c1', accountant));
      assert.equal(answer.status, 409);
      assert.equal(answer.body?.code, 'impersonation_ended');
    });

    test('lowered from full to read-only during a session: the next change is refused as "view only"', async () => {
      const id = (await users.signInByEmail({ googleSub: `sub-lowered-${stamp}`, email: fresh('lowered'), name: null, pictureUrl: null })).id;
      await users.setAdminLevel(id, 'full');
      assert.equal((await run(chain(), signedIn(id, 'PUT', '/agents/a1/clients/c1/pause', accountant))).passed, true);
      await users.setAdminLevel(id, 'viewer');
      const answer = await run(chain(), signedIn(id, 'PUT', '/agents/a1/clients/c1/pause', accountant));
      assert.equal(answer.status, 403);
      assert.equal(answer.body?.code, 'read_only');
      assert.equal((await run(chain(), signedIn(id, 'GET', '/agents/a1/clients', accountant))).passed, true);
    });

    test('the admin panel is answered under his own identity, and refused there', async () => {
      const id = (await users.signInByEmail({ googleSub: `sub-panel-${stamp}`, email: fresh('panel'), name: null, pictureUrl: null })).id;
      const answer = await run([...chain().slice(0, 2), requireAdmin], signedIn(id, 'GET', '/admin/people', accountant));
      assert.equal(answer.status, 403);
      assert.equal(answer.body?.error, 'Admin access required.');
      assert.equal(answer.req.userId, id);
    });
  });

  describe('the stored rules of a person access', () => {
    test('a person is never both a full admin and a read-only admin', async () => {
      await assert.rejects(pool.query('UPDATE users SET is_admin = true, is_admin_viewer = true WHERE id = $1', [plain]));
      const row = await users.setAdminLevel(plain, 'full');
      assert.equal(row?.is_admin, true);
      assert.equal(row?.is_admin_viewer, false);
      const lowered = await users.setAdminLevel(plain, 'viewer');
      assert.equal(lowered?.is_admin, false);
      assert.equal(lowered?.is_admin_viewer, true);
      await users.setAdminLevel(plain, 'none');
    });

    test('only full admins count as admins and receive the alerts', async () => {
      const countBefore = await users.countAdmins();
      const id = (await users.signInByEmail({ googleSub: `sub-count-${stamp}`, email: fresh('count'), name: null, pictureUrl: null })).id;
      await users.setAdminLevel(id, 'viewer');
      assert.equal(await users.countAdmins(), countBefore, 'a read-only admin does not count');
      const recipients = (await users.listAdminEmails()).map((e) => e.toLowerCase());
      assert.ok(recipients.includes(`full-${stamp}@test.invalid`));
      assert.equal(recipients.includes(`count-${stamp}@test.invalid`), false);
      assert.equal(recipients.includes(`viewer-${stamp}@test.invalid`), false);
    });

    test('the account of a person with an admin level is not deleted', async () => {
      assert.equal(await users.deleteById(viewer), null);
      assert.equal(await users.deleteById(full), null);
      assert.ok(await users.getById(viewer));
    });

    test('an invited person keeps the read-only level through the first sign-in', async () => {
      const email = fresh('invited-viewer');
      const invited = await users.createInvited(email, null);
      assert.ok(invited);
      await users.setAdminLevel(invited.id, 'viewer');
      assert.equal(await users.hasSignedIn(email), false);
      const signed = await users.signInByEmail({ googleSub: `sub-iv-${stamp}`, email, name: 'Invited', pictureUrl: null });
      assert.equal(signed.id, invited.id);
      assert.equal(signed.is_admin_viewer, true);
      assert.equal(signed.is_admin, false);
    });

    test('the staff list check sees both admin levels', async () => {
      assert.equal(await users.hasAdminLevelByEmail(`VIEWER-${stamp}@test.invalid`), true);
      assert.equal(await users.hasAdminLevelByEmail(`full-${stamp}@test.invalid`), true);
      assert.equal(await users.hasAdminLevelByEmail(`accountant-${stamp}@test.invalid`), false);
    });

    test('activation: accepted for a read-only admin, refused for a full admin and for a staff address', async () => {
      const ok = await activateAccountant(`viewer-${stamp}@test.invalid`, null, null);
      assert.equal(ok.ok, true);
      assert.equal(await whitelist.isWhitelisted(`viewer-${stamp}@test.invalid`), true);
      await whitelist.remove(`viewer-${stamp}@test.invalid`);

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
    const setLevel = (actor: string, userId: string, level: unknown) =>
      run([adminAccess.adminSetAdminAccess], { realUserId: actor, userId: actor, method: 'PUT', params: { userId }, body: { level } });
    const locals = (answer: { req: Request }): Record<string, unknown> => (answer.req.res?.locals ?? {}) as Record<string, unknown>;
    const newPerson = async (tag: string): Promise<{ id: string; email: string }> => {
      const email = fresh(tag);
      return { id: (await users.signInByEmail({ googleSub: `sub-${tag}-${stamp}`, email, name: tag, pictureUrl: null })).id, email };
    };

    test('giving the read-only level is stored and marked critical; lowering it is a warning', async () => {
      const person = await newPerson('level');
      const given = await setLevel(full, person.id, 'viewer');
      assert.equal(given.status, 200);
      assert.equal((await users.getById(person.id))?.is_admin_viewer, true);
      assert.equal(locals(given)['auditSeverity'], 'critical');
      assert.deepEqual(locals(given)['auditTarget'], { type: 'user', id: person.id });
      assert.deepEqual(locals(given)['auditDetail'], { person: person.email, from: 'none', to: 'viewer' });

      const lowered = await setLevel(full, person.id, 'none');
      assert.equal(lowered.status, 200);
      assert.equal((await users.getById(person.id))?.is_admin_viewer, false);
      assert.equal(locals(lowered)['auditSeverity'], 'warning');
    });

    test('the read-only level goes together with an accountant account; the full level does not', async () => {
      const person = await newPerson('combo');
      await whitelist.add(person.email, null, null);
      assert.equal((await setLevel(full, person.id, 'viewer')).status, 200);
      const refused = await setLevel(full, person.id, 'full');
      assert.equal(refused.status, 409);
      assert.equal(refused.body?.code, 'accountant_account');
      const row = await users.getById(person.id);
      assert.equal(row?.is_admin, false);
      assert.equal(row?.is_admin_viewer, true, 'a refused change leaves the level as it was');
    });

    test('a staff address gets no admin level', async () => {
      const person = await newPerson('staff-level');
      await accountantStaff.add(accountant, person.email, accountant);
      const refused = await setLevel(full, person.id, 'viewer');
      assert.equal(refused.status, 409);
      assert.equal(refused.body?.code, 'staff_address');
      assert.equal((await users.getById(person.id))?.is_admin_viewer, false);
    });

    test('nobody changes his own level; an unknown person and an unknown level are refused', async () => {
      const own = await setLevel(full, full, 'none');
      assert.equal(own.status, 400);
      assert.equal(own.body?.code, 'own_level');
      assert.equal((await users.getById(full))?.is_admin, true);
      assert.equal((await setLevel(full, '00000000-0000-4000-8000-000000000000', 'viewer')).status, 404);
      assert.equal((await setLevel(full, 'not-an-id', 'viewer')).status, 404);
      assert.equal((await setLevel(full, viewer, 'owner')).status, 400);
    });

    test('adding a person by email: the invited row carries the level and the accountant account', async () => {
      const email = fresh('added');
      const add = (body: Record<string, unknown>) => run([adminAccess.adminAddPerson], { realUserId: full, userId: full, method: 'POST', body });
      const created = await add({ email: email.toUpperCase(), level: 'viewer', accountant: true });
      assert.equal(created.status, 201);
      const row = await users.getByEmailAnyCase(email);
      assert.ok(row);
      assert.equal(row.google_sub, null, 'invited: no Google identity yet');
      assert.equal(row.is_admin_viewer, true);
      assert.equal(await whitelist.isWhitelisted(email), true);
      assert.equal(locals(created)['auditSeverity'], 'critical');

      const again = await add({ email, level: 'viewer', accountant: false });
      assert.equal(again.status, 409);
      assert.equal(again.body?.code, 'already_listed');
      assert.equal((await add({ email: fresh('nothing'), level: 'none', accountant: false })).body?.code, 'nothing_chosen');
      assert.equal((await add({ email: fresh('fullacc'), level: 'full', accountant: true })).body?.code, 'full_admin');
      assert.equal((await add({ email: 'not an email', level: 'viewer', accountant: false })).status, 400);

      const viewerOnly = fresh('added-viewer');
      assert.equal((await add({ email: viewerOnly, level: 'viewer', accountant: false })).status, 201);
      assert.equal((await users.getByEmailAnyCase(viewerOnly))?.is_admin_viewer, true);
      assert.equal(await whitelist.isWhitelisted(viewerOnly), false);
    });

    test('the audit entry names the person as the target, with the levels before and after', async () => {
      const person = await newPerson('audited');
      let finish: () => void = () => {};
      const req = {
        method: 'PUT',
        path: `/admin/users/${person.id}/admin-access`,
        route: { path: '/admin/users/:userId/admin-access' },
        params: { userId: person.id },
        body: { level: 'none' },
        realUserId: full,
      } as unknown as Request;
      const res = {
        statusCode: 200,
        // A lowering: a warning. (A raise is critical and would email the full admins of this database.)
        locals: { auditSeverity: 'warning', auditTarget: { type: 'user', id: person.id }, auditDetail: { person: person.email, from: 'viewer', to: 'none' } },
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
        ({ rows: [row] } = await pool.query<AuditRow>("SELECT action, severity, actor_user_id, target_type, detail FROM audit_events WHERE target_id = $1 AND action = 'admin.access_level_set'", [person.id]));
      }
      assert.ok(row, 'the audit row was written');
      assert.equal(row.severity, 'warning');
      assert.equal(row.actor_user_id, full);
      assert.equal(row.target_type, 'user');
      assert.equal(row.detail['from'], 'viewer');
      assert.equal(row.detail['to'], 'none');
      assert.equal(row.detail['person'], person.email);
      assert.equal(row.detail['route'], 'PUT /admin/users/:userId/admin-access');
    });
  });
});
