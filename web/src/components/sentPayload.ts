/**
 * The request body a planner call stored, read for the call modal's
 * "raw request as sent" section (openspec `llm-call-modal-raw-payload`):
 * how many content blocks the query was sent in, where each prompt-cache
 * mark sits, and the body as JSON lines with the marked blocks flagged.
 * Pure: the body is whatever the provider adapter handed to the provider.
 */

/** One prompt-cache mark of a body. */
export type PayloadMark =
  /** On the instructions. */
  | { at: 'system'; ttl: string | null }
  /**
   * On a block of the query (the first message). `block` counts from 1;
   * `section` is the query section that block ends in; `newest` = the block
   * also ends the newest message of the request (turn 1 of a tool loop).
   */
  | { at: 'input'; block: number; section: string | null; newest: boolean; ttl: string | null }
  /** On the last block of the newest message (the tool results of a later turn). */
  | { at: 'last_message'; ttl: string | null }
  /** Anywhere else: on block `block` of message `message`, both counted from 1. */
  | { at: 'message'; message: number; block: number; ttl: string | null };

export interface PayloadSummary {
  /** The content blocks the query was sent in; null when this body carries no query (an OpenAI turn that continues the previous response). */
  blocks: number | null;
  marks: PayloadMark[];
}

type Json = Record<string, unknown>;
const isObject = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The lifetime a `cache_control` value asks for; null when it names none (the provider's default). */
function ttlOf(block: unknown): string | null | undefined {
  if (!isObject(block) || !isObject(block.cache_control)) return undefined;
  return typeof block.cache_control.ttl === 'string' ? block.cache_control.ttl : null;
}

const OPEN_BORDER = /^--- (?!END )(.+) \[[0-9A-Za-z]+\] ---$/gm;

/** The query section the given text ends in: the name of its last opening border; null when it has none. */
export function lastSectionOf(text: string): string | null {
  let name: string | null = null;
  for (const m of text.matchAll(OPEN_BORDER)) name = m[1]!;
  return name;
}

const textOf = (block: unknown): string => (typeof block === 'string' ? block : isObject(block) && typeof block.text === 'string' ? block.text : '');

function anthropicSummary(body: Json): PayloadSummary {
  const marks: PayloadMark[] = [];
  for (const block of Array.isArray(body.system) ? body.system : []) {
    const ttl = ttlOf(block);
    if (ttl !== undefined) marks.push({ at: 'system', ttl });
  }
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const contentOf = (m: unknown): unknown[] => (isObject(m) ? (Array.isArray(m.content) ? m.content : [m.content]) : []);
  const query = contentOf(messages[0]);
  messages.forEach((message, mi) => {
    const content = contentOf(message);
    const lastMessage = mi === messages.length - 1;
    content.forEach((block, bi) => {
      const ttl = ttlOf(block);
      if (ttl === undefined) return;
      const lastBlock = bi === content.length - 1;
      if (mi === 0) {
        const upTo = query.slice(0, bi + 1).map(textOf).join('');
        marks.push({ at: 'input', block: bi + 1, section: lastSectionOf(upTo), newest: lastMessage && lastBlock, ttl });
      } else if (lastMessage && lastBlock) marks.push({ at: 'last_message', ttl });
      else marks.push({ at: 'message', message: mi + 1, block: bi + 1, ttl });
    });
  });
  return { blocks: messages.length > 0 ? query.length : null, marks };
}

/** The text parts of the first user turn of an OpenAI `input` / a Gemini `contents`; a plain string is one block. */
function partCount(input: unknown, partsKey: 'content' | 'parts'): number | null {
  if (typeof input === 'string') return 1;
  if (!Array.isArray(input) || input.length === 0) return null;
  const first = input[0];
  if (!isObject(first)) return 1;
  const parts = first[partsKey];
  return Array.isArray(parts) ? parts.length : 1;
}

/** The block count and the cache marks of one stored body. Only Anthropic bodies carry marks. */
export function payloadSummaryOf(provider: string, body: unknown): PayloadSummary {
  if (!isObject(body)) return { blocks: null, marks: [] };
  if (provider === 'anthropic') return anthropicSummary(body);
  if (provider === 'openai') return { blocks: 'previous_response_id' in body ? null : partCount(body.input, 'content'), marks: [] };
  return { blocks: partCount(body.contents, 'parts'), marks: [] };
}

/**
 * One line of the formatted JSON. `mark` is set on every line of an object
 * that carries a cache mark (its lifetime, '' for the default); `group`
 * numbers the marked objects, so two marked neighbours stay two blocks.
 */
export interface PayloadLine {
  text: string;
  mark: string | null;
  group: number;
}

/**
 * The body as the lines of `JSON.stringify(body, null, 2)`, each flagged when
 * it belongs to an object that carries `cache_control` — so the page can make
 * a marked block stand out without parsing the text again.
 */
export function payloadLinesOf(body: unknown): PayloadLine[] {
  const lines: PayloadLine[] = [];
  let groups = 0;
  type Flag = { mark: string | null; group: number };
  const emit = (value: unknown, indent: string, prefix: string, suffix: string, flag: Flag): void => {
    if (Array.isArray(value)) {
      if (value.length === 0) return void lines.push({ text: `${indent}${prefix}[]${suffix}`, ...flag });
      lines.push({ text: `${indent}${prefix}[`, ...flag });
      value.forEach((item, i) => emit(item === undefined ? null : item, `${indent}  `, '', i < value.length - 1 ? ',' : '', flag));
      lines.push({ text: `${indent}]${suffix}`, ...flag });
      return;
    }
    if (isObject(value)) {
      const entries = Object.entries(value).filter(([, v]) => v !== undefined && typeof v !== 'function');
      const ttl = ttlOf(value);
      // A marked object inside a marked object stays part of the outer block.
      const own: Flag = ttl === undefined || flag.mark !== null ? flag : { mark: ttl ?? '', group: ++groups };
      if (entries.length === 0) return void lines.push({ text: `${indent}${prefix}{}${suffix}`, ...own });
      lines.push({ text: `${indent}${prefix}{`, ...own });
      entries.forEach(([key, v], i) => emit(v, `${indent}  `, `${JSON.stringify(key)}: `, i < entries.length - 1 ? ',' : '', own));
      lines.push({ text: `${indent}}${suffix}`, ...own });
      return;
    }
    lines.push({ text: `${indent}${prefix}${JSON.stringify(value) ?? 'null'}${suffix}`, ...flag });
  };
  emit(body === undefined ? null : body, '', '', '', { mark: null, group: 0 });
  return lines;
}

/** Consecutive lines of the same marked object (or of none), joined: the runs the page renders — one highlighted block per marked object. */
export function payloadRunsOf(lines: readonly PayloadLine[]): { text: string; mark: string | null }[] {
  const runs: { lines: string[]; mark: string | null; group: number }[] = [];
  for (const line of lines) {
    const last = runs[runs.length - 1];
    if (last && last.group === line.group) last.lines.push(line.text);
    else runs.push({ lines: [line.text], mark: line.mark, group: line.group });
  }
  return runs.map((r) => ({ text: r.lines.join('\n'), mark: r.mark }));
}
