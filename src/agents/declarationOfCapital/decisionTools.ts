import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { CAPITAL_DOCUMENT_PAPER_VALUES } from './catalog.js';
import type { DecisionContext, DecisionResponse } from './decisionSchema.js';

/**
 * The planner's tools (openspec `planner-answer-tools`).
 *
 * One deep JSON form made Anthropic's structured-output compiler refuse every
 * planner call ("The compiled grammar is too large", measured 2026-10-14: the
 * stated-cost sub-form nested four levels deep in two lists). Instead the
 * model is offered small tools, each with a FLAT parameter list — every
 * parameter required, never nullable, never an object or a list of objects.
 *
 * Since 2026-11-27 the planner is a tool loop (llm/toolLoop.ts): every
 * turn's calls are judged and executed at once and answered with their real
 * result, and the run ends on an accepted TERMINAL call — a message
 * (`send_whatsapp_text` / `send_whatsapp_template`), `goal_complete`,
 * `client_declined` or `wait`. There is no `conclude` and no decision label.
 * `assembleCalls` turns the calls of one unit (one or a few calls that belong
 * together) into the raw `DecisionResponse` the validators read, so
 * `normalizeChanges` stays the single business-rule authority.
 *
 * "None" is the empty value of the parameter's type: '' for text, [] for a
 * list, 0 for a number. The shape test (tests/decisionTools.test.ts) fails
 * when a tool breaks these rules.
 */

/** The closed paper list an instance may name, plus '' for a type without papers (openspec `document-papers`). */
const PAPER_KEY_VALUES = ['', ...CAPITAL_DOCUMENT_PAPER_VALUES] as [string, ...string[]];

const EVIDENCE_PARAMS = {
  evidence_message_id: z.string().describe("Id of the client's inbound message this rests on; '' when none."),
  evidence_quote: z.string().describe("Verbatim quote from that message; '' when none."),
};

export const DOCUMENT_FETCH_ACTIONS = ['client_agreed', 'start_login', 'cancel'] as const;

/** One planner tool: its name, the one-line description the model reads, and its flat parameter schema. */
export interface DecisionTool {
  name: DecisionToolName;
  description: string;
  params: z.ZodObject<z.ZodRawShape>;
}

const REASONING_PARAM = { reasoning: z.string().describe('Short reasoning for how this run ends, in Hebrew.') };

/** The five tools whose accepted call ends the run. */
export const TERMINAL_TOOL_NAMES = ['send_whatsapp_text', 'send_whatsapp_template', 'goal_complete', 'client_declined', 'wait'] as const;
export type TerminalToolName = (typeof TERMINAL_TOOL_NAMES)[number];

const TERMINAL_TOOLS: DecisionTool[] = [
  {
    name: 'send_whatsapp_text',
    description:
      'Schedule the one free-form WhatsApp message of this run (only while the 24h window is open) and END the run. Call it after the results of your other calls (a tie returns its verification verdict).',
    params: z
      .object({
        text: z.string().describe('The message text, plain text.'),
        send_at: z.string().describe('"YYYY-MM-DD HH:MM" in the accountant\'s timezone, or "asap" for a reply to a client who is waiting now.'),
        ...REASONING_PARAM,
      })
      .strict(),
  },
  {
    name: 'send_whatsapp_template',
    description: 'Schedule the one approved WhatsApp template message of this run (the only option outside the 24h window) and END the run.',
    params: z
      .object({
        template_id: z.string().describe('The template id from the WHATSAPP TEMPLATES section.'),
        variables: z.array(z.string()).describe('The {{n}} variable values, exactly as many as the template needs.'),
        send_at: z.string().describe('"YYYY-MM-DD HH:MM" in the accountant\'s timezone, or "asap".'),
        ...REASONING_PARAM,
      })
      .strict(),
  },
  {
    name: 'goal_complete',
    description:
      'END the run with the goal complete: every checklist row is approved / stated / not_required. No confirmation from the client is needed and none is asked for. The system sends the fixed closing message; no send_* call.',
    params: z.object({ ...REASONING_PARAM }).strict(),
  },
  {
    name: 'client_declined',
    description:
      'END the run: the client refused the WhatsApp collection in words. Call it alone — no message, no tie, no checklist change; the system sends the fixed acknowledgement.',
    params: z.object({ ...REASONING_PARAM }).strict(),
  },
  {
    name: 'wait',
    description:
      "END the run with NO message and nothing scheduled: you write nothing to the client until the client writes or the office acts. Your own decision, for when a message now would tell the client nothing new and ask for nothing useful because the next step is in someone else's hands (for example: everything left depends on an open question to the team; the client asked for no reminders and will write). Not in a run that asked the team, tied a file or changed the checklist: the client hears that first. Never instead of a message that can still move the collection forward.",
    params: z.object({ reason: z.string().describe('One short sentence in Hebrew: what you are waiting for. The accountant sees it.') }).strict(),
  },
];

