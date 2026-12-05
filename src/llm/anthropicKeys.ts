import type * as KeyRows from '../db/queries/accountantAnthropicKeys.js';
import * as users from '../db/queries/users.js';
import { raiseAlert } from '../alerts/raiseAlert.js';
import { recordAudit, type AuditEvent } from '../audit/audit.js';
import { logger } from '../util/logger.js';
import { OUTAGE_KIND_LABELS_HE, type AccountantKeyState, type DedicatedKey, type DedicatedKeySlot, type KeyScopedKind, type RejectedKey } from './outageRules.js';

/**
 * The dedicated Anthropic keys of an accountant on the call path (openspec
 * `accountant-anthropic-key`): which key a request may use, and what happens
 * to a key Anthropic refused. The secrets come from one query module
 * (db/queries/accountantAnthropicKeys.ts) and never leave this process.
 *
 * That module is loaded on first use, not at import: it pulls in the secret
 * encryption (crypto/secretBox.ts), which validates SECRET_ENC_KEY when it
 * loads. generate.ts imports this file, and the evals harness and the pure
 * tests import generate.ts without a real encryption key — they never reach a
 * dedicated key (file sink, no accountant), so they must not need one.
 */
const keyRowsModule = (): Promise<typeof KeyRows> => import('../db/queries/accountantAnthropicKeys.js');

/** Hebrew names of the two slots, for the alert titles. */
export const KEY_SLOT_LABELS_HE: Record<DedicatedKeySlot, string> = { main: 'מפתח ראשי', backup: 'מפתח גיבוי' };

/**
 * A value that can be an Anthropic API key for model calls: `sk-ant-…`, and
 * not an admin key (`sk-ant-admin…`, which Anthropic refuses for messages).
 * The caller trims first. Pure.
 */
export function looksLikeAnthropicKey(value: string): 'ok' | 'not_a_key' | 'admin_key' {
  if (value.startsWith('sk-ant-admin')) return 'admin_key';
  if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(value)) return 'not_a_key';
  return 'ok';
}

/** The rows of an accountant as the key state of a call. Pure, so the tests pin the order and the states. */
export function keyStateOf(userId: string, rows: readonly KeyRows.KeyWithSecret[]): AccountantKeyState {
  if (rows.length === 0) return { dedicated: false };
  const usable: DedicatedKey[] = [];
  const rejected: RejectedKey[] = [];
  // Main first, whatever order the rows came in.
  for (const row of [...rows].sort((a, b) => (a.slot === b.slot ? 0 : a.slot === 'main' ? -1 : 1))) {
    if (row.apiKey === null) {
      rejected.push({ slot: row.slot, hint: row.hint, kind: 'unreadable', error: row.rejectedError ?? 'the stored key cannot be read', at: row.rejectedAt });
    } else if (row.rejectedAt) {
      rejected.push({ slot: row.slot, hint: row.hint, kind: row.rejectedKind ?? 'auth', error: row.rejectedError ?? '', at: row.rejectedAt });
    } else {
      usable.push({ slot: row.slot, apiKey: row.apiKey, hint: row.hint });
    }
  }
  return { dedicated: true, userId, usable, rejected };
}

/**
 * The keys a call of this accountant may use, read from the database every
 * time and never cached: a cache would leave a window in which a process
 * still sends on the generic key after the first key was saved. A stored key
 * this deployment cannot decrypt is marked set aside (kind `unreadable`).
 */
export async function resolveAnthropicKeys(userId: string): Promise<AccountantKeyState> {
  const keyRows = await keyRowsModule();
  const rows = await keyRows.listForUser(userId);
  for (const row of rows) {
    if (row.apiKey === null && !row.rejectedAt) {
      logger.error('dedicated anthropic key cannot be decrypted — set aside', undefined, { userId, slot: row.slot, hint: row.hint });
      await keyRows.markSetAside(userId, row.slot, row.hint, 'unreadable', 'the stored key cannot be read (SECRET_ENC_KEY differs from the one that encrypted it)');
    }
  }
  return keyStateOf(userId, rows);
}

/** One alert as raiseAlert takes it. */
type AlertToRaise = Parameters<typeof raiseAlert>[0];

/**
 * What a set-aside key reports (openspec `accountant-anthropic-key`): one
 * audit row, one warning alert for the key, and one critical alert when the
 * accountant has no usable key left. The key is named by its slot and last 4
 * characters only. Pure, so the tests pin that no report can carry a key.
 */
export function keyRejectionReports(args: {
  userId: string;
  accountant: string;
  slot: DedicatedKeySlot;
  hint: string;
  kind: KeyScopedKind;
  message: string;
  usableLeft: number;
}): { audit: AuditEvent; alerts: AlertToRaise[] } {
  const { userId, accountant, slot, hint, kind, usableLeft } = args;
  const error = args.message.slice(0, 600);
  const alerts: AlertToRaise[] = [
    {
      rule: 'llm.dedicated_key_rejected',
      scopeKey: `${userId}:${slot}`,
      severity: 'warning',
      title: `${accountant}: ${KEY_SLOT_LABELS_HE[slot]} של Anthropic הושבת — ${OUTAGE_KIND_LABELS_HE[kind]}`,
      detail: { userId, accountant, slot, keyHint: hint, kind, usableLeft, error },
      throttleMinutes: 60,
    },
  ];
  if (usableLeft === 0) {
    alerts.push({
      rule: 'llm.accountant_keys_unusable',
      scopeKey: userId,
      severity: 'critical',
      title: `${accountant}: אין מפתח Anthropic שמיש — העבודה של רואה החשבון ממתינה`,
      detail: { userId, accountant, kind, error },
      throttleMinutes: 60,
    });
  }
  return {
    audit: {
      actorType: 'system',
      action: 'llm.dedicated_key_rejected',
      severity: 'warning',
      targetType: 'user',
      targetId: userId,
      detail: { accountant, slot, keyHint: hint, kind, usableLeft, error },
    },
    alerts,
  };
}

/**
 * Sets a rejected key aside and tells the admin (openspec
 * `accountant-anthropic-key`): one audit row and one warning alert per key,
 * and one critical alert when the accountant has no usable key left. Only
 * the call that changed the row reports — a second process hitting the same
 * rejection changes nothing. Never throws: the call path must go on.
 */
export async function setKeyAside(userId: string, slot: DedicatedKeySlot, hint: string, kind: KeyScopedKind, message: string): Promise<void> {
  try {
    const keyRows = await keyRowsModule();
    const changed = await keyRows.markSetAside(userId, slot, hint, kind, message);
    if (!changed) return;
    const [user, states] = await Promise.all([users.getById(userId), keyRows.getState(userId)]);
    const accountant = user?.hebrew_name ?? user?.name ?? user?.email ?? userId;
    const usableLeft = states.filter((s) => s.rejectedAt === null).length;
    logger.warn('dedicated anthropic key set aside', { userId, slot, hint, kind, usableLeft, error: message.slice(0, 300) });
    const reports = keyRejectionReports({ userId, accountant, slot, hint, kind, message, usableLeft });
    recordAudit(reports.audit);
    for (const alert of reports.alerts) await raiseAlert(alert);
  } catch (err) {
    logger.error('could not record the set-aside dedicated key', err, { userId, slot, hint });
  }
}
