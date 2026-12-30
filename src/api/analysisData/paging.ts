import { z } from 'zod';
import type { DataPage, IdFilter } from './types.js';

/**
 * The filters and the paging of a data page (openspec `analysis-data`, "A data
 * page is filtered and read in pages"). Pure. A request is refused, never
 * silently changed: an unknown parameter, a filter the page cannot apply, a
 * value that cannot be read and a `limit` above the maximum all answer with
 * the name of the parameter.
 */

export const DEFAULT_LIMIT = 1000;
export const MAX_LIMIT = 5000;

export const ID_FILTERS: readonly IdFilter[] = ['accountantId', 'agentInstanceId', 'clientId'];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;

/** A day (`2026-03-01`) or a moment with its time zone (`2026-03-01T08:00:00Z`). */
const dateText = z
  .string()
  .refine((text) => (DAY.test(text) || MOMENT.test(text)) && !Number.isNaN(new Date(DAY.test(text) ? `${text}T00:00:00Z` : text).getTime()));

const QuerySchema = z
  .object({
    accountantId: z.string().uuid().optional(),
    agentInstanceId: z.string().uuid().optional(),
    clientId: z.string().uuid().optional(),
    from: dateText.optional(),
    to: dateText.optional(),
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
    after: z.string().min(1).max(400).optional(),
  })
  .strict();

/** The parameters a data page accepts, by name. The dashboard screen passes on these and no other (web: dashboardBridge.ts). */
export const PAGE_PARAMETERS: readonly string[] = Object.keys(QuerySchema.shape);

/** Where the next reply starts: the exact date of the last row (with microseconds, as text) and the value that tells rows of the same moment apart. */
export interface After {
  time: string;
  tie: string;
}

export interface PageFilters {
  ids: Partial<Record<IdFilter, string>>;
  /** Rows of this moment and later. */
  from?: Date;
  /** Rows before this moment (`to` was a day: the whole day is in). */
  before?: Date;
  /** Rows up to this moment, included (`to` was a moment). */
  until?: Date;
  limit: number;
  after?: After;
}

export interface Refusal {
  parameter: string;
  error: string;
}

const HELP: Record<string, string> = {
  accountantId: 'accountantId must be the id (a uuid) of an accountant.',
  agentInstanceId: 'agentInstanceId must be the id (a uuid) of an agent.',
  clientId: 'clientId must be the id (a uuid) of a client.',
  from: 'from must be a day (2026-03-01) or a moment with its time zone (2026-03-01T08:00:00Z).',
  to: 'to must be a day (2026-03-01) or a moment with its time zone (2026-03-01T08:00:00Z).',
  limit: `limit must be a whole number from 1 to ${MAX_LIMIT}.`,
  after: 'after must be the value of `next` of the previous reply of the same page, unchanged.',
};

const TIME_TEXT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

export function encodeAfter(after: After): string {
  return Buffer.from(JSON.stringify([after.time, after.tie]), 'utf8').toString('base64url');
}

export function decodeAfter(text: string): After | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
    if (!Array.isArray(parsed) || parsed.length !== 2) return null;
    const [time, tie] = parsed as unknown[];
    if (typeof time !== 'string' || !TIME_TEXT.test(time) || Number.isNaN(new Date(time).getTime())) return null;
    if (typeof tie !== 'string' || !/^[0-9a-f:-]{1,80}$/i.test(tie)) return null;
    return { time, tie };
  } catch {
    return null;
  }
}

const dayOf = (text: string): Date => new Date(`${text}T00:00:00Z`);

/** Reads the query of a request of one data page. A refusal names the parameter. */
export function readQuery(query: unknown, page: Pick<DataPage, 'name' | 'filters'>): { ok: true; filters: PageFilters } | { ok: false; refusal: Refusal } {
  const refuse = (parameter: string, error?: string) => ({ ok: false as const, refusal: { parameter, error: error ?? HELP[parameter] ?? `Unknown parameter: ${parameter}.` } });
  const parsed = QuerySchema.safeParse(query);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    const parameter = issue.code === 'unrecognized_keys' ? issue.keys[0]! : String(issue.path[0] ?? 'query');
    return refuse(parameter);
  }
  const data = parsed.data;
  const ids: Partial<Record<IdFilter, string>> = {};
  for (const name of ID_FILTERS) {
    const value = data[name];
    if (value === undefined) continue;
    if (page.filters[name] === null) return refuse(name, `The page ${page.name} has no ${name} filter.`);
    ids[name] = value;
  }
  const filters: PageFilters = { ids, limit: data.limit };
  if (data.from !== undefined) filters.from = DAY.test(data.from) ? dayOf(data.from) : new Date(data.from);
  if (data.to !== undefined) {
    if (DAY.test(data.to)) filters.before = new Date(dayOf(data.to).getTime() + 24 * 60 * 60 * 1000);
    else filters.until = new Date(data.to);
  }
  if (data.after !== undefined) {
    const after = decodeAfter(data.after);
    if (!after) return refuse('after');
    filters.after = after;
  }
  return { ok: true, filters };
}