const ALWAYS_TOOLS: DecisionTool[] = [
  ...TERMINAL_TOOLS,
  {
    name: 'ask_team',
    description:
      "Ask the client's team member at the office one question you cannot settle yourself (office practice, an unusual document, a tax judgement). Before this run's message, which tells the client you will check with the office (send_at \"asap\"); never while a question is still open (see QUESTIONS TO THE TEAM).",
    params: z
      .object({
        question: z.string().describe('The question for the team member, in Hebrew, self-contained.'),
        why: z.string().describe("Why you cannot answer it yourself, in one or two sentences; '' when obvious."),
        evidence_message_id: z.string().describe("Id of the client's inbound message that raised it; '' when none."),
      })
      .strict(),
  },
  {
    name: 'mark_collected',
    description: 'A required document the client provided without a file in this thread (handed to the office another way); it waits for the accountant as "claimed".',
    params: z.object({ document_id: z.string() }).strict(),
  },
  {
    name: 'tie_file',
    description:
      'A received file IS this required document. The system verifies the document at once and the result is the verdict (approved with the facts read / rejected with the reasons / not yet checked). Evidence ("" / "") is needed only when the code cannot confirm the company of the file or of the item.',
    params: z
      .object({
        file_id: z.string(),
        document_id: z.string(),
        ...EVIDENCE_PARAMS,
      })
      .strict(),
  },
];
const INTAKE_TOOLS: DecisionTool[] = [
  {
    name: 'set_required',
    description:
      "Settle an unresolved catalog row on the client's explicit words: required (then add_instance for each concrete item) or not_required. For required only, a self-evident file (its content analysis says so) may stand instead of the quote: then exactly one of the evidence pair or proven_by_file_id is non-empty.",
    params: z
      .object({
        document_id: z.string(),
        resolution: z.enum(['required', 'not_required']),
        ...EVIDENCE_PARAMS,
        proven_by_file_id: z
          .string()
          .describe("Id of a SELF-EVIDENT file (marked so in its content analysis) that proves the one instance of this required row; '' otherwise."),
      })
      .strict(),
  },
  {
    name: 'add_instance',
    description:
      'One concrete item under a catalog row: a row resolved required in this same turn, or an already-resolved row. Exactly one of the evidence pair or proven_by_file_id is non-empty. The result names the id of the row it created.',
    params: z
      .object({
        anchor_document_id: z.string().describe('The catalog row this item belongs to.'),
        name: z.string().describe('Specific item name, including the company for a bank/fund/policy.'),
        description: z.string().describe("Short description; '' when none."),
        already_provided: z.boolean().describe('The office already holds this document (claimed).'),
        file_ids: z.array(z.string()).describe('Ids of already-received files that ARE this document; [] when none.'),
        paper_key: z.enum(PAPER_KEY_VALUES).describe("The paper this item stands for; '' for a type without papers."),
        ...EVIDENCE_PARAMS,
        proven_by_file_id: z
          .string()
          .describe(
            "Instead of the evidence pair: the id of a SELF-EVIDENT file (marked so in its content analysis) that IS this item, or of an APPROVED purchase contract whose proven seller kind calls for this item; '' otherwise.",
          ),
      })
      .strict(),
  },
  {
    name: 'state_cost',
    description:
      'A purchase cost the client stated in the chat for a PROPERTY cost-declaration item (paper cost_declaration only — a vehicle is stated with state_vehicle, never here): an existing item (document_id set, instance_name ""), or an item added in this same turn (document_id "", instance_name = that add_instance name); an item added in an earlier turn is named by the id its result returned.',
    params: z
      .object({
        document_id: z.string(),
        instance_name: z.string(),
        amount: z.number().describe('The amount as a number.'),
        currency: z.string().describe('Three-letter code; ILS unless the client named another currency.'),
        ...EVIDENCE_PARAMS,
      })
      .strict(),
  },
  {
    name: 'state_vehicle',
    description:
      "Vehicle facts the client stated in the chat for a client-vehicle-declaration item (paper vehicle_declaration): an existing item (document_id set, instance_name \"\") — pending, or already stated when adding facts — or an item added in this same turn (document_id \"\", instance_name = that add_instance name). Give ONLY facts the client wrote in the quoted message, spelled as there — the car's name in the item name or the questionnaire is not a quote and must stay ''; '' / 0 = not stated. All empty with a quote = the client knows nothing more (the item still closes).",
    params: z
      .object({
        document_id: z.string(),
        instance_name: z.string(),
        manufacturer: z.string().describe("The make as the client wrote it; '' when not stated."),
        model: z.string().describe("The model as the client wrote it; '' when not stated."),
        production_year: z.number().describe('Four-digit production year; 0 when not stated.'),
        license_plate: z.string().describe("The plate, digits only; '' when not stated."),
        purchase_cost: z.number().describe('The purchase cost as a number; 0 when not stated.'),
        currency: z.string().describe("Three-letter code; ILS unless the client named another currency; '' when no cost."),
        ...EVIDENCE_PARAMS,
      })
      .strict(),
  },
  {
    name: 'retire_document',
    description: 'Remove a checklist row the requirements ladder replaced. Exactly one of the evidence pair or proven_by_file_id is non-empty.',
    params: z
      .object({
        document_id: z.string(),
        ...EVIDENCE_PARAMS,
        proven_by_file_id: z.string().describe("Id of an APPROVED purchase contract whose proven seller kind calls for this retirement; '' otherwise."),
      })
      .strict(),
  },
  {
    name: 'set_company',
    description:
      'The company that manages a pending fund / account / policy row whose line says "חברה: לא ידועה", on the client\'s words: the row keeps its id and status and its name gains the company. One row per call; a further company the client names for the same row is an add_instance.',
    params: z
      .object({
        document_id: z.string(),
        company: z.string().describe('The company as the client named it.'),
        ...EVIDENCE_PARAMS,
      })
      .strict(),
  },
];
const DOCUMENT_FETCH_TOOL: DecisionTool = {
  name: 'document_fetch',
  description: 'A document-fetch step for one provider (see the WEBSITE DOWNLOADS sections for the actions allowed now). Applied together with this run\'s message.',
  params: z
    .object({
      action: z.enum(DOCUMENT_FETCH_ACTIONS),
      provider: z.string().describe('The provider id of a WEBSITE DOWNLOADS section.'),
      document_keys: z.array(z.string()).describe("The provider's document-type keys the client agreed to; [] = all pending."),
    })
    .strict(),
};

