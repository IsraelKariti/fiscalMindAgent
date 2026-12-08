/**
 * The cache map of a planner call (openspec `planner-cache-block-map`): which
 * parts of the first model turn's request were read from Anthropic's prompt
 * cache and which were stored. Anthropic reports only token counts, so the
 * end of the read is worked out here: from the usage block alone when that
 * is enough, else by counting the tokens of request starts (the caller
 * supplies the counter) and picking the block border nearest to the reported
 * cache-read count.
 *
 * Borders: border 0 is the end of the instructions (the tools and the
 * instructions, which the provider reads first); border k is the end of input
 * block k (1-based). A cache read always ends at a border.
 *
 * Everything in this file is pure: no database, no provider, no queue.
 */

export type MarkTtl = '5m' | '1h';

/** Where the cache read of the first turn ended. `block` is 1-based and present for 'input' only. */
export interface ReadEnd {
  kind: 'none' | 'instructions' | 'input';
  block?: number;
}

/** What `llm_calls.cache_block_map` holds. */
export type StoredCacheBlockMap =
  | {
      state: 'done';
      /** 'usage': the usage block alone gave the answer. 'counted': count requests found it. */
      source: 'usage' | 'counted';
      readEnd: ReadEnd;
      /** The cache-read tokens the provider reported for the first turn. */
      readTokens: number;
      /** The counted tokens of the chosen border; null when no count request was sent. */
      countedTokens: number | null;
      countRequests: number;
    }
  | { state: 'failed'; error: string };

/** One input block of the first turn's request. */
export interface InputBlock {
  /** 1-based. */
  index: number;
  /** The first non-empty line: the section title or the message header. */
  label: string;
  chars: number;
  /** The lifetime of the cache mark on this block; null when it carries none. */
  mark: MarkTtl | null;
}

/** The first turn's request as the map sees it. */
export interface RequestBorders {
  toolCount: number;
  /** The lifetime of the mark on the instructions; null when they carry none. */
  instructionsMark: MarkTtl | null;
  blocks: InputBlock[];
}

/** The first-turn numbers of a provider usage block that the map needs. */
export interface FirstTurnUsage {
  readTokens: number;
  write1hTokens: number;
  write5mTokens: number;
}

/** The most count requests one call may use. */
export const MAX_COUNT_REQUESTS = 12;

const LABEL_MAX_CHARS = 120;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

function markOf(block: unknown): MarkTtl | null {
  if (!isRecord(block) || !isRecord(block.cache_control)) return null;
  // A mark with no lifetime is the provider's default: 5 minutes.
  return block.cache_control.ttl === '1h' ? '1h' : '5m';
}

function labelOf(text: string): string {
  const line = text.split('\n').find((l) => l.trim() !== '') ?? '';
  const trimmed = line.trim();
  return trimmed.length > LABEL_MAX_CHARS ? `${trimmed.slice(0, LABEL_MAX_CHARS)}…` : trimmed;
}

/** The content blocks of the first message of a body; a string input is one block. Null for another shape. */
function inputBlocksOf(body: Record<string, unknown>): unknown[] | null {
  const first = Array.isArray(body.messages) ? body.messages[0] : undefined;
  if (!isRecord(first) || first.role !== 'user') return null;
  if (typeof first.content === 'string') return [{ type: 'text', text: first.content }];
  return Array.isArray(first.content) && first.content.length > 0 ? first.content : null;
}

/**
 * The tools, the instructions and the input blocks of an Anthropic first-turn
 * request body, with each mark. Null for a body the map cannot read (no
 * instructions, no user message first): such a call gets no map.
 */
export function bordersOf(body: unknown): RequestBorders | null {
  if (!isRecord(body)) return null;
  const system = body.system;
  if (!Array.isArray(system) || system.length === 0) return null;
  const blocks = inputBlocksOf(body);
  if (!blocks) return null;
  // The mark of the instructions sits on their last block.
  let instructionsMark: MarkTtl | null = null;
  for (const block of system) instructionsMark = markOf(block) ?? instructionsMark;
  return {
    toolCount: Array.isArray(body.tools) ? body.tools.length : 0,
    instructionsMark,
    blocks: blocks.map((block, i) => {
      const text = isRecord(block) && typeof block.text === 'string' ? block.text : '';
      return { index: i + 1, label: labelOf(text), chars: text.length, mark: markOf(block) };
    }),
  };
}

