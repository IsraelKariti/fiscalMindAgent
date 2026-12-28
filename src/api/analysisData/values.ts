import type { ColumnKind, DataColumn } from './types.js';

/**
 * The single place where a stored value becomes a value of a reply (openspec
 * `analysis-data`, "A row holds no personal data"). Each kind lets through only
 * its own shape. A column that reads a free text or a whole JSON value by
 * mistake therefore returns `other` or null, never the text.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** One word of a code list: letters, digits and the marks a key, a model name or a content type uses. No space, no Hebrew. */
const CODE = /^[A-Za-z0-9][A-Za-z0-9_.:/+-]{0,99}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What a text that is not a code of a list becomes. */
export const OTHER = 'other';

function codeOf(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return typeof value === 'string' && CODE.test(value) ? value : OTHER;
}

function numberOf(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : typeof value === 'string' || typeof value === 'bigint' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

function dateOf(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value !== 'string') return null;
  if (DAY.test(value)) return Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()) ? null : value;
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function yesNoOf(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

export type ReplyValue = string | number | boolean | string[] | null;

export function valueOf(kind: ColumnKind, value: unknown): ReplyValue {
  switch (kind) {
    case 'id':
      return typeof value === 'string' && UUID.test(value) ? value : null;
    case 'code':
      return codeOf(value);
    case 'code_list':
      return Array.isArray(value) ? value.map((item) => codeOf(item) ?? OTHER) : null;
    case 'yes_no':
      return yesNoOf(value);
    case 'date':
      return dateOf(value);
    case 'number':
    case 'money':
      return numberOf(value);
  }
}

/** One row of a reply: exactly the declared columns, in their order, each as a value of its kind. */
export function rowOf(columns: readonly DataColumn[], stored: Record<string, unknown>): Record<string, ReplyValue> {
  const row: Record<string, ReplyValue> = {};
  for (const column of columns) row[column.name] = valueOf(column.kind, stored[column.name]);
  return row;
}
