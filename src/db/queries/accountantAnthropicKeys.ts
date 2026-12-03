import { decryptSecret, encryptSecret } from '../../crypto/secretBox.js';
import { pool } from '../pool.js';

/**
 * The dedicated Anthropic API keys of an accountant (openspec
 * `accountant-anthropic-key`, migration 089): a main key and an optional
 * backup key. The keys are encrypted at rest (secretBox) and this module is
 * the only place that reads the column: `listForUser` hands the plain keys to
 * the call path, every other function returns states without a key.
 */

export type KeySlot = 'main' | 'backup';

/** Why a key is set aside: Anthropic's refusal, or a stored value this deployment cannot decrypt. */
export type KeyRejectionKind = 'auth' | 'billing' | 'quota' | 'rate_limit' | 'unreadable';

interface StoredRow {
  user_id: string;
  slot: KeySlot;
  api_key: string;
  key_hint: string;
  created_at: Date;
  set_at: Date;
  rejected_at: Date | null;
  rejected_kind: KeyRejectionKind | null;
  rejected_error: string | null;
  last_checked_at: Date | null;
}

/** One key as the call path needs it. `apiKey` is null when the stored value cannot be decrypted. */
export interface KeyWithSecret {
  userId: string;
  slot: KeySlot;
  apiKey: string | null;
  hint: string;
  rejectedAt: Date | null;
  rejectedKind: KeyRejectionKind | null;
  rejectedError: string | null;
}

/** One key as the admin page shows it: never the key itself. */
export interface KeyState {
  userId: string;
  slot: KeySlot;
  hint: string;
  createdAt: Date;
  setAt: Date;
  rejectedAt: Date | null;
  rejectedKind: KeyRejectionKind | null;
  rejectedError: string | null;
  lastCheckedAt: Date | null;
}

const ERROR_CAP = 600;

/** Main first: the order calls try the keys in. */
const SLOT_ORDER = `CASE slot WHEN 'main' THEN 0 ELSE 1 END`;

function withSecret(row: StoredRow): KeyWithSecret {
  let apiKey: string | null;
  try {
    apiKey = decryptSecret(row.api_key);
  } catch {
    // A database copied to a deployment with another SECRET_ENC_KEY: the key
    // is unusable here, never a reason to fail the caller.
    apiKey = null;
  }
  return {
    userId: row.user_id,
    slot: row.slot,
    apiKey,
    hint: row.key_hint,
    rejectedAt: row.rejected_at,
    rejectedKind: row.rejected_kind,
    rejectedError: row.rejected_error,
  };
}

function stateOf(row: Omit<StoredRow, 'api_key'>): KeyState {
  return {
    userId: row.user_id,
    slot: row.slot,
    hint: row.key_hint,
    createdAt: row.created_at,
    setAt: row.set_at,
    rejectedAt: row.rejected_at,
    rejectedKind: row.rejected_kind,
    rejectedError: row.rejected_error,
    lastCheckedAt: row.last_checked_at,
  };
}

const STATE_COLUMNS = 'user_id, slot, key_hint, created_at, set_at, rejected_at, rejected_kind, rejected_error, last_checked_at';

/** The accountant's keys with their plain values, main first. The call path only. */
export async function listForUser(userId: string): Promise<KeyWithSecret[]> {
  const { rows } = await pool.query<StoredRow>(`SELECT * FROM accountant_anthropic_keys WHERE user_id = $1 ORDER BY ${SLOT_ORDER}`, [userId]);
  return rows.map(withSecret);
}

/** The accountant's keys without their values, main first. */
export async function getState(userId: string): Promise<KeyState[]> {
  const { rows } = await pool.query<Omit<StoredRow, 'api_key'>>(
    `SELECT ${STATE_COLUMNS} FROM accountant_anthropic_keys WHERE user_id = $1 ORDER BY ${SLOT_ORDER}`,
    [userId],
  );
  return rows.map(stateOf);
}