/** The first-turn numbers of a raw usage block; null when the block is not an Anthropic usage block. */
export function firstTurnUsageOf(rawUsageBlock: unknown): FirstTurnUsage | null {
  if (!isRecord(rawUsageBlock) || typeof rawUsageBlock.input_tokens !== 'number') return null;
  const creation = isRecord(rawUsageBlock.cache_creation) ? rawUsageBlock.cache_creation : null;
  const hasBreakdown = creation !== null && (creation.ephemeral_1h_input_tokens != null || creation.ephemeral_5m_input_tokens != null);
  const total = count(rawUsageBlock.cache_creation_input_tokens);
  return {
    readTokens: count(rawUsageBlock.cache_read_input_tokens),
    // No breakdown (an older answer): the lifetime is unknown, so the total counts as both and nothing is assumed from a zero.
    write1hTokens: hasBreakdown ? count(creation.ephemeral_1h_input_tokens) : total,
    write5mTokens: hasBreakdown ? count(creation.ephemeral_5m_input_tokens) : total,
  };
}

/** The borders that carry a mark, in request order. */
function markBorders(borders: RequestBorders): { border: number; ttl: MarkTtl }[] {
  const marks: { border: number; ttl: MarkTtl }[] = [];
  if (borders.instructionsMark) marks.push({ border: 0, ttl: borders.instructionsMark });
  for (const block of borders.blocks) if (block.mark) marks.push({ border: block.index, ttl: block.mark });
  return marks;
}

const lastBorderOf = (marks: readonly { border: number; ttl: MarkTtl }[], ttl: MarkTtl): number | null => {
  const found = marks.filter((m) => m.ttl === ttl);
  return found.length > 0 ? found[found.length - 1]!.border : null;
};

/**
 * The borders the read can have ended at, from the usage block alone; null
 * when nothing was read. The provider stores everything between the end of
 * the read and a mark with that mark's lifetime, so:
 *  - tokens stored for 1 hour → the read ended before the last 1-hour mark;
 *    none stored → it reached that mark;
 *  - the same for the 5-minute marks;
 *  - a read never ends after the last mark of the request.
 * `lo === hi` means the usage block gives the answer and no count is needed.
 */
export function readEndRange(borders: RequestBorders, usage: FirstTurnUsage): { lo: number; hi: number } | null {
  if (usage.readTokens <= 0) return null;
  const marks = markBorders(borders);
  let lo = 0;
  let hi = marks.length > 0 ? marks[marks.length - 1]!.border : borders.blocks.length;
  for (const [ttl, written] of [
    ['1h', usage.write1hTokens],
    ['5m', usage.write5mTokens],
  ] as const) {
    const last = lastBorderOf(marks, ttl);
    if (last === null) continue;
    if (written > 0) hi = Math.min(hi, last - 1);
    else lo = Math.max(lo, last);
  }
  // Numbers that contradict each other (an unknown usage shape): fall back to the whole request.
  if (lo > hi) return { lo: 0, hi: borders.blocks.length };
  return { lo, hi };
}

/** A border as the stored end of a read. */
export function readEndOfBorder(border: number): ReadEnd {
  return border <= 0 ? { kind: 'instructions' } : { kind: 'input', block: border };
}

/** The border of a stored end of a read; -1 when nothing was read. */
export function borderOfReadEnd(readEnd: ReadEnd): number {
  if (readEnd.kind === 'none') return -1;
  return readEnd.kind === 'instructions' ? 0 : (readEnd.block ?? 0);
}

/**
 * The end of the read when the usage block alone gives it: nothing read, or
 * one possible border. Null when a search is needed.
 */
export function readEndFromUsage(borders: RequestBorders, usage: FirstTurnUsage): ReadEnd | null {
  const range = readEndRange(borders, usage);
  if (range === null) return { kind: 'none' };
  return range.lo === range.hi ? readEndOfBorder(range.lo) : null;
}

