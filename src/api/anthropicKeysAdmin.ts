import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import * as keyRows from '../db/queries/accountantAnthropicKeys.js';
import * as accountantStaff from '../db/queries/accountantStaff.js';
import * as clients from '../db/queries/clients.js';
import * as users from '../db/queries/users.js';
import { looksLikeAnthropicKey, setKeyAside } from '../llm/anthropicKeys.js';
import { checkAnthropicKey, type KeyCheckResult } from '../llm/anthropicKeyCheck.js';
import { probeSetAsideKeys, recoverAccountantIfFree } from '../orchestration/outageRecovery.js';
import { env } from '../config/env.js';
import { logger } from '../util/logger.js';
import type { UserRow } from '../db/types.js';
import { keyHintFor } from './permissions/access.js';

/**
 * The admin side of an accountant's dedicated Anthropic keys (openspec
 * `accountant-anthropic-key`): read the state, save, remove and re-check a
 * key. All routes sit behind requireAdmin. No reply ever carries a key: the
 * page gets the last 4 characters, the dates and the set-aside state. The
 * request body field is named `apiKey`, which the admin audit masks
 * (audit/redact.ts).
 */

const UserParams = z.object({ userId: z.string().uuid() });
const SlotParams = UserParams.extend({ slot: z.enum(['main', 'backup']) });
const SaveBody = z.object({ apiKey: z.string().min(1).max(400) }).strict();

/** Why a request was refused, for the page's own wording. */
type RefusalCode = 'unavailable' | 'not_a_key' | 'admin_key' | 'main_first' | 'same_key' | 'refused' | 'unreachable' | 'remove_backup_first' | 'no_key';

function refuse(res: Response, status: number, code: RefusalCode, error: string, extra: { kind?: string | null; detail?: string } = {}): void {
  res.status(status).json({ error, code, ...extra });
}

/**
 * The accountant a key route acts on, or null after the refusal was sent:
 * dedicated keys exist only where the deployment can call Anthropic, and only
 * for an accountant — not an admin account, not a staff viewer.
 */
async function accountantOf(userId: string, res: Response): Promise<UserRow | null> {
  const target = await users.getById(userId);
  if (!target) {
    res.status(404).json({ error: 'Accountant not found.' });
    return null;
  }
  if (!(await canHaveKeys(target))) {
    refuse(res, 400, 'unavailable', 'Dedicated Anthropic keys are not available for this account.');
    return null;
  }
  return target;
}

async function canHaveKeys(target: UserRow): Promise<boolean> {
  if (!env.ANTHROPIC_API_KEY || target.is_admin) return false;
  return (await accountantStaff.findByEmail(target.email.toLowerCase())) === null;
}

async function keysReply(target: UserRow, req: Request) {
  const available = await canHaveKeys(target);
  const states = await keyRows.getState(target.id);
  const main = states.find((s) => s.slot === 'main') ?? null;
  const backup = states.find((s) => s.slot === 'backup') ?? null;
  const since = main?.createdAt ?? backup?.createdAt ?? null;
  const [totals, waiting] = await Promise.all([
    since ? keyRows.totalsOnKeys(target.id, since) : null,
    states.length > 0 ? clients.listOutageHeldForUser(target.id) : [],
  ]);
  const view = (s: keyRows.KeyState | null) =>
    s && {
      // Without the permission to change the keys a person sees that the key exists, never its last characters (openspec `granular-permissions`).
      hint: keyHintFor(req, s.hint),
      setAt: s.setAt,
      setAside: s.rejectedAt ? { kind: s.rejectedKind, error: s.rejectedError, at: s.rejectedAt, lastCheckedAt: s.lastCheckedAt } : null,
      calls: totals?.byHint.get(s.hint)?.calls ?? 0,
      cost: totals?.byHint.get(s.hint)?.cost ?? 0,
    };
  const usable = states.filter((s) => s.rejectedAt === null).length;
  return {
    available,
    dedicatedSince: since,
    main: view(main),
    backup: view(backup),
    totals: { calls: totals?.calls ?? 0, cost: totals?.cost ?? 0 },
    genericCallsSince: totals?.genericCalls ?? 0,
    // Clients of this accountant whose work waits; shown while no key is usable.
    waitingClients: states.length > 0 && usable === 0 ? waiting.filter((c) => c.outage_held_provider === 'anthropic').length : 0,
  };
}

function checkRefusal(res: Response, check: Extract<KeyCheckResult, { ok: false }>): void {
  if (check.kind === null) {
    refuse(res, 400, 'unreachable', 'The key could not be checked: Anthropic did not answer.', { kind: null, detail: check.error.slice(0, 600) });
    return;
  }
  refuse(res, 400, 'refused', 'Anthropic refused this key.', { kind: check.kind, detail: check.error.slice(0, 600) });
}

async function recoverQuietly(userId: string): Promise<void> {
  try {
    await recoverAccountantIfFree(userId);
  } catch (err) {
    logger.error('accountant recovery after a key change failed', err, { userId });
  }
}

/** GET /api/admin/accountants/:userId/anthropic-keys — the state of the accountant's dedicated keys, never a key. */
export const adminGetAnthropicKeys: RequestHandler = async (req, res) => {
  const params = UserParams.safeParse(req.params);
  const target = params.success ? await users.getById(params.data.userId) : null;
  if (!target) {
    res.status(404).json({ error: 'Accountant not found.' });
    return;
  }
  res.json(await keysReply(target, req));
};

