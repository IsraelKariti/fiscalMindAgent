import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { CAPITAL_DOCUMENT_PAPER_VALUES } from './catalog.js';
import { checklistToolsNeedQuestionnaire } from './checks/planner/checklistToolsNeedQuestionnaire.js';
import { fetchToolNeedsOfferedDownload } from './checks/planner/fetchToolNeedsOfferedDownload.js';
import { toolArgumentsFitSchema } from './checks/planner/toolArgumentsFitSchema.js';
import { setRequiredOncePerRow } from './checks/planner/setRequiredOncePerRow.js';
import { statementInstanceAddedInTurn } from './checks/planner/statementInstanceAddedInTurn.js';
import { statementNamesOneTarget } from './checks/planner/statementNamesOneTarget.js';
import { toolIsOffered } from './checks/planner/toolIsOffered.js';
import type { DecisionContext, DecisionResponse } from './decisionSchema.js';
import type { AnnualReportToolName } from '../annualReport/tools/names.js';
import type { CapitalToolName } from './toolNames.js';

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
 * together) into the raw `DecisionResponse` that `normalizeChanges` reads. A
 * call that needs only its own parameters (`set_company`, `ask_team`,
 * `document_fetch`, the reminder tools, `record_answer`) is judged directly.
 *
 * "None" is the empty value of the parameter's type: '' for text, [] for a
 * list, 0 for a number. The shape test (tests/decisionTools.test.ts) fails
 * when a tool breaks these rules.
 */

/** The closed paper list an instance may name, plus '' for a type without papers (openspec `document-papers`). */
const PAPER_KEY_VALUES = ['', ...CAPITAL_DOCUMENT_PAPER_VALUES] as [string, ...string[]];

export const EVIDENCE_PARAMS = {
  evidence_message_id: z.string().describe("Id of the client's inbound message this rests on; '' when none."),
  evidence_quote: z.string().describe("Verbatim quote from that message; '' when none."),
};

export const DOCUMENT_FETCH_ACTIONS = ['client_agreed', 'start_login', 'cancel'] as const;

/** One planner tool: its name, the one-line description the model reads, and its flat parameter schema. */
export interface DecisionTool {
  name: PlannerToolName;
  /**
   * The shared tool this one stands for, when the type gives it a name of its
   * own (openspec `annual-report-planner-tools`, and capitalTools.ts for the
   * declaration of capital): the engine decides what to run by the shared
   * name, and answers the model and names the step with `name`. Absent = the
   * tool carries its shared name.
   */
  sharedName?: DecisionToolName;
  /**
   * One Hebrew line on what the tool does, for the tools tab of the admin's
   * agent type screen (openspec `admin-agent-type-page`, "A tool card shows
   * what the tool is"). Never sent to a model: `toolJsonSchemas` does not read it.
   */
  doesHe: string;
  description: string;
  params: z.ZodObject<z.ZodRawShape>;
}

const REASONING_PARAM = { reasoning: z.string().describe('Short reasoning for how this run ends, in Hebrew.') };

/** The five tools whose accepted call ends the run. */
export const TERMINAL_TOOL_NAMES = ['send_whatsapp_text', 'send_whatsapp_template', 'goal_complete', 'client_declined', 'wait'] as const;
/** The sixth ending, of a type with a fixed questionnaire (openspec `questionnaire-conversation`): never offered to the capital declaration. */
export const QUESTION_TOOL_NAME = 'ask_next_questionnaire_question';
export type TerminalToolName = (typeof TERMINAL_TOOL_NAMES)[number] | typeof QUESTION_TOOL_NAME;