/**
 * Saves the key of a slot. A replacement keeps `created_at` (since when the
 * slot is filled), resets `set_at` and ends a set-aside state: the caller
 * checked the new key with Anthropic first.
 */
export async function upsert(args: { userId: string; slot: KeySlot; apiKey: string; setBy: string | null }): Promise<void> {
  await pool.query(
    `INSERT INTO accountant_anthropic_keys (user_id, slot, api_key, key_hint, set_by)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, slot) DO UPDATE
       SET api_key = EXCLUDED.api_key, key_hint = EXCLUDED.key_hint, set_by = EXCLUDED.set_by, set_at = now(),
           rejected_at = NULL, rejected_kind = NULL, rejected_error = NULL, last_checked_at = NULL`,
    [args.userId, args.slot, encryptSecret(args.apiKey), args.apiKey.slice(-4), args.setBy],
  );
}

export async function remove(userId: string, slot: KeySlot): Promise<boolean> {
  const { rowCount } = await pool.query('DELETE FROM accountant_anthropic_keys WHERE user_id = $1 AND slot = $2', [userId, slot]);
  return (rowCount ?? 0) > 0;
}

/**
 * Sets a key aside. The hint guard stops a late call that still holds an old
 * key from setting aside the key that replaced it; a key that is already set
 * aside is left as it is. True only when this call changed the row.
 */
export async function markSetAside(userId: string, slot: KeySlot, hint: string, kind: KeyRejectionKind, error: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `UPDATE accountant_anthropic_keys
     SET rejected_at = now(), rejected_kind = $4, rejected_error = $5
     WHERE user_id = $1 AND slot = $2 AND key_hint = $3 AND rejected_at IS NULL`,
    [userId, slot, hint, kind, error.slice(0, ERROR_CAP)],
  );
  return (rowCount ?? 0) > 0;
}

/** A check call got an answer: the key is used again. True when it was set aside. */
export async function clearSetAside(userId: string, slot: KeySlot): Promise<boolean> {
  const { rowCount } = await pool.query(
    `UPDATE accountant_anthropic_keys
     SET rejected_at = NULL, rejected_kind = NULL, rejected_error = NULL, last_checked_at = now()
     WHERE user_id = $1 AND slot = $2 AND rejected_at IS NOT NULL`,
    [userId, slot],
  );
  return (rowCount ?? 0) > 0;
}

/**
 * A check call failed: the key stays set aside with the new error and time.
 * `kind` is null when the failure says nothing new about the key (Anthropic
 * was unreachable): the stored reason stays.
 */
export async function noteCheckFailure(userId: string, slot: KeySlot, kind: KeyRejectionKind | null, error: string): Promise<void> {
  await pool.query(
    `UPDATE accountant_anthropic_keys
     SET rejected_kind = COALESCE($3, rejected_kind), rejected_error = $4, last_checked_at = now()
     WHERE user_id = $1 AND slot = $2 AND rejected_at IS NOT NULL`,
    [userId, slot, kind, error.slice(0, ERROR_CAP)],
  );
}

/** Every set-aside key a check call can restore (an unreadable one cannot), with its value; all accountants or one. */
export async function listSetAside(userId?: string): Promise<KeyWithSecret[]> {
  const { rows } = await pool.query<StoredRow>(
    `SELECT * FROM accountant_anthropic_keys
     WHERE rejected_at IS NOT NULL AND rejected_kind <> 'unreadable' AND ($1::uuid IS NULL OR user_id = $1)
     ORDER BY user_id, ${SLOT_ORDER}`,
    [userId ?? null],
  );
  return rows.map(withSecret);
}

/** Whether any key waits for a check: the probe tick asks before doing anything. */
export async function countSetAside(): Promise<number> {
  const { rows } = await pool.query<{ count: string }>(
    `SELECT count(*) AS count FROM accountant_anthropic_keys WHERE rejected_at IS NOT NULL AND rejected_kind <> 'unreadable'`,
  );
  return Number(rows[0]?.count ?? 0);
}

