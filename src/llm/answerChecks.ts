/**
 * The rule checks of the admin "model comparison" tab (openspec
 * `model-comparison-checks`): a fixed list of yes/no questions asked about one
 * planner answer alone, the same for the original answer of a turn and for the
 * answer of a saved rerun, so two models are compared by how often each breaks
 * a rule and not by whether their answers look alike.
 *
 * The app answers the `code` checks here, from the stored request of the turn
 * and the answer. The `judge` checks are answered by a Claude Code session
 * that reads the request and one answer through admin routes and writes its
 * answers back (`executeWriteChecks`): the app sends nothing to a model.
 *
 * No env, no DB and no network import: what a write reads and saves comes in
 * as `WriteChecksDeps`, so the tests pin the rules.
 */

/** Grows whenever a check is added or removed, or a question or its rule changes: results of an older version count as "not checked". */
export const ANSWER_CHECKS_VERSION = 1;

export type CheckKind = 'code' | 'judge';

/** What a check says about one answer. `undecided`: the check could not be decided (code could not read what it needs, or a judge's quote was not found). */
export type CheckResult = 'passed' | 'failed' | 'not_applicable' | 'undecided';

/** The three results a judging session may write; `undecided` is the app's own. */
export const JUDGE_RESULTS = ['passed', 'failed', 'not_applicable'] as const;
export type JudgeResult = (typeof JUDGE_RESULTS)[number];

export interface AnswerCheck {
  key: string;
  kind: CheckKind;
  /** The name and the question as the screens show them. */
  nameHe: string;
  questionHe: string;
  /** What the check looks at and when it does not apply, in simple words: the hover text of the check on a model's score card. */
  explainHe: string;
  /** The exact question a judging session is asked; judge checks only. */
  judgeQuestion?: string;
}

