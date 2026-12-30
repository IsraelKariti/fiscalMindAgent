import { pool } from '../pool.js';

/**
 * The dashboards of the admin panel (migration 120, openspec
 * `admin-dashboards`): one row = one HTML file an admin pushed. The file is
 * data. The list never reads the `html` column: only the page route and the
 * push routes do.
 */

/** What a card shows: everything of a dashboard but its file. */
export interface DashboardCardRow {
  id: string;
  name: string;
  description: string | null;
  size_bytes: number;
  created_by: string | null;
  created_by_label: string;
  created_at: Date;
  updated_at: Date;
}

const CARD_COLUMNS = 'id, name, description, size_bytes, created_by, created_by_label, created_at, updated_at';

/** Every dashboard, the one that changed last first. */
export async function listDashboards(): Promise<DashboardCardRow[]> {
  const { rows } = await pool.query<DashboardCardRow>(`SELECT ${CARD_COLUMNS} FROM dashboards ORDER BY updated_at DESC, id`);
  return rows;
}

/** One dashboard without its file. Null = no such dashboard. */
export async function getDashboard(id: string): Promise<DashboardCardRow | null> {
  const { rows } = await pool.query<DashboardCardRow>(`SELECT ${CARD_COLUMNS} FROM dashboards WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

/** The stored file of a dashboard, as it was pushed. Null = no such dashboard. */
export async function getDashboardHtml(id: string): Promise<string | null> {
  const { rows } = await pool.query<{ html: string }>('SELECT html FROM dashboards WHERE id = $1', [id]);
  return rows[0]?.html ?? null;
}

export interface DashboardFile {
  name: string;
  description: string | null;
  html: string;
  sizeBytes: number;
}

/** Stores a file as a new dashboard of this person. */
export async function createDashboard(file: DashboardFile, creator: { userId: string; label: string }): Promise<DashboardCardRow> {
  const { rows } = await pool.query<DashboardCardRow>(
    `INSERT INTO dashboards (name, description, html, size_bytes, created_by, created_by_label, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $5)
     RETURNING ${CARD_COLUMNS}`,
    [file.name, file.description, file.html, file.sizeBytes, creator.userId, creator.label],
  );
  return rows[0]!;
}

/**
 * Replaces the file of a dashboard, and with it the name and the description.
 * The creator and the creation date stay. Null = no such dashboard.
 */
export async function replaceDashboard(id: string, file: DashboardFile, userId: string): Promise<DashboardCardRow | null> {
  const { rows } = await pool.query<DashboardCardRow>(
    `UPDATE dashboards
     SET name = $2, description = $3, html = $4, size_bytes = $5, updated_by = $6, updated_at = now()
     WHERE id = $1
     RETURNING ${CARD_COLUMNS}`,
    [id, file.name, file.description, file.html, file.sizeBytes, userId],
  );
  return rows[0] ?? null;
}

/** Removes a dashboard. Returns the removed card, or null when there was none. */
export async function deleteDashboard(id: string): Promise<DashboardCardRow | null> {
  const { rows } = await pool.query<DashboardCardRow>(`DELETE FROM dashboards WHERE id = $1 RETURNING ${CARD_COLUMNS}`, [id]);
  return rows[0] ?? null;
}