/**
 * Finds, between borders `lo` and `hi`, the border whose counted tokens are
 * nearest to the reported cache-read tokens. `countAt(k)` returns the token
 * count of the request cut at border k and grows with k, so this is a binary
 * search for the first border that reaches `readTokens`, then a comparison
 * with the border before it. Throws when it would pass `maxRequests`.
 */
export async function findReadEnd(
  lo: number,
  hi: number,
  readTokens: number,
  countAt: (border: number) => Promise<number>,
  maxRequests: number = MAX_COUNT_REQUESTS,
): Promise<{ border: number; countedTokens: number; countRequests: number }> {
  const counted = new Map<number, number>();
  const at = async (border: number): Promise<number> => {
    const known = counted.get(border);
    if (known !== undefined) return known;
    if (counted.size >= maxRequests) throw new Error(`the cache map search passed its limit of ${maxRequests} count requests`);
    const tokens = await countAt(border);
    counted.set(border, tokens);
    return tokens;
  };
  let low = lo;
  let high = hi;
  // The first border in [lo, hi] whose count reaches readTokens; `hi` when none does.
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if ((await at(mid)) >= readTokens) high = mid;
    else low = mid + 1;
  }
  let border = low;
  let tokens = await at(border);
  if (border > lo) {
    const before = await at(border - 1);
    if (Math.abs(before - readTokens) < Math.abs(tokens - readTokens)) {
      border -= 1;
      tokens = before;
    }
  }
  return { border, countedTokens: tokens, countRequests: counted.size };
}

function withoutMark(block: unknown): unknown {
  if (!isRecord(block) || !('cache_control' in block)) return block;
  const { cache_control: _mark, ...rest } = block;
  void _mark;
  return rest;
}

/**
 * The count request for the start of a body that ends at `border`: the same
 * model, tools and instructions, the first `border` input blocks, and no
 * cache mark. Border 0 has no input block, and the endpoint needs a message,
 * so it carries a one-character one.
 */
export function countRequestOf(body: unknown, border: number): Record<string, unknown> {
  if (!isRecord(body)) throw new Error('the stored request body is not an object');
  const blocks = inputBlocksOf(body);
  if (!blocks || !Array.isArray(body.system)) throw new Error('the stored request body has no instructions or no input');
  const content = border <= 0 ? [{ type: 'text', text: '.' }] : blocks.slice(0, border).map(withoutMark);
  return {
    model: body.model,
    system: body.system.map(withoutMark),
    ...(Array.isArray(body.tools) && body.tools.length > 0 ? { tools: body.tools.map(withoutMark) } : {}),
    ...(body.tool_choice !== undefined ? { tool_choice: body.tool_choice } : {}),
    messages: [{ role: 'user', content }],
  };
}

export type PartStatus = 'read' | 'stored_1h' | 'stored_5m' | 'not_stored';

/** One part of the first turn's request, in the order the provider reads them. */
export interface CacheMapPart {
  kind: 'tools' | 'instructions' | 'input';
  /** 1-based input block number; absent for the tools and the instructions. */
  block?: number;
  label: string;
  chars: number | null;
  status: PartStatus;
}

/**
 * Every part of the request with its status. A part at or before the end of
 * the read was read; any other part was stored with the lifetime of the first
 * mark at or after it, or sent without storing when no mark follows.
 */
export function cacheMapParts(borders: RequestBorders, readEnd: ReadEnd): CacheMapPart[] {
  const readBorder = borderOfReadEnd(readEnd);
  const marks = markBorders(borders);
  const statusAt = (border: number): PartStatus => {
    if (border <= readBorder) return 'read';
    const mark = marks.find((m) => m.border >= border);
    if (!mark) return 'not_stored';
    return mark.ttl === '1h' ? 'stored_1h' : 'stored_5m';
  };
  return [
    { kind: 'tools', label: String(borders.toolCount), chars: null, status: statusAt(0) },
    { kind: 'instructions', label: '', chars: null, status: statusAt(0) },
    ...borders.blocks.map((b): CacheMapPart => ({ kind: 'input', block: b.index, label: b.label, chars: b.chars, status: statusAt(b.index) })),
  ];
}

/** The first part that was not read; null when everything was read. */
export function firstMissedOf(parts: readonly CacheMapPart[]): CacheMapPart | null {
  return parts.find((p) => p.status !== 'read') ?? null;
}

