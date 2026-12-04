/**
 * Splits a query text into the sections the model received (openspec
 * `llm-call-modal-query-sections`). The server writes a section as
 * `--- NAME [code] ---` … `--- END NAME [code] ---` (`fence`/`endFence` in
 * src/agents/shared/promptSafety.ts), one code for the whole query. Only
 * border lines with the code of the first opening border count — the same
 * rule the model is given — so a client message that imitates a border stays
 * text of its section.
 */

export type QueryBlock =
  /** `body`: the text between the borders. `raw`: the section as sent, border lines included. `lines`: lines of the body. */
  | { kind: 'section'; name: string; body: string; raw: string; lines: number }
  /** Text of the query that sits outside every section. */
  | { kind: 'text'; text: string };

const OPEN_BORDER = /^--- (.+) \[([0-9A-Za-z]+)\] ---$/;

/** The opening border on this line: its name and code; null for any other line (a closing border included). */
function openBorderOf(line: string): { name: string; token: string } | null {
  const m = OPEN_BORDER.exec(line);
  if (!m || m[1]!.startsWith('END ')) return null;
  return { name: m[1]!, token: m[2]! };
}

/** Lines outside the sections as one text block; nothing when they are all blank. */
function textBlockOf(lines: string[]): QueryBlock[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]!.trim() === '') start++;
  while (end > start && lines[end - 1]!.trim() === '') end--;
  return start === end ? [] : [{ kind: 'text', text: lines.slice(start, end).join('\n') }];
}

/**
 * The query as ordered blocks. A text with no opening border, or with a
 * section that is never closed, comes back whole as one text block, so a
 * broken query is never shown partly. Sections are top level only: a border
 * inside an open section is text of that section.
 */
export function querySectionsOf(text: string): QueryBlock[] {
  const whole: QueryBlock[] = [{ kind: 'text', text }];
  const lines = text.split('\n').map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l));
  const first = lines.map(openBorderOf).find((b) => b !== null);
  if (!first) return whole;
  const token = first.token;

  const blocks: QueryBlock[] = [];
  let outside: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const open = openBorderOf(lines[i]!);
    if (!open || open.token !== token) {
      outside.push(lines[i]!);
      i++;
      continue;
    }
    const close = lines.indexOf(`--- END ${open.name} [${token}] ---`, i + 1);
    if (close === -1) return whole;
    blocks.push(...textBlockOf(outside));
    outside = [];
    const body = lines.slice(i + 1, close);
    blocks.push({
      kind: 'section',
      name: open.name,
      body: body.join('\n'),
      raw: lines.slice(i, close + 1).join('\n'),
      lines: body.length,
    });
    i = close + 1;
  }
  blocks.push(...textBlockOf(outside));
  return blocks.some((b) => b.kind === 'section') ? blocks : whole;
}
