import crypto from 'node:crypto';
import type { Request, RequestHandler, Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env.js';
import type { UserRow } from '../db/types.js';
import * as accountantStaff from '../db/queries/accountantStaff.js';
import * as mondayAccounts from '../db/queries/mondayAccounts.js';
import * as users from '../db/queries/users.js';
import * as whitelist from '../db/queries/whitelist.js';
import { recordAudit } from '../audit/audit.js';
import { logger } from '../util/logger.js';
import type { AdminLevel } from './adminLevel.js';
import { adminLevelOfUser, loadAdminAccess, NO_PERMISSION_ERROR } from './permissions/access.js';
import { viewAsPermissionFor } from './permissions/viewAsMap.js';
import { evaluateImpersonationCookie, type ImpersonationCookieState } from './impersonationCookie.js';
import { verifyMondayLinkToken } from './mondayAuth.js';
import { READ_ONLY_ERROR, viewerMayRequest } from './viewerAccess.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Effective user set by requireAuth — the impersonated user while an admin is impersonating. */
      userId?: string;
      /** Real signed-in user; differs from userId only during impersonation or staff viewing. */
      realUserId?: string;
      /**
       * Set by resolveStaffViewer when the signed-in user is on an
       * accountant's staff list (openspec `accountant-employee-access`):
       * userId is then the accountant and the request may only read the
       * workspace (viewerReadOnlyGate). Undefined for everyone else.
       */
      viewerRole?: 'viewer';
      /**
       * The admin level of the REAL signed-in user (openspec
       * `granular-permissions`). Set by requireAuth while a view-as session
       * is active and by the guards of the admin routes (requireAdmin.ts);
       * undefined on every other request, so in his own workspace a limited
       * admin is an accountant like any other. Read it through
       * `can(req, key)` (permissions/access.ts).
       */
      adminLevel?: AdminLevel;
      /** The permissions the real user holds (set together with adminLevel). */
      adminPermissions?: ReadonlySet<string>;
      /**
       * On an admin route a limited admin passed: the key that let him pass.
       * A handler that serves more than one screen reads it to know which one.
       */
      passedBy?: string;
    }
  }
}

const SESSION_COOKIE = 'fm_session';
const STATE_COOKIE = 'fm_oauth_state';
const IMPERSONATION_COOKIE = 'fm_impersonate';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const STATE_TTL_MS = 10 * 60 * 1000;
// Sliding idle timeout: user activity re-issues the cookie with a fresh expiry
// (see requireAuth); it ends only after this long with none. Lower
// IMPERSONATION_IDLE_MINUTES to bound what a stolen admin cookie buys.
const IMPERSONATION_IDLE_MS = env.IMPERSONATION_IDLE_MINUTES * 60 * 1000;
// The browser must keep the cookie past its embedded expiry: only a cookie the
// server still receives can be told apart as "expired" (audited, reported to
// the workspace) rather than "never started".
const IMPERSONATION_COOKIE_MAX_AGE_MS = IMPERSONATION_IDLE_MS + 7 * 24 * 60 * 60 * 1000;

// Signs every auth cookie. Production must set it explicitly — a random
// per-process fallback would silently log everyone out on each restart and
// break the moment a second replica runs — so fail startup instead.
const sessionSecret = ((): string => {
  if (env.DASHBOARD_SESSION_SECRET) return env.DASHBOARD_SESSION_SECRET;
  if (env.NODE_ENV === 'production') {
    throw new Error('DASHBOARD_SESSION_SECRET must be set in production (random string, min 16 chars).');
  }
  logger.warn('DASHBOARD_SESSION_SECRET is not set — using a random per-process secret; sessions reset on every restart');
  return crypto.randomBytes(32).toString('hex');
})();

const IDENTITY_SCOPES = ['openid', 'email', 'profile'];

function loginRedirectUri(): string {
  return `${env.APP_BASE_URL}/api/auth/google/callback`;
}

function createLoginOAuthClient(): OAuth2Client {
  if (!env.GOOGLE_OAUTH_CLIENT_ID || !env.GOOGLE_OAUTH_CLIENT_SECRET) {
    throw new Error('Google sign-in is not configured (set GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET).');
  }
  return new OAuth2Client(env.GOOGLE_OAUTH_CLIENT_ID, env.GOOGLE_OAUTH_CLIENT_SECRET, loginRedirectUri());
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', sessionSecret).update(payload).digest('hex');
}

function timingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Origin to send the browser back to after the OAuth round-trip. In dev the
 * dashboard is the Vite server on GUI_PORT while the callback lands on this
 * backend (PORT), so we capture the origin login started from and finish
 * there. Only localhost origins are honored — anything else falls back to a
 * same-origin redirect — so this cannot become an open redirect in production.
 */
function loginReturnOrigin(req: Request): string {
  const referer = req.headers.referer;
  if (!referer) return '';
  try {
    const url = new URL(referer);
    if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') return '';
    if (url.origin === env.APP_BASE_URL) return '';
    return url.origin;
  } catch {
    return '';
  }
}

/**
 * Sets a short-lived signed CSRF state cookie (state + return origin) for an
 * OAuth redirect flow. `mondayLink` carries a monday link token (see
 * mondayAuth.ts) when the login was opened from the monday object's "link existing
 * account" popup.
 */
export function setOAuthStateCookie(res: Response, state: string, returnTo = '', mondayLink = ''): void {
  const payload = Buffer.from(JSON.stringify({ state, returnTo, mondayLink })).toString('base64url');
  res.cookie(STATE_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.APP_BASE_URL.startsWith('https://'),
    maxAge: STATE_TTL_MS,
    path: '/',
  });
}

/** Reads + clears the state cookie; returns its contents only if the signature checks out. */
export function consumeOAuthStateCookie(
  req: Request,
  res: Response,
): { state: string; returnTo: string; mondayLink: string } | null {
  const cookie = readCookie(req, STATE_COOKIE);
  res.clearCookie(STATE_COOKIE, { path: '/' });
  if (!cookie) return null;
  const [value, signature] = cookie.split('.');
  if (!value || !signature || !timingSafeEqual(signature, sign(value))) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, 'base64url').toString());
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as { state?: unknown }).state !== 'string' ||
      typeof (parsed as { returnTo?: unknown }).returnTo !== 'string'
    ) {
      return null;
    }
    const { state, returnTo, mondayLink } = parsed as { state: string; returnTo: string; mondayLink?: unknown };
    return { state, returnTo, mondayLink: typeof mondayLink === 'string' ? mondayLink : '' };
  } catch {
    return null;
  }
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return null;
}

/** Session cookie format: <userId>.<expiresAtMs>.<hmac of "userId.expiresAtMs">. */
function sessionUserId(req: Request): string | null {
  const cookie = readCookie(req, SESSION_COOKIE);
  if (!cookie) return null;
  const [userId, expiresAt, signature] = cookie.split('.');
  if (!userId || !expiresAt || !signature) return null;
  if (!/^\d+$/.test(expiresAt) || Number(expiresAt) < Date.now()) return null;
  if (!timingSafeEqual(signature, sign(`${userId}.${expiresAt}`))) return null;
  return userId;
}

/** The signed value of a session cookie for a user. Exported for the database tests of the access rules. */
export function sessionCookieValue(userId: string): string {
  const expiresAt = String(Date.now() + SESSION_TTL_MS);
  return `${userId}.${expiresAt}.${sign(`${userId}.${expiresAt}`)}`;
}