/**
 * PUT /api/admin/accountants/:userId/anthropic-keys/:slot — save or replace a
 * key. The key is checked with one minimal Anthropic call first; a key
 * Anthropic refuses is not stored and the slot keeps what it had. A saved key
 * ends the slot's set-aside state, and an accountant whose work was waiting
 * for a key is recovered.
 */
export const adminSaveAnthropicKey: RequestHandler = async (req, res) => {
  const params = SlotParams.safeParse(req.params);
  const body = SaveBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: 'Expected { apiKey } for the main or the backup key.' });
    return;
  }
  const { userId, slot } = params.data;
  const target = await accountantOf(userId, res);
  if (!target) return;
  const apiKey = body.data.apiKey.trim();
  const shape = looksLikeAnthropicKey(apiKey);
  if (shape === 'admin_key') return refuse(res, 400, 'admin_key', 'An Anthropic admin key cannot make model calls. Use an API key.');
  if (shape === 'not_a_key') return refuse(res, 400, 'not_a_key', 'This is not an Anthropic API key.');
  const stored = await keyRows.listForUser(userId);
  if (slot === 'backup' && !stored.some((k) => k.slot === 'main')) return refuse(res, 400, 'main_first', 'Save a main key first.');
  if (stored.some((k) => k.slot !== slot && k.apiKey === apiKey)) return refuse(res, 400, 'same_key', 'The main key and the backup key must be different.');

  const hint = apiKey.slice(-4);
  const check = await checkAnthropicKey(apiKey, { userId, hint });
  if (!check.ok) return checkRefusal(res, check);

  await keyRows.upsert({ userId, slot, apiKey, setBy: req.realUserId ?? null });
  res.locals.auditDetail = { accountant: target.email, slot, keyHint: hint };
  logger.info('dedicated anthropic key saved', { adminUserId: req.realUserId, targetUserId: userId, slot, hint });
  await recoverQuietly(userId);
  res.json(await keysReply(target, req));
};

/**
 * DELETE /api/admin/accountants/:userId/anthropic-keys/:slot — remove a key.
 * The main key cannot go while a backup key is stored. Removing the last key
 * puts the accountant back on the generic key, and work of theirs that was
 * waiting for a key is recovered.
 */
export const adminRemoveAnthropicKey: RequestHandler = async (req, res) => {
  const params = SlotParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: 'Unknown key.' });
    return;
  }
  const { userId, slot } = params.data;
  const target = await users.getById(userId);
  if (!target) {
    res.status(404).json({ error: 'Accountant not found.' });
    return;
  }
  const states = await keyRows.getState(userId);
  const key = states.find((s) => s.slot === slot);
  if (!key) return refuse(res, 404, 'no_key', 'No key is stored in this slot.');
  if (slot === 'main' && states.some((s) => s.slot === 'backup')) {
    return refuse(res, 400, 'remove_backup_first', 'Remove the backup key first, or replace the main key.');
  }
  await keyRows.remove(userId, slot);
  res.locals.auditDetail = { accountant: target.email, slot, keyHint: key.hint, lastKey: states.length === 1 };
  logger.warn('dedicated anthropic key removed', { adminUserId: req.realUserId, targetUserId: userId, slot, hint: key.hint, lastKey: states.length === 1 });
  await recoverQuietly(userId);
  res.json(await keysReply(target, req));
};

/**
 * POST /api/admin/accountants/:userId/anthropic-keys/:slot/check — "check
 * again": one check call with the stored key, at once. A set-aside key that
 * answers is used again (and the accountant's waiting work is recovered); a
 * key in use that Anthropic now refuses is set aside.
 */
export const adminCheckAnthropicKey: RequestHandler = async (req, res) => {
  const params = SlotParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: 'Unknown key.' });
    return;
  }
  const { userId, slot } = params.data;
  const target = await accountantOf(userId, res);
  if (!target) return;
  const stored = (await keyRows.listForUser(userId)).find((k) => k.slot === slot);
  if (!stored) return refuse(res, 404, 'no_key', 'No key is stored in this slot.');
  let check: { ok: boolean; kind?: string | null; error?: string };
  if (stored.apiKey === null) {
    check = { ok: false, kind: 'unreadable', error: 'The stored key cannot be read. Replace it.' };
  } else if (stored.rejectedAt) {
    const outcome = (await probeSetAsideKeys({ userId, slot }))[0];
    check = outcome?.result === 'restored' ? { ok: true } : { ok: false, error: outcome?.error ?? 'The key could not be checked.' };
  } else {
    const result = await checkAnthropicKey(stored.apiKey, { userId, hint: stored.hint });
    if (!result.ok && result.kind !== null) await setKeyAside(userId, slot, stored.hint, result.kind, result.error);
    check = result.ok ? { ok: true } : { ok: false, kind: result.kind, error: result.error.slice(0, 600) };
  }
  res.locals.auditDetail = { accountant: target.email, slot, keyHint: stored.hint, ok: check.ok };
  logger.info('dedicated anthropic key checked by an admin', { adminUserId: req.realUserId, targetUserId: userId, slot, hint: stored.hint, ok: check.ok });
  res.json({ ...(await keysReply(target, req)), check });
};