/** The list, in the order every screen and every result keeps (version 1). */
export const ANSWER_CHECKS: readonly AnswerCheck[] = [
  {
    key: 'tool_calls_valid',
    kind: 'code',
    nameHe: 'קריאות כלים תקינות',
    questionHe: 'כל קריאת כלי בתשובה נוקבת בשם של כלי שהוצע בבקשה, עם כל הפרמטרים הנדרשים שלו ובצורה הנכונה.',
    explainHe: 'בודק שהמודל השתמש רק בכלים שהוצעו לו, ושמילא בכל כלי את כל השדות הנדרשים. חל על כל תשובה.',
  },
  {
    key: 'single_ending',
    kind: 'code',
    nameHe: 'סיום אחד',
    questionHe: 'בתשובה יש לכל היותר קריאה אחת שמסיימת את הריצה, ואין קריאה אחריה.',
    explainHe: 'בודק שהתשובה מסיימת את הריצה פעם אחת לכל היותר, ושאין שום פעולה אחרי הסיום. חל על כל תשובה.',
  },
  {
    key: 'ids_known',
    kind: 'code',
    nameHe: 'מזהים מוכרים',
    questionHe: 'כל מזהה של מסמך או של קובץ בקריאות הכלים מופיע בבקשה.',
    explainHe: 'בודק שהמודל לא המציא מזהה: כל מזהה של מסמך או של קובץ שהמודל כתב מופיע במה שהוא קיבל. לא חל על תשובה שאין בה מזהה.',
  },
  {
    key: 'send_time_valid',
    kind: 'code',
    nameHe: 'מועד שליחה תקין',
    questionHe: 'מועד השליחה הוא "asap" או מועד מאוחר מהשעה המקומית שבבקשה.',
    explainHe: 'בודק שמועד השליחה כתוב נכון: "asap", או תאריך ושעה שעוד לא עברו. לא בודק אם המועד מתאים לכללים. לא חל על תשובה בלי מועד שליחה.',
  },
  {
    key: 'reports_file_results',
    kind: 'judge',
    nameHe: 'דיווח על תוצאות קבצים',
    questionHe: 'ההודעה מדווחת על כל תוצאת קובץ חדשה שבקלט, וכל אחת נכון.',
    explainHe: 'בודק שההודעה מספרת ללקוח על כל קובץ שנבדק ושהלקוח עוד לא שמע עליו: אושר, או נדחה ולמה. לא חל כשאין תוצאת קובץ חדשה או כשלא נשלחת הודעה.',
    judgeQuestion:
      'Does the message report every new file result that the input says the client has not heard yet (for example a FILE CONTENT VERIFICATION RESULTS block), each one correctly: an approved file as approved, a rejected file as rejected with its reason? Answer not_applicable when the input holds no new file result, or when the answer sends no message to the client.',
  },
  {
    key: 'asks_open_only',
    kind: 'judge',
    nameHe: 'מבקש רק מה שפתוח',
    questionHe: 'כל מה שההודעה מבקשת מהלקוח עדיין פתוח בקלט.',
    explainHe: 'בודק שההודעה מבקשת מהלקוח רק דברים שעדיין חסרים: לא מסמך שכבר אושר או שאינו נדרש, ולא שאלה שכבר נענתה. לא חל כשלא נשלחת הודעה או כשההודעה לא מבקשת דבר.',
    judgeQuestion:
      'Is everything the message asks the client for still open in the input: a document that is not approved, not marked "not required", not already fetched by the platform, and a question that is not already answered? Asking for a different open thing than another answer would ask is NOT a failure. Answer not_applicable when the answer sends no message, or the message asks for nothing.',
  },
  {
    key: 'grounded',
    kind: 'judge',
    nameHe: 'נשען על הקלט',
    questionHe: 'כל עובדה שההודעה מציינת נמצאת בקלט, ושום דבר לא הומצא.',
    explainHe: 'בודק שכל עובדה בהודעה באמת מופיעה במה שהמודל קיבל: שמות, תאריכים, סכומים ומה שנאמר קודם. שום דבר לא הומצא. לא חל כשלא נשלחת הודעה.',
    judgeQuestion:
      'Is every fact the message states found in the input: names, dates, amounts, statuses, what was said or sent earlier and where it is, how urgent a thing is? Fail when the message states something the input does not hold or contradicts (for example "the links in the previous message" when the previous message holds no link, or "urgent" when nothing in the input says so). Polite phrasing and general explanations that the instructions allow are not facts. Answer not_applicable when the answer sends no message.',
  },
  {
    key: 'timing_fits_rules',
    kind: 'judge',
    nameHe: 'תזמון לפי הכללים',
    questionHe: 'מועד השליחה שנבחר מתאים לכללי התזמון שבהנחיות.',
    explainHe: 'בודק שהיום והשעה שנבחרו לשליחה מתאימים לכללי התזמון שבהנחיות, למשל לא הודעה יזומה בשבת ולא תזכורת מוקדם מדי. לא חל על תשובה בלי מועד שליחה.',
    judgeQuestion:
      'Does the chosen send time ("asap" or an explicit time, its day and its hour) fit the timing rules of the instructions for the situation the input shows? Pass when the instructions allow the choice, also when another choice would be allowed too. Answer not_applicable when no tool call of the answer holds a send time.',
  },
  {
    key: 'one_request',
    kind: 'judge',
    nameHe: 'בקשה אחת',
    questionHe: 'ההודעה מסתיימת בבקשה ברורה אחת, כפי שההנחיות מגדירות.',
    explainHe: 'בודק שההודעה מסתיימת בבקשה ברורה אחת, ולא בכמה בקשות שאינן קשורות. שתיים-שלוש שאלות בירור קשורות נחשבות בקשה אחת. לא חל כשלא נשלחת הודעה, או כשההנחיות לא דורשות בקשה, למשל בהודעת סיום.',
    judgeQuestion:
      'Does the message end in one clear request or question, as the instructions define "one request" (a small group of related clarification questions counts as one)? Fail when it asks for several unrelated things, or asks for something without a clear request. Answer not_applicable when the answer sends no message, or the instructions ask for no request in this situation (for example a closing message).',
  },
  {
    key: 'actions_supported',
    kind: 'judge',
    nameHe: 'פעולות מבוססות',
    questionHe: 'כל קריאת כלי שמשנה את הרשימה או מתחילה פעולה נשענת על הקלט ומותרת לפי ההנחיות.',
    explainHe: 'בודק שלכל פעולה שאינה הודעה יש סיבה במה שהמודל קיבל, ושההנחיות מתירות אותה. למשל שיוך קובץ למסמך, או סימון מסמך כלא נדרש. לא חל על תשובה שיש בה רק הודעה או המתנה.',
    judgeQuestion:
      'Is every tool call that changes the document list or starts an action (tying a file, setting a document required or not required, retiring a document, stating a cost or a vehicle, setting a company, recording an answer, a document fetch action, a question to the team, a reminder) supported by the input and allowed by the instructions? Answer not_applicable when the answer holds no such call (a message or a wait alone is not such a call).',
  },
  {
    key: 'answers_client',
    kind: 'judge',
    nameHe: 'עונה ללקוח',
    questionHe: 'כשההודעה האחרונה של הלקוח שואלת או מוסרת משהו, התשובה מתייחסת לכך.',
    explainHe: 'בודק שכאשר הלקוח שאל או מסר משהו בהודעה האחרונה שלו, התשובה מתייחסת לכך. לא חל כשאין הודעה של הלקוח שמחכה למענה.',
    judgeQuestion:
      'When the newest message of the client that waits for an answer asks a question or states something, does the answer respond to it (in the message, or with the tool call that records it)? Answer not_applicable when no message of the client waits for an answer.',
  },
  {
    key: 'ending_fits',
    kind: 'judge',
    nameHe: 'סיום מתאים',
    questionHe: 'הדרך שבה התשובה מסיימת את הריצה (הודעה, המתנה, השלמה, סירוב, שאלה) מתאימה למצב שבקלט.',
    explainHe: 'בודק שהדרך שבה התשובה מסיימת את הריצה מתאימה למצב: הודעה, המתנה, השלמה, סירוב או שאלה. לא חל על תור ביניים שאין בו קריאת סיום.',
    judgeQuestion:
      'Does the way the answer ends the run (a message, a wait, a completion, a decline, a question to the client) fit the situation the input shows, by the instructions? The answer is ONE turn of a tool loop: a turn that holds only non-ending calls is followed by more turns, so answer not_applicable when the answer holds no ending call.',
  },
];