const TERMINAL_TOOLS: DecisionTool[] = [
  {
    name: 'send_whatsapp_text',
    doesHe: 'מתזמן הודעת וואטסאפ אחת בטקסט חופשי ללקוח, ומסיים את הריצה. אפשרי רק כשחלון 24 השעות פתוח.',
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
    doesHe: 'מתזמן הודעת תבנית מאושרת אחת ללקוח, ומסיים את הריצה. זו הדרך היחידה לכתוב ללקוח מחוץ לחלון 24 השעות.',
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
    doesHe: 'מסיים את הריצה כשכל המסמכים ברשימה סגורים. המערכת שולחת ללקוח את הודעת הסיום הקבועה.',
    description:
      'END the run with the goal complete: every checklist row is approved / stated / not_required. No confirmation from the client is needed and none is asked for. The system sends the fixed closing message; no send_* call.',
    params: z.object({ ...REASONING_PARAM }).strict(),
  },
  {
    name: 'client_declined',
    doesHe: 'מסיים את הריצה כשהלקוח סירב במילים לאיסוף בוואטסאפ. המערכת שולחת ללקוח הודעת אישור קבועה.',
    description:
      'END the run: the client refused the WhatsApp collection in words. Call it alone — no message, no tie, no checklist change; the system sends the fixed acknowledgement.',
    params: z.object({ ...REASONING_PARAM }).strict(),
  },
  {
    name: 'wait',
    doesHe: 'מסיים את הריצה בלי לשלוח הודעה ובלי לתזמן דבר, עד שהלקוח כותב או שהמשרד פועל.',
    description:
      "END the run with NO message and nothing scheduled: you write nothing to the client until the client writes or the office acts. Your own decision, for when a message now would tell the client nothing new and ask for nothing useful because the next step is in someone else's hands (for example: everything left depends on an open question to the team; the client asked for no reminders and will write). Not in a run that asked the team, tied a file or changed the checklist: the client hears that first. Never instead of a message that can still move the collection forward.",
    params: z.object({ reason: z.string().describe('One short sentence in Hebrew: what you are waiting for. The accountant sees it.') }).strict(),
  },
];

