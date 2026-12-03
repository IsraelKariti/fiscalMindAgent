import { pool } from '../pool.js';
import type { ClientDocumentRow, DocumentStatus, ResolutionEvidence, RetirementReplacement } from '../types.js';

export async function getForClient(id: string, clientId: string): Promise<ClientDocumentRow | null> {
  const { rows } = await pool.query<ClientDocumentRow>(
    'SELECT * FROM client_documents WHERE id = $1 AND client_id = $2',
    [id, clientId],
  );
  return rows[0] ?? null;
}

export async function listForClient(clientId: string): Promise<ClientDocumentRow[]> {
  const { rows } = await pool.query<ClientDocumentRow>(
    'SELECT * FROM client_documents WHERE client_id = $1 ORDER BY created_at, id',
    [clientId],
  );
  return rows;
}

export async function insert(args: {
  clientId: string;
  name: string;
  description?: string | null;
  /** Catalog type the row instantiates; omit for ad-hoc (accountant-added) rows. */
  typeKey?: string | null;
  /** The paper of the type (openspec `document-papers`); omit for a type without papers. */
  paperKey?: string | null;
  /** Seeding status; defaults to 'pending' (catalog seeding passes 'unresolved'). */
  status?: DocumentStatus;
}): Promise<ClientDocumentRow> {
  const { rows } = await pool.query<ClientDocumentRow>(
    `INSERT INTO client_documents (client_id, name, description, type_key, paper_key, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [args.clientId, args.name, args.description ?? null, args.typeKey ?? null, args.paperKey ?? null, args.status ?? 'pending'],
  );
  const row = rows[0];
  if (!row) throw new Error('insert client document: no row returned');
  return row;
}

export interface DocumentPatch {
  name?: string;
  description?: string | null;
  status?: DocumentStatus;
  /** null clears the evidence behind an agent-made resolution (the accountant reopened the row). */
  resolutionEvidence?: null;
}

/** Updates only the provided fields; returns the updated row (null if the document isn't the client's). */
export async function updateForClient(
  id: string,
  clientId: string,
  patch: DocumentPatch,
): Promise<ClientDocumentRow | null> {
  const sets: string[] = [];
  const values: unknown[] = [id, clientId];
  for (const field of ['name', 'description', 'status'] as const) {
    if (patch[field] !== undefined) {
      values.push(patch[field]);
      sets.push(`${field} = $${values.length}`);
    }
  }
  if (patch.resolutionEvidence === null) sets.push('resolution_evidence = NULL');
  if (sets.length === 0) {
    const { rows } = await pool.query<ClientDocumentRow>(
      'SELECT * FROM client_documents WHERE id = $1 AND client_id = $2',
      [id, clientId],
    );
    return rows[0] ?? null;
  }
  const { rows } = await pool.query<ClientDocumentRow>(
    `UPDATE client_documents SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 AND client_id = $2 RETURNING *`,
    values,
  );
  return rows[0] ?? null;
}

export async function removeForClient(id: string, clientId: string): Promise<boolean> {
  const { rowCount } = await pool.query('DELETE FROM client_documents WHERE id = $1 AND client_id = $2', [
    id,
    clientId,
  ]);
  return (rowCount ?? 0) > 0;
}

export async function markCollected(clientId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  // Status-guarded: an unresolved/not_required row (capital-declaration intake)
  // must first be resolved to pending, and 'approved' is never downgraded.
  await pool.query(
    `UPDATE client_documents SET status = 'collected', updated_at = now()
     WHERE client_id = $1 AND id = ANY($2::uuid[]) AND status IN ('pending', 'claimed')`,
    [clientId, ids],
  );
}

/** Records a client's no-file delivery claim; only pending rows move (never downgrades collected). */
export async function markClaimed(clientId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await pool.query(
    `UPDATE client_documents SET status = 'claimed', updated_at = now()
     WHERE client_id = $1 AND id = ANY($2::uuid[]) AND status = 'pending'`,
    [clientId, ids],
  );
}

/**
 * Intake resolution (capital declaration): the client stated the asset doesn't
 * apply. Only an 'unresolved' row moves, and never without the client
 * statement it rests on. Returns null when the row isn't the client's
 * unresolved row.
 */
export async function resolveNotRequired(
  id: string,
  clientId: string,
  evidence: ResolutionEvidence,
): Promise<ClientDocumentRow | null> {
  const { rows } = await pool.query<ClientDocumentRow>(
    `UPDATE client_documents SET status = 'not_required', resolution_evidence = $3, updated_at = now()
     WHERE id = $1 AND client_id = $2 AND status = 'unresolved' RETURNING *`,
    [id, clientId, JSON.stringify(evidence)],
  );
  return rows[0] ?? null;
}

/** One concrete document instance a resolution/addition creates. */
export interface DocumentInstance {
  name: string;
  description: string | null;
  /** The client says the office already holds this document — the row starts as 'claimed' (awaits the accountant), not 'pending'. */
  alreadyProvided?: boolean;
  /** The paper of the type this instance stands for (openspec `document-papers`); null/omitted for a type without papers. */
  paperKey?: string | null;
}

/**
 * Intake resolution (capital declaration): one 'unresolved' catalog row becomes
 * 1..N concrete pending documents — the first instance renames the row itself,
 * extras insert sibling rows sharing its type_key — atomically, so a crash
 * can't leave half the client's cars on the checklist. A 'not_required' row is
 * also a valid target (the client corrected themselves — "actually I do have a
 * car"); its old evidence is cleared. An instance the client says the office
 * already holds starts as 'claimed' instead of 'pending'. `evidence` is the
 * client statement a planner resolution rests on, stored on every resulting
 * row (null for the questionnaire / accountant paths). Returns all resulting
 * rows in instance order, or null when the target isn't the client's resolvable row.
 */
export async function resolveRequired(
  id: string,
  clientId: string,
  instances: DocumentInstance[],
  evidence: ResolutionEvidence | null = null,
): Promise<ClientDocumentRow[] | null> {
  if (instances.length === 0) throw new Error('resolveRequired: at least one instance is required');
  const conn = await pool.connect();
  try {
    await conn.query('BEGIN');
    const first = instances[0]!;
    const evidenceJson = evidence === null ? null : JSON.stringify(evidence);
    const { rows: updated } = await conn.query<ClientDocumentRow>(
      `UPDATE client_documents
       SET status = $5, name = $3, description = $4, resolution_evidence = $6, paper_key = $7, updated_at = now()
       WHERE id = $1 AND client_id = $2 AND status IN ('unresolved', 'not_required') RETURNING *`,
      [id, clientId, first.name, first.description, first.alreadyProvided ? 'claimed' : 'pending', evidenceJson, first.paperKey ?? null],
    );
    const head = updated[0];
    if (!head) {
      await conn.query('ROLLBACK');
      return null;
    }
    const result = [head];
    for (const instance of instances.slice(1)) {
      const { rows } = await conn.query<ClientDocumentRow>(
        `INSERT INTO client_documents (client_id, name, description, type_key, paper_key, status, resolution_evidence)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [clientId, instance.name, instance.description, head.type_key, instance.paperKey ?? null, instance.alreadyProvided ? 'claimed' : 'pending', evidenceJson],
      );
      if (rows[0]) result.push(rows[0]);
    }
    await conn.query('COMMIT');
    return result;
  } catch (err) {
    await conn.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * Instance addition after resolution (capital declaration): inserts sibling
 * rows next to an already-resolved catalog row — the requirements-ladder
 * escalation ("can't find the contract" → assessment + Tabu rows) and late
 * discoveries ("actually there's a third account"). The anchor must be the
 * client's own catalog row that already left 'unresolved'; the new rows share
 * its type_key. `evidence` is the client statement a planner addition rests
 * on, stored on every created row. Returns the created rows in instance
 * order, or null when the anchor doesn't qualify.
 */
export async function addInstances(
  anchorId: string,
  clientId: string,
  instances: DocumentInstance[],
  evidence: ResolutionEvidence | null = null,
): Promise<ClientDocumentRow[] | null> {
  if (instances.length === 0) throw new Error('addInstances: at least one instance is required');
  const conn = await pool.connect();
  try {
    await conn.query('BEGIN');
    const { rows: anchors } = await conn.query<ClientDocumentRow>(
      `SELECT * FROM client_documents
       WHERE id = $1 AND client_id = $2 AND type_key IS NOT NULL AND status <> 'unresolved'`,
      [anchorId, clientId],
    );
    const anchor = anchors[0];
    if (!anchor) {
      await conn.query('ROLLBACK');
      return null;
    }
    const result: ClientDocumentRow[] = [];
    for (const instance of instances) {
      const { rows } = await conn.query<ClientDocumentRow>(
        `INSERT INTO client_documents (client_id, name, description, type_key, paper_key, status, resolution_evidence)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [clientId, instance.name, instance.description, anchor.type_key, instance.paperKey ?? null, instance.alreadyProvided ? 'claimed' : 'pending', evidence === null ? null : JSON.stringify(evidence)],
      );
      if (rows[0]) result.push(rows[0]);
    }
    await conn.query('COMMIT');
    return result;
  } catch (err) {
    await conn.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    conn.release();
  }
}

/** One item of the per-company split: the head's new name and the sibling rows to insert next to it. */
export interface CompanySplitItem {
  documentId: string;
  newName: string;
  siblings: { name: string; evidence: ResolutionEvidence }[];
}

/**
 * Per-company split (capital declaration, openspec `unlisted-files`): an item
 * that named no company is renamed after the first company whose file was
 * tied to it, and one sibling row per further company is inserted sharing
 * its type_key and description, status 'pending', with the creating file as
 * evidence. One transaction, so a crash cannot leave a renamed head without
 * its siblings. A head that is no longer pending/claimed/collected (raced to
 * approved or retired) is skipped whole — nothing of that item changes — and
 * reported under `skipped`. Returns the created rows per item, in plan order.
 */
export async function splitByCompany(
  clientId: string,
  items: readonly CompanySplitItem[],
): Promise<{ created: ClientDocumentRow[][]; skipped: string[] }> {
  const created: ClientDocumentRow[][] = [];
  const skipped: string[] = [];
  if (items.length === 0) return { created, skipped };
  const conn = await pool.connect();
  try {
    await conn.query('BEGIN');
    for (const item of items) {
      const { rows: heads } = await conn.query<ClientDocumentRow>(
        `UPDATE client_documents SET name = $3, updated_at = now()
         WHERE id = $1 AND client_id = $2 AND status IN ('pending', 'claimed', 'collected') RETURNING *`,
        [item.documentId, clientId, item.newName],
      );
      const head = heads[0];
      if (!head) {
        skipped.push(item.documentId);
        created.push([]);
        continue;
      }
      const rows: ClientDocumentRow[] = [];
      for (const sibling of item.siblings) {
        const { rows: inserted } = await conn.query<ClientDocumentRow>(
          `INSERT INTO client_documents (client_id, name, description, type_key, paper_key, status, resolution_evidence)
           VALUES ($1, $2, $3, $4, $5, 'pending', $6) RETURNING *`,
          [clientId, sibling.name, head.description, head.type_key, head.paper_key, JSON.stringify(sibling.evidence)],
        );
        if (inserted[0]) rows.push(inserted[0]);
      }
      created.push(rows);
    }
    await conn.query('COMMIT');
    return { created, skipped };
  } catch (err) {
    await conn.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * Company clarification (capital declaration, openspec
 * `item-company-clarification`): a pending row that named no company is
 * renamed after the company the client named for it. Only a pending row
 * takes the name (the gate checked that too); null when the row is no longer
 * pending (raced to another status) — nothing then changes.
 */
export async function setCompanyName(id: string, clientId: string, newName: string): Promise<ClientDocumentRow | null> {
  const { rows } = await pool.query<ClientDocumentRow>(
    `UPDATE client_documents SET name = $3, updated_at = now()
     WHERE id = $1 AND client_id = $2 AND status = 'pending' RETURNING *`,
    [id, clientId, newName],
  );
  return rows[0] ?? null;
}

/**
 * Requirements-ladder retirement (capital declaration): the document is no
 * longer needed because different documents replaced it (e.g. the contract +
 * appendix unit gave way to assessment + Tabu). Valid from any live status —
 * including collected/approved, per the office's unit rule ("if either of the
 * two is missing the other becomes redundant even if fulfilled") — but never
 * from 'unresolved'/'not_required' (those are resolution's business). The
 * client statement it rests on is stored as resolution_evidence; what replaced
 * the row (other documents / the client's declaration, openspec
 * `retired-by-declaration-tab`) as replaced_by.
 */
export async function retire(
  id: string,
  clientId: string,
  evidence: ResolutionEvidence,
  replacedBy: RetirementReplacement,
): Promise<ClientDocumentRow | null> {
  const { rows } = await pool.query<ClientDocumentRow>(
    `UPDATE client_documents SET status = 'retired', resolution_evidence = $3, replaced_by = $4, updated_at = now()
     WHERE id = $1 AND client_id = $2 AND status IN ('pending', 'claimed', 'collected', 'approved') RETURNING *`,
    [id, clientId, JSON.stringify(evidence), replacedBy],
  );
  return rows[0] ?? null;
}

/**
 * A cost declaration the client stated in the conversation (openspec
 * `chat-stated-cost`): the pending row is settled with no file, the message,
 * quote, amount and currency kept as its evidence. Only a 'pending' row moves
 * (validate_message checked the paper and the quote); returns null when the
 * row is not the client's pending row.
 */
export async function markStated(
  id: string,
  clientId: string,
  evidence: Extract<ResolutionEvidence, { source: 'chat' }>,
): Promise<ClientDocumentRow | null> {
  const { rows } = await pool.query<ClientDocumentRow>(
    `UPDATE client_documents SET status = 'stated', resolution_evidence = $3, updated_at = now()
     WHERE id = $1 AND client_id = $2 AND status = 'pending' RETURNING *`,
    [id, clientId, JSON.stringify(evidence)],
  );
  return rows[0] ?? null;
}

/**
 * The client's statement about a vehicle (openspec `vehicle-declaration`): the
 * declaration row is settled with no file and keeps every statement and the
 * merged facts as its evidence. A pending row moves to 'stated'; a row already
 * stated takes the extended evidence (a later message added facts). Returns
 * null when the row is not the client's pending or stated row.
 */
export async function markStatedVehicle(
  id: string,
  clientId: string,
  evidence: Extract<ResolutionEvidence, { source: 'chat_vehicle' }>,
): Promise<ClientDocumentRow | null> {
  const { rows } = await pool.query<ClientDocumentRow>(
    `UPDATE client_documents SET status = 'stated', resolution_evidence = $3, updated_at = now()
     WHERE id = $1 AND client_id = $2 AND status IN ('pending', 'stated') RETURNING *`,
    [id, clientId, JSON.stringify(evidence)],
  );
  return rows[0] ?? null;
}

/**
 * Stores a verification verdict without changing status — the stalled
 * (3-strikes) and unverifiable outcomes, where the row stays 'collected' and
 * the accountant takes over.
 */
export async function setVerification(
  id: string,
  clientId: string,
  verification: Record<string, unknown>,
): Promise<ClientDocumentRow | null> {
  const { rows } = await pool.query<ClientDocumentRow>(
    `UPDATE client_documents SET verification = $3, updated_at = now()
     WHERE id = $1 AND client_id = $2 RETURNING *`,
    [id, clientId, JSON.stringify(verification)],
  );
  return rows[0] ?? null;
}

/**
 * Verification pass (capital declaration): only the verification pipeline
 * calls this — a collected row becomes approved with the verdict that earned
 * it. Never valid from any other status.
 */
export async function markApproved(
  id: string,
  clientId: string,
  verification: Record<string, unknown>,
): Promise<ClientDocumentRow | null> {
  const { rows } = await pool.query<ClientDocumentRow>(
    `UPDATE client_documents SET status = 'approved', verification = $3, updated_at = now()
     WHERE id = $1 AND client_id = $2 AND status = 'collected' RETURNING *`,
    [id, clientId, JSON.stringify(verification)],
  );
  return rows[0] ?? null;
}

/**
 * Verification failure (capital declaration): the received file didn't pass
 * the code checks — the row reopens as pending, carrying the failure verdict
 * so the agent can tell the client exactly what to fix.
 */
export async function revertToPending(
  id: string,
  clientId: string,
  verification: Record<string, unknown>,
): Promise<ClientDocumentRow | null> {
  const { rows } = await pool.query<ClientDocumentRow>(
    `UPDATE client_documents SET status = 'pending', verification = $3, updated_at = now()
     WHERE id = $1 AND client_id = $2 AND status = 'collected' RETURNING *`,
    [id, clientId, JSON.stringify(verification)],
  );
  return rows[0] ?? null;
}

/**
 * The admin's repair (openspec `tied-rows-repair`): a row it marked collected
 * whose check ended with no result (an error, a read hiccup, a provider hold)
 * goes back to pending exactly as the repair found it, so a later press can
 * try again. `baselineVerifiedAt` is the check result the repair saw before
 * it marked the row: null = no result at all, otherwise the `verified_at` of
 * the row's earlier rejection (tiedRowsRepairRules.ts `repairBaseline`). Only
 * a collected row that still carries that very result moves — a row the check
 * wrote a new result on, or handed to the accountant, stays. The check result
 * itself is never written here. True when the row moved.
 */
export async function revertUncheckedToPending(id: string, clientId: string, baselineVerifiedAt: string | null): Promise<boolean> {
  const { rowCount } = await pool.query(
    `UPDATE client_documents SET status = 'pending', updated_at = now()
     WHERE id = $1 AND client_id = $2 AND status = 'collected'
       AND (
         ($3::text IS NULL AND verification IS NULL)
         OR (
           $3::text IS NOT NULL
           AND verification->>'verified_at' = $3::text
           AND verification->>'passed' = 'false'
           AND COALESCE(verification->>'stalled', 'false') <> 'true'
         )
       )`,
    [id, clientId, baselineVerifiedAt],
  );
  return (rowCount ?? 0) > 0;
}