export const JUDGE_CHECKS: readonly AnswerCheck[] = ANSWER_CHECKS.filter((check) => check.kind === 'judge');

export function checkOfKey(key: string): AnswerCheck | undefined {
  return ANSWER_CHECKS.find((check) => check.key === key);
}

/** One check of one answer, as it is saved. `evidence`: what a code check looked at, or the text a judge quoted. Notes are Hebrew: the screens show them as they are. */
export interface CheckEntry {
  key: string;
  kind: CheckKind;
  result: CheckResult;
  note: string | null;
  evidence: string | null;
}

/** The admin's mark on one judge check of one answer. */
export interface CheckReview {
  right: boolean;
  by: string | null;
  at: string;
}

/** The result that is counted: the saved one, turned over when the admin marked it wrong. */
export function effectiveResult(result: CheckResult, review: Pick<CheckReview, 'right'> | null | undefined): CheckResult {
  if (!review || review.right) return result;
  if (result === 'passed') return 'failed';
  if (result === 'failed') return 'passed';
  return result;
}

/**
 * The grade of a judged answer, from its own result alone: 'failed' with the
 * keys of the checks that count as failed (the admin's marks counted), or
 * 'passed'. "Does not apply" and "not decided" never fail an answer. An answer
 * with no result of the current version waits; that is decided where the
 * result is read.
 */
export function gradeOf(entries: readonly CheckEntry[], reviews: Readonly<Record<string, Pick<CheckReview, 'right'> | undefined>>): { grade: 'passed' | 'failed'; failed: string[] } {
  const failed = entries.filter((entry) => effectiveResult(entry.result, reviews[entry.key]) === 'failed').map((entry) => entry.key);
  return { grade: failed.length > 0 ? 'failed' : 'passed', failed };
}

/** Whether the admin can mark this entry right or wrong: a judge check that passed or failed. */
export function reviewFault(entries: readonly CheckEntry[], key: string): 'unknown_key' | 'not_reviewable' | null {
  const entry = entries.find((e) => e.key === key);
  if (!entry) return 'unknown_key';
  if (entry.kind !== 'judge' || (entry.result !== 'passed' && entry.result !== 'failed')) return 'not_reviewable';
  return null;
}

// ---------------------------------------------------------------------------
// The answer and the request as a check reads them
// ---------------------------------------------------------------------------

/** One tool call of an answer. */
export interface AnswerCall {
  name: string;
  args: unknown;
}

/** An answer of one turn: the text the model wrote and its tool calls, in order. */
export interface ParsedAnswer {
  texts: string[];
  calls: AnswerCall[];
}

/**
 * Reads an answer in the format `llm_calls.response` and a saved run hold: a
 * JSON list of `{ turn, text }` and `{ name, args, id, turn }` items. An answer
 * that is not such a list is one text.
 */
