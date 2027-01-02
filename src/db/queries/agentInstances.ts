import { pool } from '../pool.js';
import type { AgentInstanceRow } from '../types.js';

/** Hebrew display name used when an instance of this type is provisioned. */
export const DEFAULT_INSTANCE_NAMES: Record<string, string> = {
  declaration_of_capital: 'הצהרת הון',
  annual_report_assistant: 'דוח שנתי',
  capital_declaration_formless: 'הצהרת הון ללא שאלון',
};

/**
 * The collection window (days) an instance of this type is created with
 * (openspec `collection-window`); the admin changes it per instance.
 */
const DEFAULT_COLLECTION_WINDOW_DAYS: Record<string, number> = {
  declaration_of_capital: 14,
  annual_report_assistant: 120,
  capital_declaration_formless: 14,
};
/** The window of a type that is not in the map: the column's own default (070). */
const FALLBACK_COLLECTION_WINDOW_DAYS = 14;

export async function listForUser(userId: string): Promise<AgentInstanceRow[]> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'SELECT * FROM agent_instances WHERE user_id = $1 AND enabled ORDER BY created_at ASC',
    [userId],
  );
  return rows;
}

/** Constrained to one user so API routes can't reach other accountants' instances. */
export async function getByIdForUser(id: string, userId: string): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'SELECT * FROM agent_instances WHERE id = $1 AND user_id = $2',
    [id, userId],
  );
  return rows[0] ?? null;
}

/**
 * Whether an instance whose id starts with `idPrefix` exists (a Twilio
 * friendly name may carry a cut id — src/twilio/numberOwnership.ts). At
 * least 8 hex characters: shorter prefixes are not looked up.
 */
export async function existsByIdPrefix(idPrefix: string): Promise<boolean> {
  const prefix = idPrefix.toLowerCase();
  if (!/^[0-9a-f]{8}[0-9a-f-]*$/.test(prefix)) return false;
  const { rows } = await pool.query<{ ok: boolean }>(
    'SELECT true AS ok FROM agent_instances WHERE id::text LIKE $1 LIMIT 1',
    [`${prefix}%`],
  );
  return rows.length > 0;
}

export async function getById(id: string): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>('SELECT * FROM agent_instances WHERE id = $1', [id]);
  return rows[0] ?? null;
}

export async function getByTypeForUser(userId: string, agentType: string): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'SELECT * FROM agent_instances WHERE user_id = $1 AND agent_type = $2',
    [userId, agentType],
  );
  return rows[0] ?? null;
}

/** Every accountant's enabled instance of one agent type — periodic whole-platform sweeps. */
export async function listEnabledByType(agentType: string): Promise<AgentInstanceRow[]> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'SELECT * FROM agent_instances WHERE agent_type = $1 AND enabled ORDER BY created_at ASC',
    [agentType],
  );
  return rows;
}

export type AgentInstanceWithClientCount = AgentInstanceRow & { client_count: number };

/**
 * Every instance on the platform (incl. disabled) with its client count —
 * the admin roster. Legacy CLI-era clients (NULL agent_instance_id) count
 * toward no instance.
 */
export async function listAllWithClientCounts(): Promise<AgentInstanceWithClientCount[]> {
  const { rows } = await pool.query<AgentInstanceWithClientCount>(
    `SELECT i.*, COUNT(c.id)::int AS client_count
     FROM agent_instances i
     LEFT JOIN clients c ON c.agent_instance_id = i.id AND c.deleted_at IS NULL AND c.is_test = false
     GROUP BY i.id
     ORDER BY i.created_at ASC`,
  );
  return rows;
}

/** All instances including disabled ones — admin panel only. */
export async function listAllForUser(userId: string): Promise<AgentInstanceRow[]> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'SELECT * FROM agent_instances WHERE user_id = $1 ORDER BY created_at ASC',
    [userId],
  );
  return rows;
}