/** The cache map as the admin API, "copy details" and `npm run call` carry it. */
export type CacheMapView =
  | { state: 'pending' }
  | { state: 'failed'; error: string }
  | {
      state: 'done';
      source: 'usage' | 'counted';
      readEnd: ReadEnd;
      /** Null when everything was read. A miss that starts in the tools or the instructions names the tools: the provider does not tell the two apart. */
      firstMissed: CacheMapPart | null;
      readTokens: number;
      countedTokens: number | null;
      countRequests: number;
      parts: CacheMapPart[];
    };

/** What a call row gives the map. */
export interface CacheMapRow {
  purpose: string;
  provider: string;
  sent_bodies: unknown[] | null;
  raw_usage: unknown[] | null;
  cache_block_map: unknown;
}

/** The stages whose calls get a cache map. */
export const CACHE_MAP_PURPOSES: ReadonlySet<string> = new Set(['planner']);

/**
 * The first-turn body and usage of a call that gets a cache map; null for any
 * other call (another stage or provider, no stored body, no usage). One rule
 * for the job, the API and the one-time run over the old calls.
 */
export function cacheMapInputOf(row: Pick<CacheMapRow, 'purpose' | 'provider' | 'sent_bodies' | 'raw_usage'>): { body: unknown; usage: FirstTurnUsage } | null {
  if (row.provider !== 'anthropic' || !CACHE_MAP_PURPOSES.has(row.purpose)) return null;
  const body = Array.isArray(row.sent_bodies) ? row.sent_bodies[0] : undefined;
  const usage = Array.isArray(row.raw_usage) ? firstTurnUsageOf(row.raw_usage[0]) : null;
  if (body === undefined || body === null || usage === null) return null;
  return { body, usage };
}

function storedMapOf(value: unknown): StoredCacheBlockMap | null {
  if (!isRecord(value)) return null;
  if (value.state === 'failed') return { state: 'failed', error: typeof value.error === 'string' ? value.error : '' };
  if (value.state !== 'done' || !isRecord(value.readEnd)) return null;
  const kind = value.readEnd.kind;
  if (kind !== 'none' && kind !== 'instructions' && kind !== 'input') return null;
  return {
    state: 'done',
    source: value.source === 'counted' ? 'counted' : 'usage',
    readEnd: kind === 'input' ? { kind, block: count(value.readEnd.block) } : { kind },
    readTokens: count(value.readTokens),
    countedTokens: typeof value.countedTokens === 'number' ? value.countedTokens : null,
    countRequests: count(value.countRequests),
  };
}

/** The cache map of a call read with its first-turn body and usage only (db/queries/llmCalls.ts `getCacheMapRow`). */
export function cacheMapViewOfCallRow(row: { purpose: string; provider: string; first_body: unknown; first_usage: unknown; cache_block_map: unknown }): CacheMapView | null {
  return cacheMapViewOf({
    purpose: row.purpose,
    provider: row.provider,
    sent_bodies: row.first_body === null || row.first_body === undefined ? null : [row.first_body],
    raw_usage: row.first_usage === null || row.first_usage === undefined ? null : [row.first_usage],
    cache_block_map: row.cache_block_map,
  });
}

/**
 * The cache map of a call for display; null when the call gets no cache map
 * section. A call that gets a map and has none yet is being worked out.
 */
export function cacheMapViewOf(row: CacheMapRow): CacheMapView | null {
  const input = cacheMapInputOf(row);
  if (!input) return null;
  const stored = storedMapOf(row.cache_block_map);
  if (!stored) return { state: 'pending' };
  if (stored.state === 'failed') return { state: 'failed', error: stored.error };
  const borders = bordersOf(input.body);
  if (!borders) return { state: 'failed', error: 'the stored request body cannot be read' };
  const parts = cacheMapParts(borders, stored.readEnd);
  return {
    state: 'done',
    source: stored.source,
    readEnd: stored.readEnd,
    firstMissed: firstMissedOf(parts),
    readTokens: stored.readTokens,
    countedTokens: stored.countedTokens,
    countRequests: stored.countRequests,
    parts,
  };
}