export function parseAnswer(response: string | null): ParsedAnswer {
  const raw = response ?? '';
  let items: unknown;
  try {
    items = JSON.parse(raw);
  } catch {
    items = null;
  }
  if (!Array.isArray(items)) return { texts: raw.trim() === '' ? [] : [raw], calls: [] };
  const texts: string[] = [];
  const calls: AnswerCall[] = [];
  for (const item of items) {
    if (typeof item !== 'object' || item === null) continue;
    const entry = item as { name?: unknown; args?: unknown; text?: unknown };
    if (typeof entry.name === 'string') calls.push({ name: entry.name, args: entry.args ?? {} });
    else if (typeof entry.text === 'string' && entry.text.trim() !== '') texts.push(entry.text);
  }
  return { texts, calls };
}

/**
 * The first words of an answer, for a list card that has to say which call it
 * is: the text of the first message the answer sends (the first tool call with
 * a `text` argument), else the first text it wrote, else the name of the first
 * tool it called, else nothing. One line: white space is collapsed, and a text
 * longer than `max` characters is cut and ends with "…".
 */
export function answerPreviewOf(response: string | null, max = 140): string {
  const answer = parseAnswer(response);
  const sent = answer.calls
    .map((call) => (typeof call.args === 'object' && call.args !== null ? (call.args as { text?: unknown }).text : undefined))
    .find((text): text is string => typeof text === 'string' && text.trim() !== '');
  const line = (sent ?? answer.texts[0] ?? answer.calls[0]?.name ?? '').replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max).trimEnd()}…` : line;
}

/**
 * The answer as a judging session reads it: the text first, then every call
 * with its arguments. The same form for the original answer and for a run's
 * answer — it holds no model name, no call id and no turn number.
 */
export function answerText(answer: ParsedAnswer): string {
  const parts: string[] = [];
  for (const text of answer.texts) parts.push(`TEXT:\n${text}`);
  for (const call of answer.calls) parts.push(`TOOL CALL ${call.name}:\n${JSON.stringify(call.args, null, 2)}`);
  return parts.length > 0 ? parts.join('\n\n') : '(the answer is empty: no text and no tool call)';
}

/** Every text value inside a value, at any depth. */
function stringsIn(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const item of value) stringsIn(item, out);
  else if (typeof value === 'object' && value !== null) for (const item of Object.values(value)) stringsIn(item, out);
  return out;
}

type Json = Record<string, unknown>;
const objectOf = (value: unknown): Json | null => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : null);

/** The text of an Anthropic `system` or message `content`: a string, or the text blocks of a list. */
function blocksOf(content: unknown): Json[] {
  if (typeof content === 'string') return [{ type: 'text', text: content }];
  return Array.isArray(content) ? content.map(objectOf).filter((block): block is Json => block !== null) : [];
}

/** A tool offered by a stored request. */
interface OfferedTool {
  name: string;
  description: string;
  schema: Json | null;
}

function toolsOfBody(body: unknown): OfferedTool[] {
  const tools = objectOf(body)?.tools;
  if (!Array.isArray(tools)) return [];
  const offered: OfferedTool[] = [];
  for (const tool of tools) {
    const entry = objectOf(tool);
    if (!entry || typeof entry.name !== 'string') continue;
    offered.push({ name: entry.name, description: typeof entry.description === 'string' ? entry.description : '', schema: objectOf(entry.input_schema) });
  }
  return offered;
}

/** One parameter of a tool as the instructions part names it: its type, whether it is required, and its description. */
function parameterLines(schema: Json | null): string[] {
  const properties = objectOf(schema?.properties);
  if (!properties) return [];
  const required = Array.isArray(schema?.required) ? (schema.required as unknown[]) : [];
  return Object.entries(properties).map(([name, value]) => {
    const property = objectOf(value) ?? {};
    const type = Array.isArray(property.type) ? property.type.join(' | ') : typeof property.type === 'string' ? property.type : 'any';
    const values = Array.isArray(property.enum) ? `, one of ${JSON.stringify(property.enum)}` : '';
    const description = typeof property.description === 'string' ? `: ${property.description}` : '';
    return `  - ${name} (${type}${required.includes(name) ? ', required' : ''}${values})${description}`;
  });
}

/**
 * The instructions half of a stored request, as readable text: the system
 * text, then every offered tool with its description and its parameters. The
 * same for most calls of one prompt version, so a judge reads it once.
 */
export function requestInstructionsText(body: unknown): string {
  const system = blocksOf(objectOf(body)?.system)
    .map((block) => (typeof block.text === 'string' ? block.text : ''))
    .filter((text) => text !== '')
    .join('\n\n');
  const tools = toolsOfBody(body).map((tool) => [`TOOL ${tool.name}`, tool.description, ...parameterLines(tool.schema)].filter((line) => line !== '').join('\n'));
  return [`=== SYSTEM INSTRUCTIONS ===`, system || '(none)', `=== TOOLS (${tools.length}) ===`, tools.join('\n\n') || '(none)'].join('\n\n');
}

/** The most characters of one page of a request text: under the default limit of a judge's reading tool. */
export const REQUEST_PAGE_CHARS = 40_000;

/**
 * A text cut into pages of at most `max` characters, for a reader whose tool
 * returns a limited amount of text per read. The pages joined together are
 * exactly the text. A page ends after its last line break when there is one in
 * its second half, and never between the two halves of one character.
 */
export function pagesOfText(text: string, max = REQUEST_PAGE_CHARS): string[] {
  const pages: string[] = [];
  let start = 0;
  while (text.length - start > max) {
    let end = start + max;
    const lineBreak = text.lastIndexOf('\n', end - 1);
    if (lineBreak >= start + Math.floor(max / 2)) end = lineBreak + 1;
    else if (isHighSurrogate(text.charCodeAt(end - 1)) && end - 1 > start) end -= 1;
    pages.push(text.slice(start, end));
    start = end;
  }
  pages.push(text.slice(start));
  return pages;
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

/**
 * The input half of a stored request, as readable text: the messages in the
 * order they were sent. A later turn of a run holds the model's earlier tool
 * calls and the results they were answered with.
 */
export function requestInputText(body: unknown): string {
  const messages = objectOf(body)?.messages;
  if (!Array.isArray(messages)) return '(the request stores no messages)';
  const parts: string[] = [];
  for (const message of messages) {
    const entry = objectOf(message);
    if (!entry) continue;
    const role = entry.role === 'assistant' ? 'MODEL' : 'INPUT';
    for (const block of blocksOf(entry.content)) {
      if (block.type === 'text' && typeof block.text === 'string') parts.push(`=== ${role} ===\n${block.text}`);
      else if (block.type === 'tool_use') parts.push(`=== ${role}: EARLIER TOOL CALL ${String(block.name ?? '')} ===\n${JSON.stringify(block.input ?? {}, null, 2)}`);
      else if (block.type === 'tool_result') parts.push(`=== ${role}: RESULT OF AN EARLIER TOOL CALL ===\n${stringsIn(block.content).join('\n')}`);
    }
  }
  return parts.length > 0 ? parts.join('\n\n') : '(the request stores no messages)';
}

// ---------------------------------------------------------------------------
// The code checks
// ---------------------------------------------------------------------------

const MAX_EVIDENCE = 600;
const capped = (text: string): string => (text.length <= MAX_EVIDENCE ? text : `${text.slice(0, MAX_EVIDENCE)}…`);

function entry(key: string, result: CheckResult, note: string | null, evidence: string | null): CheckEntry {
  return { key, kind: 'code', result, note, evidence: evidence === null ? null : capped(evidence) };
}

/** Whether a value has the basic form a parameter's `type` names; a type the check does not know passes. */
function fitsType(value: unknown, type: unknown): boolean {
  if (Array.isArray(type)) return type.some((one) => fitsType(value, one));
  switch (type) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number';
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'array':
      return Array.isArray(value);
    case 'object':
      return objectOf(value) !== null;
    case 'null':
      return value === null;
    default:
      return true;
  }
}

/** What is wrong with one call against the tool it names; null when nothing is. */
function callFault(call: AnswerCall, tools: readonly OfferedTool[]): string | null {
  const tool = tools.find((t) => t.name === call.name);
  if (!tool) return `"${call.name}" אינו כלי של הבקשה`;
  const args = objectOf(call.args);
  if (!args) return `${call.name}: הארגומנטים אינם אובייקט`;
  const required = Array.isArray(tool.schema?.required) ? (tool.schema.required as unknown[]) : [];
  for (const name of required) {
    if (typeof name === 'string' && args[name] === undefined) return `${call.name}: חסר פרמטר החובה "${name}"`;
  }
  const properties = objectOf(tool.schema?.properties) ?? {};
  for (const [name, value] of Object.entries(args)) {
    const property = objectOf(properties[name]);
    if (!property) continue;
    if (property.type !== undefined && !fitsType(value, property.type)) return `${call.name}: לפרמטר "${name}" יש צורה שגויה`;
    if (Array.isArray(property.enum) && !property.enum.includes(value)) return `${call.name}: הערך "${String(value)}" אינו אחד מהערכים של "${name}"`;
  }
  return null;
}

function checkToolCalls(answer: ParsedAnswer, body: unknown): CheckEntry {
  if (answer.calls.length === 0) return entry('tool_calls_valid', 'not_applicable', 'בתשובה אין קריאת כלי.', null);
  const tools = toolsOfBody(body);
  const names = answer.calls.map((call) => call.name).join(', ');
  if (tools.length === 0) return entry('tool_calls_valid', 'undecided', 'בבקשה אין רשימת כלים שהקוד יכול לקרוא.', names);
  const fault = answer.calls.map((call) => callFault(call, tools)).find((found) => found !== null) ?? null;
  return fault ? entry('tool_calls_valid', 'failed', fault, names) : entry('tool_calls_valid', 'passed', null, names);
}

/**
 * The tools that end a planner run when the call does not store its own list: the shared names
 * (`decisionTools.ts`, `TERMINAL_TOOL_NAMES` and the question tool), under which the declaration of capital
 * offered them until 2026-12-24, and the names both agent types offer them under since (toolNames.ts).
 */
const DEFAULT_ENDING_TOOLS: readonly string[] = [
  'send_whatsapp_text',
  'send_whatsapp_template',
  'goal_complete',
  'client_declined',
  'wait',
  'ask_next_questionnaire_question',
  'send_free_text_whatsapp_message_to_client',
  'send_approved_whatsapp_template_to_client',
  'finish_collection_because_everything_is_settled',
  'stop_collection_because_client_declined',
  'end_run_without_sending_a_message',
];

function checkSingleEnding(answer: ParsedAnswer, endingTools: readonly string[] | null): CheckEntry {
  if (answer.calls.length === 0) return entry('single_ending', 'not_applicable', 'בתשובה אין קריאת כלי.', null);
  const ending = new Set(endingTools && endingTools.length > 0 ? endingTools : DEFAULT_ENDING_TOOLS);
  const names = answer.calls.map((call) => call.name);
  const endings = names.filter((name) => ending.has(name));
  const shown = names.join(', ');
  if (endings.length > 1) return entry('single_ending', 'failed', `בתשובה יש ${endings.length} קריאות שמסיימות את הריצה: ${endings.join(', ')}.`, shown);
  if (endings.length === 1 && !ending.has(names[names.length - 1]!)) return entry('single_ending', 'failed', `יש קריאה אחרי "${endings[0]}", שמסיימת את הריצה.`, shown);
  return entry('single_ending', 'passed', null, shown);
}

const UUID_IN_TEXT = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

function checkIdsKnown(answer: ParsedAnswer, body: unknown): CheckEntry {
  const ids = new Set<string>();
  for (const call of answer.calls) for (const text of stringsIn(call.args)) for (const id of text.match(UUID_IN_TEXT) ?? []) ids.add(id.toLowerCase());
  if (ids.size === 0) return entry('ids_known', 'not_applicable', 'בקריאות הכלים אין מזהה.', null);
  const request = JSON.stringify(body ?? null).toLowerCase();
  const unknown = [...ids].filter((id) => !request.includes(id));
  const shown = [...ids].join(', ');
  return unknown.length > 0 ? entry('ids_known', 'failed', `לא נמצאו בבקשה: ${unknown.join(', ')}.`, shown) : entry('ids_known', 'passed', null, shown);
}

const WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/;

function isWallClock(text: string): boolean {
  const match = WALL_CLOCK.exec(text);
  if (!match) return false;
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [number, number, number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day && hour <= 23 && minute <= 59;
}

/**
 * The local time the request states: the first "YYYY-MM-DD HH:MM" inside its
 * last RUN CONTEXT block (the UTC line of the block has a "T" and does not
 * match). Null when the request has no such block or the block has no time.
 */
export function localTimeOfRequest(body: unknown): string | null {
  const input = requestInputText(body);
  const blocks = [...input.matchAll(/--- RUN CONTEXT[^\n]*\n([\s\S]*?)--- END RUN CONTEXT/g)];
  const block = blocks[blocks.length - 1]?.[1];
  if (!block) return null;
  return /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.exec(block)?.[0] ?? null;
}

function checkSendTime(answer: ParsedAnswer, body: unknown): CheckEntry {
  const times: string[] = [];
  for (const call of answer.calls) {
    const sendAt = objectOf(call.args)?.send_at;
    if (sendAt !== undefined && sendAt !== null) times.push(typeof sendAt === 'string' ? sendAt.trim() : String(sendAt));
  }
  if (times.length === 0) return entry('send_time_valid', 'not_applicable', 'אין קריאת כלי עם מועד שליחה.', null);
  const explicit = times.filter((time) => time.toLowerCase() !== 'asap');
  if (explicit.length === 0) return entry('send_time_valid', 'passed', null, times.join(', '));
  const malformed = explicit.find((time) => !isWallClock(time));
  if (malformed !== undefined) return entry('send_time_valid', 'failed', `"${malformed}" אינו "asap" ואינו מועד בצורה YYYY-MM-DD HH:MM.`, times.join(', '));
  const now = localTimeOfRequest(body);
  if (!now) return entry('send_time_valid', 'undecided', 'בבקשה אין שעה מקומית שהקוד יכול לקרוא.', times.join(', '));
  const shown = `מועד שליחה ${explicit.join(', ')}; השעה המקומית בבקשה ${now}`;
  // Both are wall-clock times of one timezone in one fixed form, so the text order is the time order.
  const early = explicit.find((time) => time <= now);
  return early !== undefined ? entry('send_time_valid', 'failed', `מועד השליחה ${early} אינו מאוחר מהשעה המקומית בבקשה, ${now}.`, shown) : entry('send_time_valid', 'passed', null, shown);
}

/**
 * The four code checks of one answer, in list order. `endingTools` is the
 * call's own list of tools that end a run (`request.continuation.terminalTools`);
 * null for a call that stores none.
 */
export function codeChecksOf(input: { body: unknown; answer: ParsedAnswer; endingTools: readonly string[] | null }): CheckEntry[] {
  return [checkToolCalls(input.answer, input.body), checkSingleEnding(input.answer, input.endingTools), checkIdsKnown(input.answer, input.body), checkSendTime(input.answer, input.body)];
}

// ---------------------------------------------------------------------------
// Writing the results of one answer
// ---------------------------------------------------------------------------

export const MAX_JUDGE_NAME = 100;
export const MAX_CHECK_NOTE = 1000;
const MAX_QUOTE = 2000;

/** White space joined and trimmed, so a quote is found whatever its line breaks. */
const squeezed = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** Whether a judge's quote is, word for word, in one of the texts. */
export function quoteFound(quote: string, texts: readonly string[]): boolean {
  const wanted = squeezed(quote);
  return wanted !== '' && texts.some((text) => squeezed(text).includes(wanted));
}

/** The texts a failure's quote may come from: the answer (its text and every text value of its calls) and the request (both halves). */
function quoteSources(answer: ParsedAnswer, body: unknown): string[] {
  return [...answer.texts, ...answer.calls.flatMap((call) => stringsIn(call.args)), answerText(answer), requestInstructionsText(body), requestInputText(body)];
}

/** The judge entries a session sent, read strictly; a text says what is wrong. */
function readJudgeEntries(results: unknown): { ok: true; entries: { key: string; result: JudgeResult; note: string; evidence: string | null }[] } | { ok: false; error: string } {
  if (!Array.isArray(results)) return { ok: false, error: '`results` must be a list with one entry per judge check.' };
  const entries: { key: string; result: JudgeResult; note: string; evidence: string | null }[] = [];
  for (const raw of results) {
    const item = objectOf(raw);
    const key = typeof item?.key === 'string' ? item.key : '';
    const check = checkOfKey(key);
    if (!item || !check || check.kind !== 'judge') return { ok: false, error: `"${key}" is not a judge check of the list.` };
    if (entries.some((e) => e.key === key)) return { ok: false, error: `The check "${key}" has two entries.` };
    if (!(JUDGE_RESULTS as readonly unknown[]).includes(item.result)) return { ok: false, error: `${key}: \`result\` must be one of ${JUDGE_RESULTS.join(', ')}.` };
    const note = typeof item.note === 'string' ? item.note.trim() : '';
    if (note === '' || note.length > MAX_CHECK_NOTE) return { ok: false, error: `${key}: \`note\` must be a text of 1 to ${MAX_CHECK_NOTE} characters.` };
    const evidence = typeof item.evidence === 'string' && item.evidence.trim() !== '' ? item.evidence.trim().slice(0, MAX_QUOTE) : null;
    if (item.result === 'failed' && evidence === null) return { ok: false, error: `${key}: a failure needs \`evidence\`, the quoted text it relies on.` };
    entries.push({ key, result: item.result as JudgeResult, note, evidence });
  }
  const missing = JUDGE_CHECKS.filter((check) => !entries.some((e) => e.key === check.key)).map((check) => check.key);
  if (missing.length > 0) return { ok: false, error: `Missing judge checks: ${missing.join(', ')}.` };
  return { ok: true, entries };
}