function setSessionCookie(res: Response, userId: string): void {
  res.cookie(SESSION_COOKIE, sessionCookieValue(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.APP_BASE_URL.startsWith('https://'),
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

/**
 * Impersonation cookie format: <adminUserId>.<targetUserId>.<expiresAtMs>.<hmac of the first three>.
 * The admin level is checked when the cookie is issued (POST /api/admin/impersonate) AND on every
 * request made under it (requireAuth): the cookie only takes effect when its adminUserId matches the
 * real session user and that user still holds an admin level.
 */
export function impersonationCookieValue(adminUserId: string, targetUserId: string): string {
  const expiresAt = String(Date.now() + IMPERSONATION_IDLE_MS);
  const payload = `${adminUserId}.${targetUserId}.${expiresAt}`;
  return `${payload}.${sign(payload)}`;
}

export function setImpersonationCookie(res: Response, adminUserId: string, targetUserId: string): void {
  res.cookie(IMPERSONATION_COOKIE, impersonationCookieValue(adminUserId, targetUserId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.APP_BASE_URL.startsWith('https://'),
    maxAge: IMPERSONATION_COOKIE_MAX_AGE_MS,
    path: '/',
  });
}

export function clearImpersonationCookie(res: Response): void {
  res.clearCookie(IMPERSONATION_COOKIE, { path: '/' });
}

function impersonationState(req: Request, realUserId: string): ImpersonationCookieState {
  return evaluateImpersonationCookie(
    readCookie(req, IMPERSONATION_COOKIE),
    realUserId,
    Date.now(),
    IMPERSONATION_IDLE_MS,
    sign,
    timingSafeEqual,
  );
}

/** Resolves the signed-in user plus the effective user (the impersonated one, when active). */
export function resolveIdentity(
  req: Request,
): { realUserId: string; effectiveUserId: string; impersonation: ImpersonationCookieState } | null {
  const realUserId = sessionUserId(req);
  if (!realUserId) return null;
  const impersonation = impersonationState(req, realUserId);
  return {
    realUserId,
    effectiveUserId: impersonation.state === 'active' ? impersonation.targetUserId : realUserId,
    impersonation,
  };
}

/** Expired view-as cookies already audited by this process (see requireAuth). */
const auditedExpiredCookies = new Set<string>();

/**
 * User activity slides the view-as session; the workspace's own traffic must
 * not, or an open tab would never idle out. The SPA marks its periodic
 * refreshes with X-FM-Background, and EventSource sets the SSE Accept header
 * by itself. (Not a security boundary — a client that drops the marker only
 * extends a session it could extend with real requests anyway.)
 */
function countsAsActivity(req: Request): boolean {
  if (req.headers['x-fm-background']) return false;
  return !(req.headers.accept ?? '').includes('text/event-stream');
}

/** The accountant the SPA believes it is showing: a header, or a query param on header-less URLs (SSE, downloads). */
function declaredViewAs(req: Request): string | null {
  const header = req.headers['x-fm-view-as'];
  if (typeof header === 'string' && header) return header;
  const query = req.query.viewAs;
  return typeof query === 'string' && query ? query : null;
}

/** GET /api/auth/google — kick off the Google sign-in consent redirect. */
export const startGoogleLogin: RequestHandler = (req, res) => {
  let oauth: OAuth2Client;
  try {
    oauth = createLoginOAuthClient();
  } catch (err) {
    res.status(503).json({ error: (err as Error).message });
    return;
  }
  const state = crypto.randomBytes(16).toString('hex');
  const mondayLink = typeof req.query.monday_link === 'string' ? req.query.monday_link : '';
  setOAuthStateCookie(res, state, loginReturnOrigin(req), mondayLink);
  res.redirect(oauth.generateAuthUrl({ scope: IDENTITY_SCOPES, state, prompt: 'select_account' }));
};

/** Bare-bones closing page for the monday "link account" popup (no SPA involved). */
function mondayLinkResultPage(ok: boolean): string {
  const message = ok
    ? 'החשבון קושר בהצלחה — אפשר לסגור את החלון ולחזור ל-monday. / Account linked — you can close this window and return to monday.'
    : 'קישור החשבון נכשל — סגרו את החלון ונסו שוב מתוך monday. / Linking failed — close this window and retry from monday.';
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>FiscalMind</title></head>
<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#070a14;color:#e8eaf2">
<p style="max-width:32rem;text-align:center;padding:1rem">${message}</p></body></html>`;
}

/** GET /api/auth/google/callback — code exchange, user upsert, session issue. */
export const googleLoginCallback: RequestHandler = async (req, res) => {
  const stateCookie = consumeOAuthStateCookie(req, res);
  const returnTo = stateCookie?.returnTo ?? '';

  const fail = (reason: string): void => {
    logger.warn('google login failed', { reason });
    res.redirect(`${returnTo}/?login_error=${encodeURIComponent(reason)}`);
  };

  const state = typeof req.query.state === 'string' ? req.query.state : null;
  const code = typeof req.query.code === 'string' ? req.query.code : null;
  if (!code || !state || !stateCookie) return fail('missing code or state');
  if (state !== stateCookie.state) return fail('state mismatch');

  const oauth = createLoginOAuthClient();
  const { tokens } = await oauth.getToken(code);
  if (!tokens.id_token) return fail('no id_token returned');

  const ticket = await oauth.verifyIdToken({ idToken: tokens.id_token, audience: env.GOOGLE_OAUTH_CLIENT_ID });
  const payload = ticket.getPayload();
  if (!payload?.sub || !payload.email) return fail('id_token missing sub/email');

  // The email is the identity (openspec `google-sign-in`): the row with this
  // email is signed in whether an earlier login, an admin invite or monday
  // created it; otherwise a new user is created. The Google sub is stored as
  // information only.
  const user = await users.signInByEmail({
    googleSub: payload.sub,
    email: payload.email,
    name: payload.name ?? null,
    pictureUrl: payload.picture ?? null,
  });
  // One-time admin bootstrap, Google-verified logins only (monday-reported
  // emails are unverified): while the DB has zero admins, an ADMIN_EMAILS
  // sign-in seeds the admin set. Afterwards admin access is DB-managed only.
  if (env.ADMIN_EMAILS.includes(user.email.toLowerCase())) {
    const granted = await users.bootstrapAdminsIfNone(env.ADMIN_EMAILS);
    if (granted.length > 0) logger.info('bootstrapped admins from ADMIN_EMAILS', { emails: granted });
  }
  setSessionCookie(res, user.id);

  // Login opened from the monday object's "link existing account" popup:
  // point the monday identity at this (Google-verified) user and show a
  // plain closing page instead of entering the SPA.
  if (stateCookie.mondayLink) {
    const link = verifyMondayLinkToken(stateCookie.mondayLink);
    if (!link) {
      logger.warn('monday account link failed', { reason: 'invalid or expired link token' });
      res.status(400).send(mondayLinkResultPage(false));
      return;
    }
    await mondayAccounts.upsert({
      mondayAccountId: link.accountId,
      mondayUserId: link.userId,
      userId: user.id,
      mondayEmail: user.email,
    });
    res.send(mondayLinkResultPage(true));
    return;
  }

  res.redirect(`${returnTo}/`);
};

export const logout: RequestHandler = (_req, res) => {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  clearImpersonationCookie(res);
  res.json({ ok: true });
};

export interface UserAccess {
  /** May this user into a workspace at all (admin, activated accountant, or staff viewer). */
  whitelisted: boolean;
  /** 'viewer' = an employee on an accountant's staff list, read-only (openspec `accountant-staff-access`). */
  role: 'accountant' | 'viewer';
  /** The accountant whose workspace a viewer sees; absent for everyone else. */
  viewingFor?: { id: string; email: string; name: string | null; hebrewName: string | null };
}

/**
 * The one answer to "may this person in, and as whom?", shared by every
 * sign-in surface (GET /api/me for the standalone app, POST /api/monday/session
 * and GET /api/monday/me for the monday object) so they can never disagree:
 * admin → activated (whitelisted_emails) → on an accountant's staff list.
 * Pass `allowViewer: false` to skip the staff step (an admin impersonating
 * someone is never a viewer).
 */
export async function resolveAccess(user: UserRow, opts: { allowViewer?: boolean } = {}): Promise<UserAccess> {
  // Any admin level (full or limited) may in, like an activated accountant.
  if ((await adminLevelOfUser(user.id)) !== 'none' || (await whitelist.isWhitelisted(user.email))) {
    return { whitelisted: true, role: 'accountant' };
  }
  if (opts.allowViewer === false) return { whitelisted: false, role: 'accountant' };
  const staff = await accountantStaff.findByEmail(user.email);
  const accountant = staff ? await users.getById(staff.accountant_user_id) : null;
  if (!accountant) return { whitelisted: false, role: 'accountant' };
  return {
    whitelisted: true,
    role: 'viewer',
    viewingFor: {
      id: accountant.id,
      email: accountant.email,
      name: accountant.name,
      hebrewName: accountant.hebrew_name ?? null,
    },
  };
}

/** GET /api/me — session + profile for the SPA. `user` is always the real signed-in user. */
export const me: RequestHandler = async (req, res) => {
  const identity = resolveIdentity(req);
  if (!identity) {
    res.json({ authenticated: false, envName: env.ENV_NAME ?? null });
    return;
  }
  const user = await users.getById(identity.realUserId);
  if (!user) {
    // Signed cookie for a deleted user — treat as signed out.
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    clearImpersonationCookie(res);
    res.json({ authenticated: false, envName: env.ENV_NAME ?? null });
    return;
  }

  const adminAccess = await loadAdminAccess(user.id);
  const adminLevel = adminAccess.level;
  const mayViewAs = adminLevel === 'full' || adminAccess.permissions.has('view_as.start');
  let impersonating: { id: string; email: string; name: string | null } | null = null;
  if (identity.effectiveUserId !== identity.realUserId) {
    const target = await users.getById(identity.effectiveUserId);
    if (!mayViewAs) {
      // The right to view as accountants was taken away while a session was open: the session is over.
      clearImpersonationCookie(res);
    } else if (target) {
      impersonating = { id: target.id, email: target.email, name: target.name };
    } else {
      // Impersonated user was deleted — drop the impersonation.
      clearImpersonationCookie(res);
    }
  }

  // An admin impersonating someone is never a staff viewer of anyone.
  const access = await resolveAccess(user, { allowViewer: !impersonating });
  res.json({
    authenticated: true,
    user: { id: user.id, email: user.email, name: user.name, pictureUrl: user.picture_url },
    // isAdmin = full admin only. adminLevel also names the limited admin
    // (openspec `granular-permissions`), with the permissions he holds (a
    // full admin holds all of them, so none is sent). ownWorkspace says that
    // the person is an activated accountant in his own right, so a limited
    // admin can be offered his own workspace next to the admin panel.
    isAdmin: user.is_admin,
    adminLevel,
    ...(adminLevel === 'limited' ? { permissions: [...adminAccess.permissions] } : {}),
    ownWorkspace: adminLevel !== 'full' && (await whitelist.isWhitelisted(user.email)),
    ...access,
    // Non-null on non-production stacks — the GUI shows an environment banner.
    envName: env.ENV_NAME ?? null,
    ...(impersonating ? { impersonating } : {}),
  });
};

export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    await authenticate(req, res, next);
  } catch (err) {
    next(err);
  }
};

async function authenticate(req: Request, res: Response, next: () => void): Promise<void> {
  const identity = resolveIdentity(req);
  if (!identity) {
    res.status(401).json({ error: 'Not authenticated.' });
    return;
  }
  const { impersonation } = identity;
  let effectiveUserId = identity.effectiveUserId;
  if (impersonation.state === 'active') {
    // A view-as session needs the CURRENT right to view as accountants
    // (openspec `admin-impersonation`): a full admin, or the "view as"
    // permission. The cookie alone is not enough, or a person whose right was
    // taken away would keep the session for as long as he keeps using it.
    const access = await loadAdminAccess(identity.realUserId);
    req.adminLevel = access.level;
    req.adminPermissions = access.permissions;
    if (access.level !== 'full' && !access.permissions.has('view_as.start')) {
      clearImpersonationCookie(res);
      const revokedCookie = readCookie(req, IMPERSONATION_COOKIE) ?? '';
      if (!auditedExpiredCookies.has(revokedCookie)) {
        if (auditedExpiredCookies.size >= 500) auditedExpiredCookies.clear();
        auditedExpiredCookies.add(revokedCookie);
        recordAudit({
          actorType: 'admin',
          action: 'admin.impersonation_expired',
          actorUserId: identity.realUserId,
          targetType: 'user',
          targetId: impersonation.targetUserId,
          detail: { reason: 'admin_access_removed' },
        });
        logger.warn('impersonation ended: the right to view as was removed', {
          adminUserId: identity.realUserId,
          targetUserId: impersonation.targetUserId,
        });
      }
      // The admin panel is answered under his own identity (its guards then
      // decide by what he still holds); everything else must not be served at all.
      // The level stays on the request only under a session: outside one he is
      // an accountant like any other in his own workspace.
      req.adminLevel = undefined;
      req.adminPermissions = undefined;
      if (!req.path.startsWith('/admin/')) {
        res.status(409).json({ error: 'The view-as session ended.', code: 'impersonation_ended' });
        return;
      }
      effectiveUserId = identity.realUserId;
    }
  }
  if (impersonation.state === 'expired') {
    clearImpersonationCookie(res);
    // The workspace fires its requests in parallel, so several carry the same
    // expired cookie before the clear lands — audit that cookie once.
    const expiredCookie = readCookie(req, IMPERSONATION_COOKIE) ?? '';
    if (!auditedExpiredCookies.has(expiredCookie)) {
      if (auditedExpiredCookies.size >= 500) auditedExpiredCookies.clear();
      auditedExpiredCookies.add(expiredCookie);
      recordAudit({
        actorType: 'admin',
        action: 'admin.impersonation_expired',
        actorUserId: identity.realUserId,
        targetType: 'user',
        targetId: impersonation.targetUserId,
        detail: { idleMinutes: env.IMPERSONATION_IDLE_MINUTES },
      });
      logger.info('impersonation expired', { adminUserId: identity.realUserId, targetUserId: impersonation.targetUserId });
    }
  } else if (
    impersonation.state === 'active' &&
    effectiveUserId !== identity.realUserId &&
    impersonation.refresh &&
    countsAsActivity(req)
  ) {
    setImpersonationCookie(res, identity.realUserId, impersonation.targetUserId);
  }
  // A workspace that still believes it is viewing as someone must never be
  // served under another identity (the admin's own after idle expiry or an
  // exit in another tab; another accountant's after a switch). The admin panel
  // is exempt so a new session can be started.
  const declared = declaredViewAs(req);
  if (declared && declared !== effectiveUserId && !req.path.startsWith('/admin/')) {
    res.status(409).json({ error: 'The view-as session ended.', code: 'impersonation_ended' });
    return;
  }
  req.userId = effectiveUserId;
  req.realUserId = identity.realUserId;
  next();
}

/**
 * The limited admin while he views as an accountant (openspec
 * `granular-permissions`): every request of the workspace and of the account
 * routes under the session needs the permission that viewAsMap.ts names for
 * it, and a request the map does not know is refused. The admin routes pass
 * here: each has its own guard (requireAdmin.ts). Runs right after
 * requireAuth, before the staff viewer is resolved, so differing ids here can
 * only mean a view-as session. It never acts in his own workspace (the ids are
 * equal there), so as an accountant in his own right he can do everything an
 * accountant can.
 */
export const adminViewerGate: RequestHandler = (req, res, next) => {
  if (req.realUserId !== req.userId && req.adminLevel === 'limited' && !req.path.startsWith('/admin/')) {
    const key = viewAsPermissionFor(req.method, req.path, { deleted: req.query['deleted'] });
    if (!key || !req.adminPermissions?.has(key)) {
      res.status(403).json(NO_PERMISSION_ERROR);
      return;
    }
  }
  next();
};

/**
 * Staff viewers (openspec `accountant-employee-access`): a signed-in user who
 * is neither an admin nor an activated accountant, but whose email is on an
 * accountant's staff list, acts as that accountant for reads — req.userId
 * becomes the accountant, so the workspace queries need no change — and is
 * marked req.viewerRole = 'viewer' for the read-only gate. Runs after
 * requireAuth and before requireWhitelisted; never during a view-as session.
 * The staff row is read per request, so removal takes effect on the next one.
 */
export const resolveStaffViewer: RequestHandler = async (req, res, next) => {
  try {
    if (req.realUserId !== req.userId) {
      next();
      return;
    }
    const user = await users.getById(req.realUserId!);
    if (!user || (await adminLevelOfUser(user.id)) !== 'none' || (await whitelist.isWhitelisted(user.email))) {
      next();
      return;
    }
    const staff = await accountantStaff.findByEmail(user.email);
    if (staff) {
      req.userId = staff.accountant_user_id;
      req.viewerRole = 'viewer';
    }
    next();
  } catch (err) {
    next(err);
  }
};

/** Refuses everything a staff viewer may not do (viewerAccess.ts); others pass untouched. */
export const viewerReadOnlyGate: RequestHandler = (req, res, next) => {
  if (req.viewerRole === 'viewer' && !viewerMayRequest(req.method, req.path)) {
    res.status(403).json(READ_ONLY_ERROR);
    return;
  }
  next();
};

/**
 * Paid-access gate, keyed on the REAL signed-in user: admins of either level
 * (full or limited) always pass (which
 * also covers impersonating a not-yet-whitelisted accountant); everyone else
 * needs their email in whitelisted_emails. Runs after requireAuth. A staff
 * viewer (resolveStaffViewer) passes on the strength of the staff row.
 */
export const requireWhitelisted: RequestHandler = async (req, res, next) => {
  try {
    if (req.viewerRole === 'viewer') {
      next();
      return;
    }
    const user = await users.getById(req.realUserId!);
    if (user && ((await adminLevelOfUser(user.id)) !== 'none' || (await whitelist.isWhitelisted(user.email)))) {
      next();
      return;
    }
    res.status(403).json({ error: 'This account is not activated. Contact the administrator for access.' });
  } catch (err) {
    next(err);
  }
};