/**
 * The annual report agent's own tool (openspec `intake-questions`): the
 * client's answer to one predefined intake question, with the client's words.
 * Not a tool of the capital declaration list.
 */
const RECORD_ANSWER_TOOL: DecisionTool = {
  name: 'record_answer',
  description:
    "Record the client's answer to one intake question of the INTAKE QUESTIONS AND ANSWERS section, on the client's own words. One call per question; a later call for the same question replaces the stored answer (a correction). In the same turn, settle the document types the question decides (set_required, add_instance).",
  params: z
    .object({
      question_key: z.string().describe('The key of the question, from the INTAKE QUESTIONS AND ANSWERS section.'),
      answer: z.string().describe("A short summary of the client's answer, in Hebrew."),
      quote: z.string().describe("Verbatim quote of the client's words, from one of the client's messages."),
    })
    .strict(),
};

/** The names of the capital declaration list (DECISION_TOOLS). */
export const DECISION_TOOL_NAMES = [
  'send_whatsapp_text',
  'send_whatsapp_template',
  'goal_complete',
  'client_declined',
  'wait',
  'mark_collected',
  'tie_file',
  'set_required',
  'add_instance',
  'state_cost',
  'state_vehicle',
  'retire_document',
  'set_company',
  'document_fetch',
  'ask_team',
] as const;
/** Every tool of every collector agent type: the step names of the trace and the parsed-call type. */
/** The tools of a type with fixed reminders (openspec `weekly-reminder`): none of them ends the run. */
export const REMINDER_TOOL_NAMES = ['create_future_reminder', 'remove_future_reminder', 'stop_weekly_reminders'] as const;
export type ReminderToolName = (typeof REMINDER_TOOL_NAMES)[number];
export const ALL_TOOL_NAMES = [...DECISION_TOOL_NAMES, 'record_answer', ...REMINDER_TOOL_NAMES] as const;
export type DecisionToolName = (typeof ALL_TOOL_NAMES)[number];

export function isTerminalTool(name: string): name is TerminalToolName {
  return (TERMINAL_TOOL_NAMES as readonly string[]).includes(name);
}

export function isReminderTool(name: string): name is ReminderToolName {
  return (REMINDER_TOOL_NAMES as readonly string[]).includes(name);
}

/**
 * The tools of EVERY planner request, in one fixed order (openspec
 * `planner-static-tool-list`). A provider's prompt cache reads the request as
 * tools → instructions → input, so one tool more or less makes the whole
 * request miss: the list never depends on the client or on its state. A tool
 * that does not apply now is still sent; a call to it is refused by the
 * `tool_calls` check (`toolUnavailableReason`).
 */
export const DECISION_TOOLS: readonly DecisionTool[] = [...ALWAYS_TOOLS, ...INTAKE_TOOLS, DOCUMENT_FETCH_TOOL];

const toolNamed = (name: DecisionToolName): DecisionTool => {
  const tool = DECISION_TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`decisionTools: no tool named ${name}`);
  return tool;
};

/**
 * The definitions of a type whose planner only answers (openspec
 * `weekly-reminder`): no send time — code picks it.
 */