/** Admin enablement: creates the instance on first enable (with its type's default window), re-enables a disabled one as it was. */
export async function enableInstance(userId: string, agentType: string): Promise<AgentInstanceRow> {
  const { rows } = await pool.query<AgentInstanceRow>(
    `INSERT INTO agent_instances (user_id, agent_type, name, collection_window_days)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, agent_type) DO UPDATE SET enabled = true, updated_at = now()
     RETURNING *`,
    [
      userId,
      agentType,
      DEFAULT_INSTANCE_NAMES[agentType] ?? agentType,
      DEFAULT_COLLECTION_WINDOW_DAYS[agentType] ?? FALLBACK_COLLECTION_WINDOW_DAYS,
    ],
  );
  const row = rows[0];
  if (!row) throw new Error('enableInstance: no row returned');
  return row;
}

/** Admin-owned tax year (agent types with collectsTaxYear); NULL falls back to the last concluded year. */
export async function setTaxYear(id: string, taxYear: number): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'UPDATE agent_instances SET tax_year = $2, updated_at = now() WHERE id = $1 RETURNING *',
    [id, taxYear],
  );
  return rows[0] ?? null;
}

/** Admin-set collection window in days (070): how long the agent chases a client after first contact. */
export async function setCollectionWindowDays(id: string, days: number): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'UPDATE agent_instances SET collection_window_days = $2, updated_at = now() WHERE id = $1 RETURNING *',
    [id, days],
  );
  return rows[0] ?? null;
}

/** Admin-set first-message approval (073): whether newly enrolled clients start paused with a held first message (true) or running with it queued (false). */
export async function setFirstMessageApproval(id: string, on: boolean): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'UPDATE agent_instances SET first_message_approval = $2, updated_at = now() WHERE id = $1 RETURNING *',
    [id, on],
  );
  return rows[0] ?? null;
}

/** Admin-owned own picture (061): the blob key of the uploaded icon, NULL to fall back to the app logo. */
export async function setLogoBlobKey(id: string, key: string | null): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'UPDATE agent_instances SET logo_blob_key = $2, updated_at = now() WHERE id = $1 RETURNING *',
    [id, key],
  );
  return rows[0] ?? null;
}

/** The instance whose current own picture has this blob key (public logo route). */
export async function getByLogoKey(key: string): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>('SELECT * FROM agent_instances WHERE logo_blob_key = $1', [key]);
  return rows[0] ?? null;
}

export type AgentInstanceWithSender = AgentInstanceRow & { phone_number: string };

/** Every instance that has a WhatsApp number — an app-logo change re-aligns each of their senders. */
export async function listWithSenders(): Promise<AgentInstanceWithSender[]> {
  const { rows } = await pool.query<AgentInstanceWithSender>(
    `SELECT i.*, s.phone_number
     FROM agent_instances i JOIN wa_senders s ON s.agent_instance_id = i.id
     ORDER BY i.created_at ASC`,
  );
  return rows;
}

/** Admin-owned pilot supervision flag (048): outbound messages need admin approval before sending. */
export async function setReviewMode(id: string, on: boolean): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'UPDATE agent_instances SET review_mode = $2, updated_at = now() WHERE id = $1 RETURNING *',
    [id, on],
  );
  return rows[0] ?? null;
}

/** Admin-owned emergency brake (048): silently stops planning + sending for all the instance's clients. */
export async function setAdminPaused(id: string, on: boolean): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'UPDATE agent_instances SET admin_paused = $2, updated_at = now() WHERE id = $1 RETURNING *',
    [id, on],
  );
  return rows[0] ?? null;
}

/** Replaces the instance's settings JSONB — shape owned by the agent type's Zod schema. */
export async function updateSettings(id: string, settings: Record<string, unknown>): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>(
    'UPDATE agent_instances SET settings = $2, updated_at = now() WHERE id = $1 RETURNING *',
    [id, JSON.stringify(settings)],
  );
  return rows[0] ?? null;
}

/**
 * Admin disablement. Never DELETE an instance — clients cascade off it, so a
 * delete would destroy the agent's client data; disabled instances just stop
 * being listed/resolvable and can be re-enabled with everything intact.
 */
export async function disableInstance(userId: string, agentType: string): Promise<AgentInstanceRow | null> {
  const { rows } = await pool.query<AgentInstanceRow>(
    `UPDATE agent_instances SET enabled = false, updated_at = now()
     WHERE user_id = $1 AND agent_type = $2 RETURNING *`,
    [userId, agentType],
  );
  return rows[0] ?? null;
}
