import { encodeAfter, type PageFilters } from './paging.js';
import type { DataPage } from './types.js';
import { rowOf, type ReplyValue } from './values.js';

/**
 * The one query of a data page, built from its definition (openspec
 * `analysis-data`). Pure. The SELECT names every declared column and two
 * values of its own for the paging; the rows come oldest first; `after` asks
 * for the rows that follow one row (keyset paging: a row is never skipped or
 * repeated when rows are added meanwhile).
 */

/** The exact date of a row as text: a JS date keeps milliseconds only, and the next request must start after the microsecond. */
const TIME_TEXT = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`;
const AFTER_TIME = '_after_time';
const AFTER_TIE = '_after_tie';

export interface BuiltQuery {
  text: string;
  values: unknown[];
}

export function buildQuery(page: DataPage, filters: PageFilters): BuiltQuery {
  const values: unknown[] = [];
  const param = (value: unknown): string => `$${values.push(value)}`;
  const where: string[] = [];
  if (page.where) where.push(`(${page.where})`);
  for (const [name, value] of Object.entries(filters.ids)) {
    const sql = page.filters[name as keyof DataPage['filters']];
    if (sql === null || sql === undefined) throw new Error(`the page ${page.name} has no ${name} filter`);
    where.push(`${sql} = ${param(value)}::uuid`);
  }
  if (filters.from) where.push(`${page.timeSql} >= ${param(filters.from)}`);
  if (filters.before) where.push(`${page.timeSql} < ${param(filters.before)}`);
  if (filters.until) where.push(`${page.timeSql} <= ${param(filters.until)}`);
  if (filters.after) {
    const time = `${param(filters.after.time)}::timestamptz`;
    // The first condition alone can use an index on the date; the second is the exact place.
    where.push(`${page.timeSql} >= ${time}`);
    where.push(`(${page.timeSql}, ${page.tieSql}) > (${time}, ${param(filters.after.tie)}::${page.tieType})`);
  }
  const columns = page.columns.map((column) => `${column.sql} AS "${column.name}"`);
  columns.push(`to_char(${page.timeSql} AT TIME ZONE 'UTC', ${TIME_TEXT}) AS "${AFTER_TIME}"`, `(${page.tieSql})::text AS "${AFTER_TIE}"`);
  const text = [
    `SELECT ${columns.join(',\n       ')}`,
    page.from,
    where.length > 0 ? `WHERE ${where.join('\n  AND ')}` : '',
    `ORDER BY ${page.timeSql} ASC, ${page.tieSql} ASC`,
    `LIMIT ${param(filters.limit)}`,
  ]
    .filter(Boolean)
    .join('\n');
  return { text, values };
}

export interface PageReply {
  page: string;
  columns: string[];
  rows: Record<string, ReplyValue>[];
  /** What the next request sends as `after`; null = no row is left. */
  next: string | null;
}

/** The reply of a data page from the stored rows: only the declared columns, and `next` when the reply is full. */
export function replyOf(page: DataPage, stored: Record<string, unknown>[], limit: number): PageReply {
  const last = stored.length === limit ? stored[stored.length - 1] : undefined;
  return {
    page: page.name,
    columns: page.columns.map((column) => column.name),
    rows: stored.map((row) => rowOf(page.columns, row)),
    next: last ? encodeAfter({ time: String(last[AFTER_TIME]), tie: String(last[AFTER_TIE]) }) : null,
  };
}