const ANSWER_ONLY_TOOLS: Partial<Record<DecisionToolName, DecisionTool>> = {
  send_whatsapp_text: {
    name: 'send_whatsapp_text',
    description:
      'Send the one free-form WhatsApp message of this run (only while the 24h window is open) and END the run. The system sends it at once. Call it after the results of your other calls (a tie returns its verification verdict).',
    params: z.object({ text: z.string().describe('The message text, plain text.'), ...REASONING_PARAM }).strict(),
  },
  send_whatsapp_template: {
    name: 'send_whatsapp_template',
    description:
      'Send the one approved WhatsApp template message of this run (the only option outside the 24h window) and END the run. The system picks the time: the next moment inside working hours.',
    params: z
      .object({
        template_id: z.string().describe('The template id from the WHATSAPP TEMPLATES section.'),
        variables: z.array(z.string()).describe('The {{n}} variable values, exactly as many as the template needs.'),
        ...REASONING_PARAM,
      })
      .strict(),
  },
  wait: {
    name: 'wait',
    description:
      "END the run with NO message: what the client wrote needs no answer (for example \"ok\" or \"thanks\"). It does not stop the reminders. Not in a run that asked the team, tied a file or changed the checklist: the client hears that first. Never when the client asked or sent something.",
    params: z.object({ reason: z.string().describe('One short sentence in Hebrew: why no answer is needed. The accountant may see it.') }).strict(),
  },
  ask_team: {
    name: 'ask_team',
    description:
      "Ask the client's team member at the office one question you cannot settle yourself (office practice, an unusual document, a tax judgement). Before this run's message, which tells the client you will check with the office; never while a question is still open (see QUESTIONS TO THE TEAM).",
    params: toolNamed('ask_team').params,
  },
};

/**
 * The reminder tools (openspec `weekly-reminder`), judged by the rules of
 * weeklyReminder.ts. Code writes every reminder: the agent gives a time and an
 * internal reason, never a text. None of them ends the run.
 */
const REMINDER_TOOLS: readonly DecisionTool[] = [
  {
    name: 'create_future_reminder',
    description:
      'Create the one future reminder of this client: the system sends its fixed, general reminder text at that time if the collection is still open. Only for a specific reason from the conversation: the client asked to be reminded at a time, or said when a document will be ready. It replaces the future reminder that waits now, and no weekly reminder goes out until it is sent. It does not end the run: call it before the message, which confirms the date to a client who asked.',
    params: z
      .object({
        when: z
          .string()
          .describe('"YYYY-MM-DD" copied from the calendar, or "YYYY-MM-DD HH:MM" in the accountant\'s timezone only when the client named an hour. Not later than the collection due date.'),
        reason: z.string().describe('One short sentence in Hebrew: why at that time. Internal: the client never sees it; you see it in later runs.'),
      })
      .strict(),
  },
  {
    name: 'remove_future_reminder',
    description:
      'Remove the future reminder shown in the FUTURE REMINDER section, when it is no longer relevant: what it was for is settled, or the client no longer wants it. The weekly reminder applies again. To change its time, call create_future_reminder instead. It does not end the run.',
    params: z.object({ reason: z.string().describe('One short sentence in Hebrew: why it is no longer relevant.') }).strict(),
  },
  {
    name: 'stop_weekly_reminders',
    description:
      'Stop the weekly reminders while a question to the office is open (one asked in this run included) and it is the ONLY thing left in the collection: nothing waits for the client. They start again by themselves at your next run or when the question is closed, so call it again in a later run while this is still true. It does not end the run and does not touch a future reminder.',
    params: z.object({ reason: z.string().describe('One short sentence in Hebrew: what you are waiting for. The accountant sees it.') }).strict(),
  },
];

/**
 * The annual report agent's fixed list (openspec `annual-report-agent`, "Each
 * agent type has its own fixed planner tool list"): the shared tools — the same
 * definitions the capital declaration list sends — without the chat-stated
 * facts (`state_cost`, `state_vehicle`), and `record_answer` last. The type has
 * fixed weekly reminders (openspec `weekly-reminder`), so the messages, `wait`
 * and `ask_team` are its own definitions (ANSWER_ONLY_TOOLS) and the reminder
 * tools follow them. The same list in the same order on every request of the type.
 */
export const ANNUAL_REPORT_TOOLS: readonly DecisionTool[] = [
  ...TERMINAL_TOOLS.map((t) => ANSWER_ONLY_TOOLS[t.name] ?? t),
  ANSWER_ONLY_TOOLS.ask_team!,
  ...REMINDER_TOOLS,
  toolNamed('mark_collected'),
  toolNamed('tie_file'),
  toolNamed('set_required'),
  toolNamed('add_instance'),
  toolNamed('retire_document'),
  toolNamed('set_company'),
  DOCUMENT_FETCH_TOOL,
  RECORD_ANSWER_TOOL,
];

const INTAKE_TOOL_NAMES: ReadonlySet<string> = new Set(INTAKE_TOOLS.map((t) => t.name));

/**
 * Why a tool of the fixed list does not apply to this client now, or null
 * when it applies: `document_fetch` needs a website download offered to the
 * client; the checklist tools need the client's questionnaire.
 */