/** An accountant whose dedicated keys are all set aside: their Anthropic work waits. */
export interface KeyHeldAccountant {
  userId: string;
  email: string;
  name: string | null;
  /** The main key's rejection (the reason the admin reads first). */
  kind: KeyRejectionKind;
  error: string | null;
  /** Since when no key is usable: the latest rejection of the accountant's keys. */
  since: Date;
  waitingClients: number;
}

export async function listKeyHeldAccountants(): Promise<KeyHeldAccountant[]> {
  const { rows } = await pool.query<{
    user_id: string;
    email: string;
    name: string | null;
    kind: KeyRejectionKind;
    error: string | null;
    since: Date;
    waiting: string;
  }>(
    `SELECT k.user_id, u.email, COALESCE(w.hebrew_name, u.name) AS name,
            (array_agg(k.rejected_kind ORDER BY ${SLOT_ORDER}))[1] AS kind,
            (array_agg(k.rejected_error ORDER BY ${SLOT_ORDER}))[1] AS error,
            max(k.rejected_at) AS since,
            (SELECT count(*) FROM clients c WHERE c.user_id = k.user_id AND c.outage_held_at IS NOT NULL) AS waiting
     FROM accountant_anthropic_keys k
     JOIN users u ON u.id = k.user_id
     LEFT JOIN whitelisted_emails w ON w.email = lower(u.email)
     GROUP BY k.user_id, u.email, u.name, w.hebrew_name
     HAVING bool_and(k.rejected_at IS NOT NULL)
     ORDER BY max(k.rejected_at)`,
  );
  return rows.map((r) => ({
    userId: r.user_id,
    email: r.email,
    name: r.name,
    kind: r.kind,
    error: r.error,
    since: r.since,
    waitingClients: Number(r.waiting),
  }));
}

export interface KeyTotals {
  /** Calls and recorded cost per key ending, since the accountant got a main key. */
  byHint: Map<string, { calls: number; cost: number }>;
  calls: number;
  cost: number;
  /** Anthropic calls of the accountant that STARTED after the accountant got a main key and went out on the generic key. Expected: 0. */
  genericCalls: number;
}

/**
 * What the app recorded on the accountant's dedicated keys since `since`
 * (the main row's created_at), and the check number of the "never the
 * generic key" rule. A call counts by its start time (created_at minus its
 * duration): a call already running on the generic key when the first key
 * was saved started before the accountant had a key.
 */
export async function totalsOnKeys(userId: string, since: Date): Promise<KeyTotals> {
  const [marked, generic] = await Promise.all([
    pool.query<{ hint: string; calls: string; cost: string | null }>(
      `SELECT dedicated_key_hint AS hint, count(*) AS calls, SUM(cost)::float8 AS cost
       FROM llm_calls
       WHERE user_id = $1 AND dedicated_key_hint IS NOT NULL AND created_at >= $2
       GROUP BY dedicated_key_hint`,
      [userId, since],
    ),
    pool.query<{ count: string }>(
      `SELECT count(*) AS count
       FROM llm_calls
       WHERE user_id = $1 AND provider = 'anthropic' AND dedicated_key_hint IS NULL
         AND created_at - make_interval(secs => COALESCE(duration_ms, 0) / 1000.0) > $2`,
      [userId, since],
    ),
  ]);
  const byHint = new Map<string, { calls: number; cost: number }>();
  let calls = 0;
  let cost = 0;
  for (const row of marked.rows) {
    const entry = { calls: Number(row.calls), cost: Number(row.cost ?? 0) || 0 };
    byHint.set(row.hint, entry);
    calls += entry.calls;
    cost += entry.cost;
  }
  return { byHint, calls, cost, genericCalls: Number(generic.rows[0]?.count ?? 0) };
}
