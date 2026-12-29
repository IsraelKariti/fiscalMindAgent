import { pool } from '../pool.js';

/**
 * The admin permissions of a person (migration 117, openspec
 * `granular-permissions`): one row per permission he holds. The keys are the
 * list of src/api/permissions/catalog.ts. A full admin (users.is_admin) holds
 * every permission and has no rows here. Only a person who was made an admin
 * (users.is_limited_admin, migration 119, openspec `explicit-admin-mark`)
 * holds rows, and he can hold none.
 */

/** The admin access of a person: the two flags that decide his level, and the rows he holds. Null = no such user. */
export async function accessOfUser(userId: string): Promise<{ isAdmin: boolean; isLimitedAdmin: boolean; permissions: string[] } | null> {
  const { rows } = await pool.query<{ is_admin: boolean; is_limited_admin: boolean; permissions: string[] }>(
    `SELECT u.is_admin, u.is_limited_admin,
            COALESCE(array_agg(p.permission) FILTER (WHERE p.permission IS NOT NULL), '{}') AS permissions
     FROM users u
     LEFT JOIN user_permissions p ON p.user_id = u.id
     WHERE u.id = $1
     GROUP BY u.id`,
    [userId],
  );
  const row = rows[0];
  return row ? { isAdmin: row.is_admin, isLimitedAdmin: row.is_limited_admin, permissions: row.permissions } : null;
}

/** The rows of every person who holds any, by user id (the permissions screen). */
export async function listAllByUser(): Promise<Map<string, string[]>> {
  const { rows } = await pool.query<{ user_id: string; permissions: string[] }>(
    'SELECT user_id, array_agg(permission ORDER BY permission) AS permissions FROM user_permissions GROUP BY user_id',
  );
  return new Map(rows.map((r) => [r.user_id, r.permissions]));
}

/** Whether the address (any casing) is a full admin or was made an admin, with or without permissions. */
export async function hasAdminAccessByEmail(email: string): Promise<boolean> {
  const { rows } = await pool.query(
    `SELECT 1 FROM users u
     WHERE lower(u.email) = lower($1)
       AND (u.is_admin OR u.is_limited_admin)`,
    [email],
  );
  return rows.length > 0;
}

/**
 * Saves the whole admin access of a person in one transaction: whether he is
 * an admin, the full-admin flag, and the rows he holds (exactly `permissions`;
 * a full admin holds none, because he holds everything, and a person who is
 * not an admin holds none at all). A row he already held keeps who gave it and
 * when.
 */
export async function replaceAccess(
  userId: string,
  access: { admin: boolean; fullAdmin: boolean; permissions: readonly string[]; grantedBy: string | null },
): Promise<void> {
  const fullAdmin = access.admin && access.fullAdmin;
  const limitedAdmin = access.admin && !access.fullAdmin;
  const keys = limitedAdmin ? [...new Set(access.permissions)] : [];
  const conn = await pool.connect();
  try {
    await conn.query('BEGIN');
    await conn.query('UPDATE users SET is_admin = $2, is_limited_admin = $3, updated_at = now() WHERE id = $1', [userId, fullAdmin, limitedAdmin]);
    await conn.query('DELETE FROM user_permissions WHERE user_id = $1 AND NOT (permission = ANY($2::text[]))', [userId, keys]);
    await conn.query(
      `INSERT INTO user_permissions (user_id, permission, granted_by)
       SELECT $1, p, $3 FROM unnest($2::text[]) AS p
       ON CONFLICT (user_id, permission) DO NOTHING`,
      [userId, keys, access.grantedBy],
    );
    await conn.query('COMMIT');
  } catch (err) {
    await conn.query('ROLLBACK');
    throw err;
  } finally {
    conn.release();
  }
}