export function toolUnavailableReason(name: DecisionToolName, ctx: DecisionContext): string | null {
  if (name === 'document_fetch' && (ctx.documentFetch ?? []).length === 0) {
    return 'tool "document_fetch" does not apply now: no website download is offered to this client (the input has no WEBSITE DOWNLOADS section)';
  }
  if (INTAKE_TOOL_NAMES.has(name) && !ctx.intake) {
    return `tool "${name}" does not apply: the checklist tools need the client's questionnaire, and this client has none`;
  }
  return null;
}

/** A tool as sent to a provider: name, description, flat JSON-schema parameters. */
export interface DecisionToolJson {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

/** The JSON schema of one tool's parameters: sub-schemas inlined, `$schema` removed, no extra keys. */
export function toolParametersJsonSchema(tool: DecisionTool): Record<string, unknown> {
  const json = zodToJsonSchema(tool.params as never, { $refStrategy: 'none' }) as Record<string, unknown>;
  delete json.$schema;
  json.additionalProperties = false;
  return json;
}

const toolJsonSchemasOnce = new Map<readonly DecisionTool[], DecisionToolJson[]>();

/**
 * A fixed tool list (the capital declaration's by default) as sent to a
 * provider, built once per list: the same objects in the same order on every
 * request of the agent type.
 */
export function toolJsonSchemas(tools: readonly DecisionTool[] = DECISION_TOOLS): DecisionToolJson[] {
  let json = toolJsonSchemasOnce.get(tools);
  if (!json) {
    json = tools.map((t) => ({ name: t.name, description: t.description, parameters: toolParametersJsonSchema(t) }));
    toolJsonSchemasOnce.set(tools, json);
  }
  return json;
}

/** One call as a provider returns it: the tool name and its raw arguments. */
export interface ToolCall {
  name: string;
  args: unknown;
  /** The provider's call id, when it gives one. */
  id?: string;
  /** The model turn that made the call (1-based). */
  turn?: number;
}

/** A call whose arguments passed its tool's schema. */
export interface ParsedToolCall {
  name: DecisionToolName;
  args: Record<string, unknown>;
  id?: string;
  turn?: number;
  /** The call's position in its turn (0-based): the loop maps results back by it. */
  index?: number;
}

/** A call the `tool_calls` check refused: not an offered tool, or arguments that do not match the tool's schema. */
export interface ShapeFault {
  index: number;
  call: ToolCall;
  /** The tool's name when the tool exists (a step can be recorded under it); null for an unknown tool. */
  tool: DecisionToolName | null;
  reason: string;
}

/**
 * The `tool_calls` check of one turn, per call: every call names a tool of
 * the fixed list, the tool applies to this client now, and its arguments
 * match that tool's schema. Calls that pass are
 * returned parsed (with their turn position); the others as faults, each with
 * the reason the model is answered with.
 */
export function parseTurnCalls(
  calls: readonly ToolCall[],
  ctx: DecisionContext,
  /** The fixed list of the client's agent type (its collector profile); the capital declaration's by default. */
  tools: readonly DecisionTool[] = ctx.tools ?? DECISION_TOOLS,
): { accepted: ParsedToolCall[]; faults: ShapeFault[] } {
  const byName = new Map(tools.map((t) => [t.name as string, t]));
  const accepted: ParsedToolCall[] = [];
  const faults: ShapeFault[] = [];
  calls.forEach((call, index) => {
    const tool = byName.get(call.name);
    if (!tool) {
      const hint = call.name === 'conclude' ? ` — there is no conclude: the run ends on a terminal tool (${TERMINAL_TOOL_NAMES.join(', ')})` : '';
      faults.push({ index, call, tool: null, reason: `tool "${call.name}" is not offered in this request${hint} — the tools are: ${tools.map((t) => t.name).join(', ')}` });
      return;
    }
    const unavailable = toolUnavailableReason(tool.name, ctx);
    if (unavailable !== null) {
      faults.push({ index, call, tool: tool.name, reason: unavailable });
      return;
    }
    const result = tool.params.safeParse(call.args ?? {});
    if (!result.success) {
      const issue = result.error.issues[0];
      const where = issue && issue.path.length > 0 ? ` at ${issue.path.join('.')}` : '';
      faults.push({ index, call, tool: tool.name, reason: `tool "${call.name}"${where}: ${issue?.message ?? 'invalid arguments'}` });
      return;
    }
    accepted.push({ name: tool.name, args: result.data as Record<string, unknown>, index, ...(call.id !== undefined ? { id: call.id } : {}), ...(call.turn !== undefined ? { turn: call.turn } : {}) });
  });
  return { accepted, faults };
}

/**
 * The fixed safe order the calls of one turn execute in (openspec
 * `conversation-trace`): checklist changes, then ties and
 * collections, then the team question, then the reminder tools (a stop rests
 * on the question), then the fetch action, then the terminal call. Stable within a group.
 */
const EXECUTION_ORDER: Record<DecisionToolName, number> = {
  // The answer first: the resolutions of the same turn rest on it.
  record_answer: -1,
  set_required: 0,
  set_company: 1,
  add_instance: 2,
  retire_document: 3,
  state_cost: 4,
  state_vehicle: 5,
  tie_file: 7,
  mark_collected: 8,
  ask_team: 9,
  create_future_reminder: 10,
  remove_future_reminder: 10,
  stop_weekly_reminders: 10,
  document_fetch: 11,
  send_whatsapp_text: 12,
  send_whatsapp_template: 12,
  goal_complete: 12,
  client_declined: 12,
  wait: 12,
};

export function inExecutionOrder<T extends { name: DecisionToolName }>(calls: readonly T[]): T[] {
  return [...calls].sort((a, b) => EXECUTION_ORDER[a.name] - EXECUTION_ORDER[b.name]);
}

/** The checklist tools: judged and applied as units (a resolution with the instances added under it, an addition with its stated cost). */
const CHECKLIST_TOOLS: ReadonlySet<DecisionToolName> = new Set(['set_required', 'set_company', 'add_instance', 'retire_document', 'state_cost', 'state_vehicle']);

export function isChecklistTool(name: DecisionToolName): boolean {
  return CHECKLIST_TOOLS.has(name);
}

/**
 * The units of a turn's checklist calls, each judged on its own so that one
 * refused call never undoes its neighbours: a `set_required(required)` with
 * the `add_instance` calls anchored on its row (and their `state_cost` /
 * `state_vehicle` by instance name); the remaining `add_instance` calls per
 * anchor with their statements; every other checklist call alone. A duplicate
 * target in one turn is its own unit, refused by assembly. A statement that
 * names an instance no `add_instance` of the turn has is its own unit too, and
 * assembly refuses it by name.
 */
export function checklistUnits(calls: readonly ParsedToolCall[]): ParsedToolCall[][] {
  const used = new Set<ParsedToolCall>();
  const units: ParsedToolCall[][] = [];
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const statementsFor = (instanceNames: Set<string>) =>
    calls.filter((c) => !used.has(c) && (c.name === 'state_cost' || c.name === 'state_vehicle') && str(c.args.document_id).trim() === '' && instanceNames.has(str(c.args.instance_name).trim()));
  const seenResolved = new Set<string>();
  for (const call of calls) {
    if (used.has(call) || call.name !== 'set_required') continue;
    const id = str(call.args.document_id);
    used.add(call);
    if (seenResolved.has(id)) {
      units.push([call]); // the duplicate: assembly refuses it
      continue;
    }
    seenResolved.add(id);
    const unit = [call];
    if (call.args.resolution === 'required') {
      const own = calls.filter((c) => !used.has(c) && c.name === 'add_instance' && str(c.args.anchor_document_id) === id);
      own.forEach((c) => used.add(c));
      unit.push(...own);
      const statements = statementsFor(new Set(own.map((c) => str(c.args.name).trim())));
      statements.forEach((c) => used.add(c));
      unit.push(...statements);
    }
    units.push(unit);
  }
  const anchors = [...new Set(calls.filter((c) => !used.has(c) && c.name === 'add_instance').map((c) => str(c.args.anchor_document_id)))];
  for (const anchor of anchors) {
    const own = calls.filter((c) => !used.has(c) && c.name === 'add_instance' && str(c.args.anchor_document_id) === anchor);
    own.forEach((c) => used.add(c));
    const statements = statementsFor(new Set(own.map((c) => str(c.args.name).trim())));
    statements.forEach((c) => used.add(c));
    units.push([...own, ...statements]);
  }
  for (const call of calls) {
    if (used.has(call) || !CHECKLIST_TOOLS.has(call.name)) continue;
    used.add(call);
    units.push([call]);
  }
  return units;
}

type Evidence = { message_id: string; quote: string } | null;
const evidenceOf = (args: Record<string, unknown>): Evidence => {
  const id = String(args.evidence_message_id ?? '');
  const quote = String(args.evidence_quote ?? '');
  return id === '' && quote === '' ? null : { message_id: id, quote };
};
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

type RawInstance = NonNullable<NonNullable<DecisionResponse['added_instances']>[number]['instances']>[number];
const NO_COST = { amount: 0, currency: '', message_id: '', quote: '' };
const NO_VEHICLE = { manufacturer: '', model: '', production_year: 0, license_plate: '', purchase_cost: 0, currency: '', message_id: '', quote: '' };

/**
 * Turns the parsed calls of one unit (or of a whole turn's ties) into the raw
 * form `normalizeChanges` reads. Throws a plain Error for the within-unit
 * rules (a resolution twice for one row, a statement naming exactly one
 * target, an unknown instance name, more than one fetch call);
 * those surface as the unit's refusal.
 */
export function assembleCalls(calls: readonly ParsedToolCall[]): DecisionResponse {
  const of = (name: DecisionToolName) => calls.filter((c) => c.name === name).map((c) => c.args);

  const fetches = of('document_fetch');
  if (fetches.length > 1) throw new Error('document_fetch must be called at most once per turn');
  const fetch = fetches[0];

  const asks = of('ask_team');
  if (asks.length > 1) throw new Error('ask_team must be called at most once per run — one question per run');
  const ask = asks[0];

  // Instances: under a row this unit resolves `required` they are that resolution's instances;
  // otherwise one added_instances entry per anchor (the validator rejects two entries on one anchor).
  const resolved = of('set_required');
  const resolvedIds = new Set(resolved.map((r) => str(r.document_id)));
  const seenResolved = new Set<string>();
  for (const r of resolved) {
    const id = str(r.document_id);
    if (seenResolved.has(id)) throw new Error(`set_required was called twice for document ${id} in this turn — resolve each row once`);
    seenResolved.add(id);
  }
  const instanceCalls = of('add_instance');
  const instances = instanceCalls.map((a) => ({
    anchor: str(a.anchor_document_id),
    evidence: evidenceOf(a),
    provenByFileId: str(a.proven_by_file_id),
    instance: {
      name: str(a.name),
      description: str(a.description).trim() === '' ? null : str(a.description),
      already_provided: Boolean(a.already_provided),
      file_ids: strs(a.file_ids),
      paper_key: str(a.paper_key),
      stated_cost: { ...NO_COST },
      stated_vehicle: { ...NO_VEHICLE },
    } as RawInstance,
  }));

  // Stated costs: for an existing item, or for an instance added in this turn (by name).
  const statedCosts: DecisionResponse['stated_costs'] = [];
  for (const s of of('state_cost')) {
    const documentId = str(s.document_id).trim();
    const instanceName = str(s.instance_name).trim();
    if ((documentId === '') === (instanceName === '')) {
      throw new Error('state_cost names exactly one target: document_id for an existing item, or instance_name for an item added in this turn');
    }
    const amount = typeof s.amount === 'number' ? s.amount : Number(s.amount);
    const currency = str(s.currency);
    const evidence = evidenceOf(s) ?? { message_id: '', quote: '' };
    if (documentId !== '') {
      statedCosts.push({ document_id: documentId, amount, currency, evidence });
      continue;
    }
    const target = instances.find((i) => i.instance.name.trim() === instanceName);
    if (!target) {
      throw new Error(
        `state_cost names instance "${instanceName}" but no add_instance call of this turn has that name — use the exact name of the add_instance call of the same turn, or the document id an earlier turn's add_instance result returned`,
      );
    }
    target.instance.stated_cost = { amount, currency, message_id: evidence.message_id, quote: evidence.quote };
  }

  // Vehicle statements (openspec `vehicle-declaration`): for an existing item, or for an instance added in this turn (by name).
  const statedVehicles: DecisionResponse['stated_vehicles'] = [];
  for (const v of of('state_vehicle')) {
    const documentId = str(v.document_id).trim();
    const instanceName = str(v.instance_name).trim();
    if ((documentId === '') === (instanceName === '')) {
      throw new Error('state_vehicle names exactly one target: document_id for an existing item, or instance_name for an item added in this turn');
    }
    const num = (x: unknown): number => (typeof x === 'number' ? x : Number(x) || 0);
    const facts = {
      manufacturer: str(v.manufacturer),
      model: str(v.model),
      production_year: num(v.production_year),
      license_plate: str(v.license_plate),
      purchase_cost: num(v.purchase_cost),
      currency: str(v.currency),
    };
    const evidence = evidenceOf(v) ?? { message_id: '', quote: '' };
    if (documentId !== '') {
      statedVehicles.push({ document_id: documentId, ...facts, evidence });
      continue;
    }
    const target = instances.find((i) => i.instance.name.trim() === instanceName);
    if (!target) {
      throw new Error(
        `state_vehicle names instance "${instanceName}" but no add_instance call of this turn has that name — use the exact name of the add_instance call of the same turn, or the document id an earlier turn's add_instance result returned`,
      );
    }
    target.instance.stated_vehicle = { ...facts, message_id: evidence.message_id, quote: evidence.quote };
  }

  const resolvedDocuments: NonNullable<DecisionResponse['resolved_documents']> = resolved.map((r) => {
    const id = str(r.document_id);
    const resolution = r.resolution === 'required' ? ('required' as const) : ('not_required' as const);
    const own = instances.filter((i) => i.anchor === id);
    return {
      document_id: id,
      resolution,
      instances: resolution === 'required' ? own.map((i) => i.instance) : null,
      evidence: evidenceOf(r),
      // The self-evident file may be cited on the set_required call or on its one add_instance.
      proven_by_file_id: str(r.proven_by_file_id) || own.find((i) => i.provenByFileId !== '')?.provenByFileId || '',
    };
  });

  const additions = new Map<string, NonNullable<DecisionResponse['added_instances']>[number]>();
  for (const i of instances) {
    if (resolvedIds.has(i.anchor)) continue;
    const group = additions.get(i.anchor) ?? { anchor_document_id: i.anchor, instances: [], evidence: null, proven_by_file_id: '' };
    group.instances.push(i.instance);
    if (group.evidence === null && i.evidence) group.evidence = i.evidence;
    if (group.proven_by_file_id === '' && i.provenByFileId !== '') group.proven_by_file_id = i.provenByFileId;
    additions.set(i.anchor, group);
  }

  const retired: NonNullable<DecisionResponse['retired_documents']> = of('retire_document').map((r) => ({
    document_id: str(r.document_id),
    evidence: evidenceOf(r),
    proven_by_file_id: str(r.proven_by_file_id),
  }));

  // Company clarifications (openspec `item-company-clarification`): one row per call; the gate checks the rest.
  const setCompanies: NonNullable<DecisionResponse['set_companies']> = of('set_company').map((c) => ({
    document_id: str(c.document_id),
    company: str(c.company),
    evidence: evidenceOf(c),
  }));

  const fetchKeys = fetch ? strs(fetch.document_keys) : null;
  return {
    collected_document_ids: [...new Set(of('mark_collected').map((m) => str(m.document_id)))],
    matched_files: of('tie_file').map((t) => ({ file_id: str(t.file_id), document_id: str(t.document_id), evidence: evidenceOf(t) })),
    document_fetch_action: fetch ? (str(fetch.action) as DecisionResponse['document_fetch_action']) : null,
    document_fetch_provider: fetch ? str(fetch.provider) : null,
    document_fetch_document_keys: fetchKeys && fetchKeys.length > 0 ? fetchKeys : null,
    resolved_documents: resolvedDocuments.length > 0 ? resolvedDocuments : null,
    added_instances: additions.size > 0 ? [...additions.values()] : null,
    retired_documents: retired.length > 0 ? retired : null,
    ...(setCompanies.length > 0 ? { set_companies: setCompanies } : {}),
    stated_costs: statedCosts,
    stated_vehicles: statedVehicles,
    team_question: ask ? { question: str(ask.question), why: str(ask.why), evidence_message_id: str(ask.evidence_message_id) } : null,
  };
}

/** `observed` of the tool_calls check: the number of calls and their tool names. */
export function describeCalls(calls: readonly ToolCall[]): string {
  return calls.length === 0 ? '0 calls' : `${calls.length} call${calls.length === 1 ? '' : 's'}: ${calls.map((c) => c.name).join(', ')}`;
}

/** The key parameters of a call as the gate row's `observed` shows them: ids with the names the caller resolves, capped. */
export function describeCall(call: ParsedToolCall, nameOf: (id: string) => string | undefined): string {
  const parts: string[] = [];
  for (const key of ['document_id', 'anchor_document_id', 'file_id', 'instance_name', 'resolution', 'action', 'provider', 'send_at', 'template_id', 'company', 'question_key', 'when'] as const) {
    const v = call.args[key];
    if (typeof v !== 'string' || v === '') continue;
    const name = key.endsWith('_id') ? nameOf(v) : undefined;
    parts.push(`${key}: ${v}${name ? ` (${name})` : ''}`);
  }
  if (typeof call.args.text === 'string') parts.push(`text: ${call.args.text.length} chars`);
  return `${call.name}${parts.length > 0 ? ` — ${parts.join(', ')}` : ''}`.slice(0, 500);
}

/**
 * The one corrective user turn of a run (openspec `planner-answer-tools`, "A
 * run ends with exactly one ending"): sent after a turn without calls while no
 * terminal call was accepted. It states the ending rule and nothing else.
 */
export function endingCorrectionNote(tools: readonly DecisionTool[] = DECISION_TOOLS): string {
  if (!tools.some((t) => 'send_at' in t.params.shape)) {
    // A type with fixed reminders (openspec `weekly-reminder`): its planner only answers and picks no send time.
    return [
      'SYSTEM NOTE: your last turn made no tool call, and this run has no ending yet. Your text is NOT sent to the client — only a tool call acts.',
      'End the run with exactly one terminal tool: send_whatsapp_text (inside the 24h window) or send_whatsapp_template, with the full message; goal_complete only when every document is settled; client_declined only when the client refused the WhatsApp collection in words; wait (with its reason) when what the client wrote needs no answer.',
      'Make the calls now.',
    ].join('\n');
  }
  return [
    'SYSTEM NOTE: your last turn made no tool call, and this run has no ending yet. Your text is NOT sent to the client — only a tool call acts.',
    `End the run with exactly one terminal tool: send_whatsapp_text (inside the 24h window) or send_whatsapp_template, with the full message and its send_at (a future "YYYY-MM-DD HH:MM", or "asap" for a client who is waiting right now); goal_complete only when every document is settled; client_declined only when the client refused the WhatsApp collection in words; wait (with its reason) when you decide to write nothing now.`,
    'A run without a message is valid only as wait with its reason. When a message can still move the collection forward, schedule it instead. Make the calls now.',
  ].join('\n');
}
