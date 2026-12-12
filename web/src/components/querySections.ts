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

/**
 * One piece of a section body (openspec `llm-call-modal-section-cards`): an
 * item the screen draws as a card, or lines that belong to no item. The text
 * is whole lines of the body, unchanged. `parts` — the item cut again into
 * inner cards (the files of one message).
 */
export type SectionPart = { kind: 'text'; text: string } | { kind: 'item'; text: string; parts?: SectionPart[] };

interface ItemRule {
  /** The first line of an item. */
  itemStart: RegExp;
  /** The start counts only on the first line or after a blank line: the item holds free text that could imitate a start. */
  afterBlankOnly?: boolean;
  /** What ends an item before the next start: a blank line, a line that is not indented, or a line matching a pattern. Absent: the item runs to the next start. */
  itemEnd?: 'blank' | 'unindented' | RegExp;
  /** A second cut inside each item. */
  inner?: ItemRule;
  /** A start counts only after a line matching this was seen in the same lines (the lines before it are free text). */
  onlyAfter?: RegExp;
}

/**
 * The item form of each section, by the start of the section name. Each row
 * repeats what its builder in src/agents/declarationOfCapital/prompt.ts
 * writes; tests/querySectionItems.test.ts feeds the real builders, so a
 * changed form fails a test instead of silently showing one box.
 */
const ITEM_RULES: readonly (readonly [string, ItemRule])[] = [
  // buildFormAnswersSection: "שאלה: …\nתשובה: …", pairs joined by a blank line.
  ['SUBMITTED QUESTIONNAIRE', { itemStart: /^שאלה: /, afterBlankOnly: true }],
  // renderThreadMessage: "[#N] <ISO time> | via: <channel> | FROM: …", messages joined by a blank line. Under the
  // text of a message, filesByMessage: an attachments heading, then file lines and their analysis, indented.
  [
    'MESSAGE THREAD',
    {
      itemStart: /^\[#\d+\] \d{4}-\d{2}-\d{2}T[\d:.]+Z \| via: /,
      afterBlankOnly: true,
      inner: { itemStart: /^ {2}- /, itemEnd: 'unindented', onlyAfter: /^Attachments (?:received and stored:|the client sent with this message that the platform could NOT store)/ },
    },
  ],
  // buildTypeRequirementsSection: one fixed opening line, a blank line, then one line per type.
  ['DOCUMENT TYPE REQUIREMENTS', { itemStart: /^\[type: [^\]]+\] / }],
  // buildDocumentsSection: one line per row.
  ['REQUIRED DOCUMENTS', { itemStart: /^\[id: [^\]]+\] / }],
  // Calls recorded before openspec `planner-files-under-messages`: a group per message, joined by a blank line; inside it only file lines and their analysis are indented.
  ['FILES', { itemStart: /^Message #\d+/, afterBlankOnly: true, inner: { itemStart: /^ {2}- /, itemEnd: 'unindented' } }],
  // buildDocumentFetchSection: a block per site, then a blank line and one closing sentence.
  ['WEBSITE DOWNLOADS', { itemStart: /^— מקור: /, itemEnd: 'blank' }],
  // buildWhatsAppTemplatesSection: a heading, then one line per template; the hidden templates follow their own heading.
  ['WHATSAPP TEMPLATES', { itemStart: /^\[(?:template_id: |hidden\] )/, itemEnd: /^not usable for this client/ }],
  // Calls recorded before openspec `whatsapp-templates-own-block`: the templates were listed under the status lines of WHATSAPP CHANNEL.
  ['WHATSAPP CHANNEL', { itemStart: /^\[(?:template_id: |hidden\] )/, itemEnd: /^not usable for this client/ }],
  // Calls recorded before openspec `verification-results-until-delivery`: the planner read its own undelivered replies, "[draft N] …" then the draft text, drafts joined by a blank line. The block is no longer sent.
  ['UNSENT DRAFTS', { itemStart: /^\[draft \d+\] /, afterBlankOnly: true }],
  // buildTeamQuestionsSection: instruction lines, a blank line, then "[question N] asked …" blocks.
  ['QUESTIONS TO THE TEAM', { itemStart: /^\[question \d+\] asked /, afterBlankOnly: true }],
  // Calls recorded before openspec `status-after-lists-and-team-questions-name`: the same block under its old name.
  ['TEAM QUESTIONS', { itemStart: /^\[question \d+\] asked /, afterBlankOnly: true }],
  // buildVerificationResultsSection: one instruction line, then one line per checked file.
  ['FILE CONTENT VERIFICATION RESULTS', { itemStart: /^\[document id: / }],
  // Calls recorded before openspec `verification-results-until-delivery`: the same block under its old name.
  ['VERIFICATION RESULTS', { itemStart: /^\[document id: / }],
];

function itemRuleOf(name: string): ItemRule | null {
  const row = ITEM_RULES.find(([key]) => name === key || name.startsWith(`${key} `));
  return row ? row[1] : null;
}

const isBlank = (line: string): boolean => line.trim() === '';

function endsItem(line: string, end: ItemRule['itemEnd']): boolean {
  if (end === undefined) return false;
  if (end === 'blank') return isBlank(line);
  if (end === 'unindented') return !isBlank(line) && !/^\s/.test(line);
  return end.test(line);
}

/** The lines cut into parts by one rule. Blank edges of a part are not kept; a part of blank lines only is dropped. */
function cutLines(lines: readonly string[], rule: ItemRule): SectionPart[] {
  const parts: SectionPart[] = [];
  let kind: SectionPart['kind'] = 'text';
  let current: string[] = [];
  const flush = (): void => {
    let start = 0;
    let end = current.length;
    while (start < end && isBlank(current[start]!)) start++;
    while (end > start && isBlank(current[end - 1]!)) end--;
    const kept = current.slice(start, end);
    current = [];
    if (kept.length === 0) return;
    const text = kept.join('\n');
    if (kind === 'text') {
      parts.push({ kind: 'text', text });
      return;
    }
    const inner = rule.inner ? cutLines(kept, rule.inner) : [];
    parts.push(inner.some((p) => p.kind === 'item') ? { kind: 'item', text, parts: inner } : { kind: 'item', text });
  };
  let armed = rule.onlyAfter === undefined;
  lines.forEach((line, i) => {
    if (!armed && rule.onlyAfter!.test(line)) armed = true;
    const starts = armed && rule.itemStart.test(line) && (!rule.afterBlankOnly || i === 0 || isBlank(lines[i - 1]!));
    if (starts) {
      flush();
      kind = 'item';
    } else if (kind === 'item' && endsItem(line, rule.itemEnd)) {
      flush();
      kind = 'text';
    }
    current.push(line);
  });
  flush();
  return parts;
}

/**
 * A section body as ordered parts: its items and the lines between them. A
 * section with no item form, or a body in which no item starts, comes back as
 * one text part holding the body unchanged — the screen then shows it in one box.
 */
export function sectionPartsOf(name: string, body: string): SectionPart[] {
  const whole: SectionPart[] = [{ kind: 'text', text: body }];
  const rule = itemRuleOf(name);
  if (!rule) return whole;
  const parts = cutLines(body.split('\n'), rule);
  return parts.some((p) => p.kind === 'item') ? parts : whole;
}

/**
 * The number of cards an open section shows (openspec
 * `llm-call-modal-section-card-count`): its top-level items only, so a card
 * inside a card and the plain lines between cards are not counted. 0 for a
 * section shown in one text box.
 */
export function sectionItemCountOf(name: string, body: string): number {
  return sectionPartsOf(name, body).filter((p) => p.kind === 'item').length;
}