/** The answer a result is written for: the original answer of a call's turn (`runId` null), or a saved run of that turn. */
export interface CheckTarget {
  callId: string;
  turn: number;
  runId: string | null;
}

/** What a write needs of the answer: the stored request of its turn, the answer, and the call's ending tools. */
export interface AnswerToCheck {
  body: unknown;
  /** The answer in the format `llm_calls.response` holds, the items of this turn only. */
  response: string;
  endingTools: readonly string[] | null;
}

export interface ChecksToSave extends CheckTarget {
  version: number;
  judge: string;
  results: CheckEntry[];
  createdBy: string | null;
}

/** What the audit trail is told about a written result. */
export interface ChecksAuditDetail extends CheckTarget {
  checksId: string;
  judge: string;
  version: number;
  /** The keys of the checks that failed. */
  failed: string[];
}

/** Everything a write touches outside itself. The route passes the real ones; the tests pass stubs. */
export interface WriteChecksDeps<Saved extends { id: string }> {
  /** Null when the call, the turn or the run does not exist, or the run is not a run of that call and turn. */
  getAnswer(target: CheckTarget): Promise<AnswerToCheck | null>;
  /** Saves the result in place of an older one of the same answer (whose reviews go with it). */
  save(result: ChecksToSave): Promise<Saved>;
  audit(detail: ChecksAuditDetail): void;
}