const ALWAYS_TOOLS: DecisionTool[] = [
  ...TERMINAL_TOOLS,
  {
    name: 'ask_team',
    doesHe: 'שואל את איש הצוות של הלקוח במשרד שאלה אחת שהסוכן לא יכול להכריע בה בעצמו.',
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
    doesHe: 'מסמן מסמך נדרש שהלקוח מסר למשרד בדרך אחרת, בלי קובץ בשיחה. המסמך ממתין לאישור של רואה החשבון.',
    description: 'A required document the client provided without a file in this thread (handed to the office another way); it waits for the accountant as "claimed".',
    params: z.object({ document_id: z.string() }).strict(),
  },
  {
    name: 'tie_file',
    doesHe: 'קושר קובץ שהתקבל למסמך נדרש ברשימה. המערכת בודקת את הקובץ מיד ומחזירה את התוצאה.',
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
    doesHe: 'קובע לפי דברי הלקוח אם סוג מסמך שעוד לא הוכרע נדרש או לא נדרש.',
    description:
      "Settle an unresolved catalog row on the client's explicit words: required or not_required. A required decision is sent in the same turn as one add_instance call for each concrete item of the row: sent alone, with no add_instance call in its turn, it is refused. For required only, a self-evident file (its content analysis says so) may stand instead of the quote: then exactly one of the evidence pair or proven_by_file_id is non-empty.",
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
    doesHe: 'מוסיף לרשימה מסמך מסוים אחד תחת סוג מסמך, למשל חשבון בבנק מסוים.',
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
    doesHe: 'רושם עלות רכישה של נכס שהלקוח כתב בשיחה, במקום מסמך.',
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
    doesHe: 'רושם פרטי רכב שהלקוח כתב בשיחה: יצרן, דגם, שנת ייצור, מספר רישוי ועלות רכישה.',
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
    doesHe: 'מסיר מהרשימה מסמך שמסמך אחר בא במקומו.',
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
    doesHe: 'רושם את החברה שמנהלת קופה, חשבון או פוליסה, כשהחברה לא הייתה ידועה.',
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
  doesHe: 'מבצע צעד אחד בהורדת מסמכים מאתר של גוף אחד: הלקוח הסכים, התחלת כניסה, או ביטול.',
  description: 'A document-fetch step for one provider (see the WEBSITE DOWNLOADS sections for the actions allowed now). Applied together with this run\'s message.',
  params: z
    .object({
      action: z.enum(DOCUMENT_FETCH_ACTIONS),
      provider: z.string().describe('The provider id of a WEBSITE DOWNLOADS section.'),
      document_keys: z.array(z.string()).describe("The provider's document-type keys the client agreed to; [] = all pending."),
    })
    .strict(),
};

/** The shared names of the capital declaration list (DECISION_TOOLS); the names it is offered under are toolNames.ts `CAPITAL_TOOL_NAMES`. */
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
export const ALL_TOOL_NAMES = [...DECISION_TOOL_NAMES, 'record_answer', ...REMINDER_TOOL_NAMES, QUESTION_TOOL_NAME] as const;
export type DecisionToolName = (typeof ALL_TOOL_NAMES)[number];
/** Every name a planner of any agent type is offered a tool under: the shared names, the annual report's own (openspec `annual-report-planner-tools`) and the declaration of capital's own (toolNames.ts). */
export type PlannerToolName = DecisionToolName | AnnualReportToolName | CapitalToolName;

export function isTerminalTool(name: string): name is TerminalToolName {
  return name === QUESTION_TOOL_NAME || (TERMINAL_TOOL_NAMES as readonly string[]).includes(name);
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

const INTAKE_TOOL_NAMES: ReadonlySet<string> = new Set(INTAKE_TOOLS.map((t) => t.name));

/**
 * Why a tool of the fixed list does not apply to this client now, or null
 * when it applies: `document_fetch` needs a website download offered to the
 * client; the checklist tools need the client's questionnaire.
 */
export function toolUnavailableReason(name: DecisionToolName, ctx: DecisionContext, called: string = name): string | null {
  if (name === 'document_fetch') return fetchToolNeedsOfferedDownload(called, (ctx.documentFetch ?? []).length);
  if (INTAKE_TOOL_NAMES.has(name)) return checklistToolsNeedQuestionnaire(called, Boolean(ctx.intake));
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
  /** The shared name: what the engine runs by. */
  name: DecisionToolName;
  /** The name the model called, when the type gives the tool a name of its own; read it with `calledName`. */
  calledAs?: PlannerToolName;
  /** The parameters as the engine reads them: read through the schema of the tool. */
  args: Record<string, unknown>;
  /** The parameters exactly as the model sent them: what the step of the call records (openspec `conversation-trace`). Absent on a call that code built. */
  sent?: Record<string, unknown>;
  id?: string;
  turn?: number;
  /** The call's position in its turn (0-based): the loop maps results back by it. */
  index?: number;
}

/** The name the model called the tool by: what its step and its result are named after. */
export const calledName = (call: Pick<ParsedToolCall, 'name' | 'calledAs'>): PlannerToolName => call.calledAs ?? call.name;

/** The shared name of an offered tool: the engine's switches read it. */
export const sharedNameOf = (tool: Pick<DecisionTool, 'name' | 'sharedName'>): DecisionToolName => tool.sharedName ?? (tool.name as DecisionToolName);

/** The name a type offers a shared tool under; the shared name itself when its list renames nothing or lacks the tool. */
export function offeredName(shared: DecisionToolName, tools: readonly DecisionTool[] = DECISION_TOOLS): string {
  return tools.find((t) => sharedNameOf(t) === shared)?.name ?? shared;
}

/** The offered tools whose accepted call ends the run, by the names the type offers them under. */
export function terminalToolNames(tools: readonly DecisionTool[] = DECISION_TOOLS): string[] {
  return tools.filter((t) => isTerminalTool(sharedNameOf(t))).map((t) => t.name);
}

/** A call the `tool_calls` check refused: not an offered tool, or arguments that do not match the tool's schema. */
export interface ShapeFault {
  index: number;
  call: ToolCall;
  /** The tool's shared name when the tool exists (a step can be recorded for it); null for an unknown tool. */
  tool: DecisionToolName | null;
  /** The name the model called, when the type gives the tool a name of its own. */
  calledAs?: PlannerToolName;
  reason: string;
}

/** The parameters of a call as the model sent them; a call with no parameter object has none. */
const sentArgs = (args: unknown): Record<string, unknown> => (typeof args === 'object' && args !== null && !Array.isArray(args) ? (args as Record<string, unknown>) : {});

/** The parameters the step of a call records: as the model sent them. */
export const sentParameters = (call: Pick<ParsedToolCall, 'args' | 'sent'>): Record<string, unknown> => call.sent ?? call.args;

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
    const notOffered = toolIsOffered(call, tools, terminalToolNames(tools));
    if (!tool || notOffered !== null) {
      faults.push({ index, call, tool: null, reason: notOffered ?? '' });
      return;
    }
    const shared = sharedNameOf(tool);
    const own = tool.sharedName !== undefined ? { calledAs: tool.name } : {};
    const unavailable = toolUnavailableReason(shared, ctx, tool.name);
    if (unavailable !== null) {
      faults.push({ index, call, tool: shared, ...own, reason: unavailable });
      return;
    }
    const result = tool.params.safeParse(call.args ?? {});
    const badArguments = toolArgumentsFitSchema(call, result.success, result.success ? undefined : result.error.issues[0]);
    if (!result.success || badArguments !== null) {
      faults.push({ index, call, tool: shared, ...own, reason: badArguments ?? '' });
      return;
    }
    accepted.push({ name: shared, ...own, args: result.data as Record<string, unknown>, sent: sentArgs(call.args), index, ...(call.id !== undefined ? { id: call.id } : {}), ...(call.turn !== undefined ? { turn: call.turn } : {}) });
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
  ask_next_questionnaire_question: 12,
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
/** The client quote of a call; '' / '' reads as none given. */
export const evidenceOf = (args: Record<string, unknown>): Evidence => {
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
 * target, an unknown instance name); those surface as the unit's refusal.
 * `set_company`, `ask_team` and `document_fetch` never come here: each is
 * judged from its own parameters (decisionJudge.ts).
 */
export function assembleCalls(
  calls: readonly ParsedToolCall[],
  /** The fixed list of the client's agent type: a refusal names another tool as the type offers it. */
  tools: readonly DecisionTool[] = DECISION_TOOLS,
): DecisionResponse {
  const callsOf = (name: DecisionToolName) => calls.filter((c) => c.name === name);
  const of = (name: DecisionToolName) => callsOf(name).map((c) => c.args);
  const addTool = offeredName('add_instance', tools);

  // Instances: under a row this unit resolves `required` they are that resolution's instances;
  // otherwise one added_instances entry per anchor (the validator rejects two entries on one anchor).
  const resolved = of('set_required');
  const resolvedIds = new Set(resolved.map((r) => str(r.document_id)));
  const seenResolved = new Set<string>();
  for (const call of callsOf('set_required')) {
    const id = str(call.args.document_id);
    const twice = setRequiredOncePerRow(calledName(call), id, seenResolved.has(id));
    if (twice) throw new Error(twice);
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
  for (const call of callsOf('state_cost')) {
    const s = call.args;
    const documentId = str(s.document_id).trim();
    const instanceName = str(s.instance_name).trim();
    const targetCostFault = statementNamesOneTarget(calledName(call), documentId, instanceName);
    if (targetCostFault) throw new Error(targetCostFault);
    const amount = typeof s.amount === 'number' ? s.amount : Number(s.amount);
    const currency = str(s.currency);
    const evidence = evidenceOf(s) ?? { message_id: '', quote: '' };
    if (documentId !== '') {
      statedCosts.push({ document_id: documentId, amount, currency, evidence });
      continue;
    }
    const target = instances.find((i) => i.instance.name.trim() === instanceName);
    const unknownInstance = statementInstanceAddedInTurn(calledName(call), instanceName, target !== undefined, addTool);
    if (!target || unknownInstance) throw new Error(unknownInstance ?? '');
    target.instance.stated_cost = { amount, currency, message_id: evidence.message_id, quote: evidence.quote };
  }

  // Vehicle statements (openspec `vehicle-declaration`): for an existing item, or for an instance added in this turn (by name).
  const statedVehicles: DecisionResponse['stated_vehicles'] = [];
  for (const call of callsOf('state_vehicle')) {
    const v = call.args;
    const documentId = str(v.document_id).trim();
    const instanceName = str(v.instance_name).trim();
    const targetVehicleFault = statementNamesOneTarget(calledName(call), documentId, instanceName);
    if (targetVehicleFault) throw new Error(targetVehicleFault);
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
    const unknownInstance = statementInstanceAddedInTurn(calledName(call), instanceName, target !== undefined, addTool);
    if (!target || unknownInstance) throw new Error(unknownInstance ?? '');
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

  return {
    collected_document_ids: [...new Set(of('mark_collected').map((m) => str(m.document_id)))],
    matched_files: of('tie_file').map((t) => ({ file_id: str(t.file_id), document_id: str(t.document_id), evidence: evidenceOf(t) })),
    resolved_documents: resolvedDocuments.length > 0 ? resolvedDocuments : null,
    added_instances: additions.size > 0 ? [...additions.values()] : null,
    retired_documents: retired.length > 0 ? retired : null,
    stated_costs: statedCosts,
    stated_vehicles: statedVehicles,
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
  return `${calledName(call)}${parts.length > 0 ? ` — ${parts.join(', ')}` : ''}`.slice(0, 500);
}

/**
 * The one corrective user turn of a run (openspec `planner-answer-tools`, "A
 * run ends with exactly one ending"): sent after a turn without calls while no
 * terminal call was accepted. It states the ending rule and nothing else.
 */
export function endingCorrectionNote(tools: readonly DecisionTool[] = DECISION_TOOLS): string {
  const name = (shared: DecisionToolName) => offeredName(shared, tools);
  if (!tools.some((t) => 'send_at' in t.params.shape)) {
    // A type with fixed reminders (openspec `weekly-reminder`): its planner only answers, picks no send time, and ends the run in a step of its own (openspec `annual-report-planner-tools`).
    return [
      'SYSTEM NOTE: your last turn made no tool call, and this run has no ending yet. Your text is NOT sent to the client — only a tool call acts.',
      `End the run with exactly one ending tool, as the only call of its step: ${name('send_whatsapp_text')} (inside the 24h window) or ${name('send_whatsapp_template')}, with the full message; ${name('goal_complete')} only when every document is settled; ${name('client_declined')} only when the client refused the WhatsApp collection in words; ${name('wait')} (with its reason) when what the client wrote needs no answer.`,
      'If something else is still to be done, make those calls first and end the run in a later step. Make the calls now.',
    ].join('\n');
  }
  return [
    'SYSTEM NOTE: your last turn made no tool call, and this run has no ending yet. Your text is NOT sent to the client — only a tool call acts.',
    `End the run with exactly one terminal tool: ${name('send_whatsapp_text')} (inside the 24h window) or ${name('send_whatsapp_template')}, with the full message and its send_at (a future "YYYY-MM-DD HH:MM", or "asap" for a client who is waiting right now); ${name('goal_complete')} only when every document is settled; ${name('client_declined')} only when the client refused the WhatsApp collection in words; ${name('wait')} (with its reason) when you decide to write nothing now.`,
    `A run without a message is valid only as ${name('wait')} with its reason. When a message can still move the collection forward, schedule it instead. Make the calls now.`,
  ].join('\n');
}