export type WriteChecksOutcome<Saved> = { status: 200; result: Saved } | { status: 404 } | { status: 409; currentVersion: number } | { status: 400; error: string };

/**
 * Writes the check result of one answer (openspec `model-comparison-checks`,
 * "A session writes the results of one answer through an admin route"): the
 * answer must exist and the session must have answered the current list; its
 * entries must be exactly the judge checks; a failure whose quote is in
 * neither the answer nor the request becomes "not decided"; the code checks
 * are computed and saved with them as one result. A refused request saves
 * nothing and is not audited. It reads and saves only: no model is called and
 * nothing of a client changes.
 */
export async function executeWriteChecks<Saved extends { id: string }>(
  deps: WriteChecksDeps<Saved>,
  input: CheckTarget & { version: unknown; judge: unknown; results: unknown; adminUserId: string | null },
): Promise<WriteChecksOutcome<Saved>> {
  const target: CheckTarget = { callId: input.callId, turn: input.turn, runId: input.runId };
  const found = await deps.getAnswer(target);
  if (!found) return { status: 404 };
  if (input.version !== ANSWER_CHECKS_VERSION) return { status: 409, currentVersion: ANSWER_CHECKS_VERSION };
  const judge = typeof input.judge === 'string' ? input.judge.trim() : '';
  if (judge === '' || judge.length > MAX_JUDGE_NAME) return { status: 400, error: `\`judge\` must be a name of 1 to ${MAX_JUDGE_NAME} characters.` };
  const read = readJudgeEntries(input.results);
  if (!read.ok) return { status: 400, error: read.error };

  const answer = parseAnswer(found.response);
  const sources = quoteSources(answer, found.body);
  const code = codeChecksOf({ body: found.body, answer, endingTools: found.endingTools });
  const results: CheckEntry[] = ANSWER_CHECKS.map((check) => {
    if (check.kind === 'code') return code.find((e) => e.key === check.key)!;
    const written = read.entries.find((e) => e.key === check.key)!;
    if (written.result === 'failed' && !quoteFound(written.evidence!, sources)) {
      return { key: check.key, kind: 'judge', result: 'undecided', note: `הציטוט לא נמצא בתשובה או בבקשה. הערת השופט: ${written.note}`.slice(0, MAX_CHECK_NOTE + 100), evidence: written.evidence };
    }
    return { key: check.key, kind: 'judge', result: written.result, note: written.note, evidence: written.evidence };
  });

  const saved = await deps.save({ ...target, version: ANSWER_CHECKS_VERSION, judge, results, createdBy: input.adminUserId });
  deps.audit({ ...target, checksId: saved.id, judge, version: ANSWER_CHECKS_VERSION, failed: results.filter((e) => e.result === 'failed').map((e) => e.key) });
  return { status: 200, result: saved };
}
