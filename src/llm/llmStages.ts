import { zodToJsonSchema } from 'zod-to-json-schema';
import { LLM_CALL_PURPOSES, providerForModel, type LlmCallPurpose } from './modelCatalog.js';
import { getGeminiModel, resolveBackupModel } from './modelSettings.js';
import { FORM_INTAKE_PROMPT } from '../agents/declarationOfCapital/formIntakeCall.js';
import { buildFormIntakeSchema } from '../agents/declarationOfCapital/formIntakeRules.js';
import { CAPITAL_DOCUMENT_CATALOG } from '../agents/declarationOfCapital/catalog.js';
import { DOCUMENT_TYPES, GENERIC_DOCUMENT_TYPE } from '../agents/declarationOfCapital/documentTypes/index.js';
import { PLANNER_INPUT_LAYOUT, PLATFORM_SECTIONS, PROMPT_TEMPLATE, platformSectionNames } from '../agents/declarationOfCapital/prompt.js';
import { ANNUAL_REPORT_PROFILE } from '../agents/annualReport/profile.js';
import { FORMLESS_PROFILE } from '../agents/capitalDeclarationFormless/profile.js';
import { CAPITAL_PROFILE } from '../agents/declarationOfCapital/profile.js';
import { FILE_SCREEN_PROMPT, InjectionScreenSchema, SCREEN_PROMPT } from '../agents/shared/injectionScreen.js';
import { ANALYSIS_PROMPT, YEAR_CONTEXT } from '../agents/declarationOfCapital/analyzeFile.js';
import { CapitalFileAnalysisSchema } from '../agents/declarationOfCapital/analyzeFileRules.js';
import { PAGE_ORIENTATION_PROMPT, PAGE_ORIENTATION_TEMPERATURE } from '../agents/declarationOfCapital/pageOrientation.js';
import { PageOrientationSchema } from '../agents/declarationOfCapital/pageOrientationRules.js';
import { FILE_SPLIT_PROMPT, FILE_SPLIT_TEMPERATURE } from '../agents/declarationOfCapital/splitFile.js';
import { FileSplitSchema } from '../agents/declarationOfCapital/splitFileRules.js';
import { terminalToolNames, toolJsonSchemas, type DecisionToolJson } from '../agents/declarationOfCapital/decisionTools.js';
import { buildUntrustedDataDoctrine } from '../agents/shared/promptSafety.js';
import { JUDGE_SECTIONS, MESSAGE_JUDGE_JSON_SCHEMA, MESSAGE_JUDGE_PROMPT } from '../agents/shared/messageJudge.js';
import { MAX_TOOL_TURNS } from './toolLoop.js';
import type { ToolContinuation } from './requestLog.js';

/**
 * The pipeline's LLM stages, described from the SAME constants the call sites
 * use (prompt templates, schemas, temperatures) so the admin's stage page can
 * never drift from the code. Served by GET /api/admin/llm-stages; the
 * llmStages unit test fails when a purpose in LLM_CALL_PURPOSES is missing
 * here. Placeholders stay as `{{name}}` — they are filled per call.
 */

export interface LlmStagePrompt {
  variant: string;
  /** A stable key of this text among the texts of its stage (`text`, `file`); absent = the stage's one text (`default`). The query variant with the same id is its user message. */
  id?: string;
  /** A Hebrew title that says which input this text is for; set when the stage has more than one text. */
  titleHe?: string;
  systemPrompt: string;
  /** The answer schema of this variant, when it has one of its own (the extraction stage: one per document type). */
  schema?: Record<string, unknown>;
  /** The tools and the loop rule of this variant, when they are not those of the stage (the planner: the annual report agent has its own names and step limit). */
  tools?: DecisionToolJson[];
  continuation?: ToolContinuation;
}

export interface LlmStageQueryPart {
  kind: 'text' | 'binary';
  body: string;
}

export interface LlmStageModels {
  agentType: string;
  model: string;
  provider: string;
  backupModel: string | null;
  backupProvider: string | null;
}

/** One agent type as the stages page needs it: its id and the stages it runs. */
export interface StageAgentType {
  id: string;
  stages: readonly LlmCallPurpose[];
}

export interface LlmStageDescription {
  purpose: LlmCallPurpose;
  title: string;
  /**
   * The Hebrew of the stage, as the stages tab of the agent type screen shows
   * it (openspec `admin-agent-type-page`, "The screen has a stages tab"): its
   * name, one line on what it does, and when it runs.
   */
  nameHe: string;
  noteHe: string;
  runsWhenHe: string;
  /** The tab of the agent type screen that already shows the instructions of this stage whole (the planner: the prompt tab); the stages tab links there and shows no copy. */
  shownOn?: 'prompt';
  /** Where the call site lives. */
  file: string;
  /** The code gate that checks this stage's answer before anything uses it. */
  gate: string;
  /**
   * The models of this stage, once per agent type that runs it (openspec
   * `agent-type-model-settings`): the model the admin setting currently
   * resolves to and its provider, and the backup model on another provider
   * (openspec `llm-model-settings`) or null when the stage has none.
   */
  models: LlmStageModels[];
  temperature: number;
  placeholders: string[];
  prompts: LlmStagePrompt[];
  /** The layout of the user turn(s); `id` pairs a layout with the prompt variant of the same id. */
  query: { variant: string; id?: string; parts: LlmStageQueryPart[] }[];
  /** Response JSON schema (the first/most complete variant) — for a stage that answers with one JSON object. */
  schema?: Record<string, unknown>;
  /** The tools the model answers with (openspec `planner-answer-tools`) — for a stage that answers with tool calls. */
  tools?: DecisionToolJson[];
  /** The continuation rule of a tool-call stage: the call that closes the answer and the turn cap (OpenAI's reasoning models make one call per turn). */
  continuation?: ToolContinuation;
}

const TEMPERATURES: Record<LlmCallPurpose, number> = {
  planner: 0.3,
  message_judge: 0,
  questionnaire_schema_mapping: 0,
  injection_detection_llm: 0,
  page_orientation: PAGE_ORIENTATION_TEMPERATURE,
  file_splitting: FILE_SPLIT_TEMPERATURE,
  file_classification: 0.1,
  file_content_extraction: 0,
};

function jsonSchema(zod: unknown): Record<string, unknown> {
  const json = zodToJsonSchema(zod as never, { $refStrategy: 'none' }) as Record<string, unknown>;
  delete json.$schema;
  return json;
}

function placeholdersOf(texts: string[]): string[] {
  const found = new Set<string>();
  for (const text of texts) for (const m of text.matchAll(/\{\{([a-z_]+)\}\}/g)) found.add(m[1] ?? '');
  return [...found].filter(Boolean).sort();
}

/**
 * The planner's input as the stages page shows it: every section of
 * PLANNER_INPUT_LAYOUT in order, with what it holds and when it is present.
 * Built from the list buildPrompt reads, so it cannot drift from the request
 * (openspec `admin-agent-type-page`).
 */
const PLANNER_INPUT_BODY = `${PLANNER_INPUT_LAYOUT.map((s) => `--- ${s.name} [{{token}}] --- (${s.holds} ${s.presentWhen}) …`).join(' ')}\n\nDecide the next action now.`;

type StageStatic = Omit<LlmStageDescription, 'models' | 'temperature' | 'placeholders'>;

const STAGES: StageStatic[] = [
  {
    purpose: 'injection_detection_llm',
    title: 'Injection screen',
    nameHe: 'בדיקת אבטחה לטקסט ולקבצים',
    noteHe: 'בודק אם טקסט או קובץ שהגיע מהלקוח מנסה לתת הוראות למערכת.',
    runsWhenHe:
      'על כל הודעה של לקוח שנבדקת, על תשובות השאלון ועל כל קובץ שהתקבל, לפני שמודל אחר קורא אותם. לפניו רצה בדיקת קוד (injection_detection_regex), ואחריו הקוד בודק את התשובה.',
    file: 'src/agents/shared/injectionScreen.ts · screenForInjection / screenFileForInjection',
    gate: 'validate_injection_scan',
    prompts: [
      { variant: 'text — form answers, inbound message', id: 'text', titleHe: 'לטקסט שהלקוח הקליד', systemPrompt: SCREEN_PROMPT },
      { variant: 'file — PDF or image bytes', id: 'file', titleHe: 'לקובץ: PDF או תמונה', systemPrompt: FILE_SCREEN_PROMPT },
    ],
    query: [
      { variant: 'text', id: 'text', parts: [{ kind: 'text', body: '--- TEXT UNDER REVIEW [{{token}}] ---\n<the sanitized text>\n--- END TEXT UNDER REVIEW [{{token}}] ---' }] },
      { variant: 'file', id: 'file', parts: [{ kind: 'binary', body: 'the file bytes (PDF / image)' }, { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' }] },
    ],
    schema: jsonSchema(InjectionScreenSchema),
  },
  {
    purpose: 'questionnaire_schema_mapping',
    title: 'Questionnaire → checklist mapping',
    nameHe: 'מיפוי השאלון לרשימת המסמכים',
    noteHe: 'קורא את תשובות הלקוח בשאלון וקובע לכל סוג מסמך אם הוא נדרש ואילו פריטים יש בו.',
    runsWhenHe: 'פעם אחת, כשהשאלון שהלקוח מילא מתקבל, אחרי בדיקת האבטחה של התשובות.',
    file: 'src/agents/declarationOfCapital/formIntake.ts · applyFormIntake',
    gate: 'validate_form_resolutions',
    prompts: [{ variant: 'default', systemPrompt: FORM_INTAKE_PROMPT }],
    query: [
      {
        variant: 'default',
        parts: [
          {
            kind: 'text',
            body: '--- SUBMITTED ANSWERS [{{token}}] ---\nשאלה: …\nתשובה: …\n--- END SUBMITTED ANSWERS [{{token}}] ---\n\n--- EMPTY QUESTIONS [{{token}}] ---\n- …\n--- END EMPTY QUESTIONS [{{token}}] ---',
          },
        ],
      },
    ],
    // Documented with the whole catalog; per call the schema carries only the client's open rows.
    schema: jsonSchema(buildFormIntakeSchema(CAPITAL_DOCUMENT_CATALOG.map((t) => t.key) as [string, ...string[]])),
  },
  {
    purpose: 'planner',
    title: 'Conversation planner',
    nameHe: 'מתכנן השיחה',
    noteHe: 'מחליט מה הצעד הבא מול הלקוח, מעדכן את רשימת המסמכים וכותב את ההודעה.',
    runsWhenHe: 'בכל פעם שצריך להחליט על הצעד הבא מול הלקוח, למשל אחרי הודעה או קובץ מהלקוח ואחרי שהצוות ענה על שאלה.',
    shownOn: 'prompt',
    file: 'src/agents/declarationOfCapital/decide.ts · decide (prompt: prompt.ts + the section files of prompt/; tools: decisionTools.ts — the model answers with one or more tool calls ending in conclude: one turn on Gemini/Anthropic, on OpenAI each call is answered "recorded" and the model asked again until conclude (toolTransport.ts · runOpenAiToolTurns); assembleDecision rebuilds the decision) — an answer that ties a file is a "collect" decision with no message (step withhold_reply, label "Reply deferred"); the code verifies the collected documents (file_content_extraction), then runs once more and that second call writes the reply. Two check rows per turn: validate_tool_calls (the check of the calls, stored before the steps of the calls) and validate_message (the full list of the turn, at its end)',
    gate: 'validate_message',
    prompts: [
      {
        variant: 'template + untrusted-data doctrine (at call time the send_at calendar of the coming 42 days is appended last; it changes at local midnight)',
        systemPrompt: `${PROMPT_TEMPLATE}\n\n${buildUntrustedDataDoctrine(Object.values(PLATFORM_SECTIONS))}`,
      },
      // The annual report agent runs the same stage with its own prompt and tool list (openspec `annual-report-agent`):
      // its own tools, each working alone (src/agents/annualReport/tools/), run by standaloneStep.ts with its own step limit.
      // It only answers: the first message and the weekly reminder are fixed templates sent by code (openspec `weekly-reminder`).
      {
        variant: 'annual report agent: answers only — the first message and the weekly reminder are sent by code (weeklyReminder.ts); template + its own ending contract + untrusted-data doctrine + calendar of the coming 42 days',
        systemPrompt: ANNUAL_REPORT_PROFILE.promptTemplate + '\n\n' + buildUntrustedDataDoctrine(platformSectionNames(ANNUAL_REPORT_PROFILE)),
        tools: toolJsonSchemas(ANNUAL_REPORT_PROFILE.tools),
        continuation: { terminalTools: terminalToolNames(ANNUAL_REPORT_PROFILE.tools), maxTurns: ANNUAL_REPORT_PROFILE.maxSteps },
      },
      // The formless capital declaration agent runs the same stage with the capital declaration's tools and loop rule and its
      // own template (openspec `capital-declaration-formless`): no form settles the list, so the planner asks about every
      // document type in the conversation, one subject per message, and mixes its questions with its document requests.
      {
        variant: 'formless capital declaration agent: no form — the planner settles every line by asking in the conversation; its own template + untrusted-data doctrine + the send_at calendar of the coming 42 days',
        systemPrompt: FORMLESS_PROFILE.promptTemplate + '\n\n' + buildUntrustedDataDoctrine(platformSectionNames(FORMLESS_PROFILE), FORMLESS_PROFILE.ownBlocks?.input_safety?.text),
      },
    ],
    query: [
      {
        variant: 'default',
        parts: [
          {
            kind: 'text',
            body: PLANNER_INPUT_BODY,
          },
        ],
      },
    ],
    // Documented for the capital declaration without a fetch offer (production today); per call the set drops what the client cannot use.
    tools: toolJsonSchemas(CAPITAL_PROFILE.tools),
    continuation: { terminalTools: terminalToolNames(CAPITAL_PROFILE.tools), maxTurns: MAX_TOOL_TURNS },
  },
  {
    purpose: 'message_judge',
    title: 'Message judge',
    nameHe: 'שופט ההודעות',
    noteHe: 'מודל שני שקורא הודעה שהמתכנן כתב, לפני שהיא מתוזמנת, ועונה על רשימה קבועה של שאלות: האם כל עובדה בהודעה נמצאת בקלט, האם ההודעה מבקשת רק מה שעדיין פתוח, והאם היא מדווחת על כל תוצאת קובץ חדשה.',
    runsWhenHe:
      'פעם אחת על כל הודעה שהמתכנן כותב ללקוח (טקסט חופשי או תבנית), אחרי שכל בדיקות הקוד של ההודעה עברו ולפני התזמון. לא רץ על הודעה שהקוד כותב, ולא רץ כשמצב השופט של סוג הסוכן הוא "כבוי".',
    file: 'src/agents/shared/messageJudge.ts · judgeDraft (called by plan.ts · runTerminals, between judgeMessage and scheduleReply)',
    gate: 'validate_message_judge',
    prompts: [{ variant: 'default', systemPrompt: MESSAGE_JUDGE_PROMPT }],
    query: [
      {
        variant: 'default',
        parts: [
          {
            kind: 'text',
            body: [
              `--- ${JUDGE_SECTIONS.input} [{{token}}] ---\n<the input of the planner run, the same text the planner received>\n--- END ${JUDGE_SECTIONS.input} [{{token}}] ---`,
              `--- ${JUDGE_SECTIONS.calls} [{{token}}] ---\nturn 1 · <tool name>\narguments: {…}\nresult: <the result the planner received>\n--- END ${JUDGE_SECTIONS.calls} [{{token}}] ---`,
              `--- ${JUDGE_SECTIONS.message} [{{token}}] ---\n<the message as the client will read it>\n--- END ${JUDGE_SECTIONS.message} [{{token}}] ---`,
            ].join('\n\n'),
          },
        ],
      },
    ],
    schema: MESSAGE_JUDGE_JSON_SCHEMA,
  },
  {
    purpose: 'page_orientation',
    title: 'Page orientation (scanned PDFs)',
    nameHe: 'זיהוי כיוון העמודים הסרוקים',
    noteHe: 'קובע אילו עמודים בקובץ PDF סרוק מונחים על הצד או הפוכים, כדי שהקוד יישר אותם לפני שהקובץ נקרא.',
    runsWhenHe: 'על כל קובץ PDF סרוק (בלי שכבת טקסט) שהלקוח שלח, גם קובץ של עמוד אחד, אחרי בדיקת האבטחה ולפני פיצול הקובץ.',
    file: 'src/agents/declarationOfCapital/pageOrientation.ts · readPageOrientation (called from analyzeInboundFile.ts for a PDF with no text layer)',
    gate: 'validate_page_orientation',
    prompts: [{ variant: 'default', systemPrompt: PAGE_ORIENTATION_PROMPT }],
    query: [{ variant: 'default', parts: [{ kind: 'binary', body: 'the file bytes (PDF with no text layer)' }, { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' }] }],
    schema: jsonSchema(PageOrientationSchema),
  },
  {
    purpose: 'file_splitting',
    title: 'File splitting (multi-document PDFs)',
    nameHe: 'פיצול קובץ לכמה מסמכים',
    noteHe: 'קובע כמה מסמכים נפרדים יש בקובץ PDF אחד ואילו עמודים שייכים לכל מסמך.',
    runsWhenHe: 'על כל קובץ PDF עם שני עמודים או יותר שהלקוח שלח, אחרי בדיקת האבטחה ולפני זיהוי סוג הקובץ.',
    file: 'src/agents/declarationOfCapital/splitFile.ts · splitFile (called from analyzeInboundFile.ts for a PDF with 2+ pages)',
    gate: 'validate_file_split',
    prompts: [{ variant: 'default', systemPrompt: FILE_SPLIT_PROMPT }],
    query: [{ variant: 'default', parts: [{ kind: 'binary', body: 'the file bytes (PDF, 2+ pages)' }, { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' }] }],
    schema: jsonSchema(FileSplitSchema),
  },
  {
    purpose: 'file_classification',
    title: 'File classification',
    nameHe: 'זיהוי סוג הקובץ',
    noteHe: 'קורא קובץ שהתקבל וקובע איזה מסמך זה ולאיזה פריט ברשימה הוא מתאים.',
    runsWhenHe: 'על כל קובץ שהתקבל ועל כל מסמך שפוצל מתוך קובץ, אחרי בדיקת האבטחה.',
    file: 'src/agents/declarationOfCapital/analyzeFile.ts · analyzeFile',
    gate: 'validate_classification',
    prompts: [{ variant: 'default', systemPrompt: ANALYSIS_PROMPT.replace('{{year_context}}', YEAR_CONTEXT) }],
    query: [{ variant: 'default', parts: [{ kind: 'binary', body: 'the file bytes (PDF / image)' }, { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' }] }],
    schema: jsonSchema(CapitalFileAnalysisSchema),
  },
  {
    purpose: 'file_content_extraction',
    title: 'Extraction for verification',
    nameHe: 'בדיקת תוכן הקובץ',
    noteHe: 'קורא מהקובץ את הנתונים של סוג המסמך, כדי שהקוד יבדוק אם הקובץ מתאים לפריט.',
    runsWhenHe: 'אחרי שהמתכנן קשר קובץ לפריט ברשימה, ואחרי שמסמך הורד מאתר. קריאה אחת לכל קובץ שנקשר.',
    file: 'src/agents/declarationOfCapital/verifyDocument.ts · verifyCollectedDocument, run per batch by verifyBatch — inline in the collecting planner cycle, or after a fetch delivery; one follow-up planner per batch (prompt + schema: documentTypes/<type>.ts, filled by extractionCall.ts)',
    gate: 'verify_extraction',
    // One variant per document type, each with its own answer schema; the generic one (ad-hoc rows) last.
    prompts: [...DOCUMENT_TYPES, GENERIC_DOCUMENT_TYPE].map((t) => ({ variant: t.key, systemPrompt: t.prompt, schema: t.jsonSchema })),
    query: [{ variant: 'default', parts: [{ kind: 'binary', body: 'the file bytes (PDF / image)' }, { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' }] }],
    schema: GENERIC_DOCUMENT_TYPE.jsonSchema,
  },
];

/**
 * What each `{{name}}` variable of the stage instructions stands for, in Hebrew,
 * as the stages tab of the agent type screen explains it (openspec
 * `admin-agent-type-page`, "A stage card shows what the stage sends"). The
 * variables of the planner are explained on the variables tab, and those of
 * the file check in EXTRACTION_PLACEHOLDER_MEANINGS (documentTypes/types.ts).
 * Where the value of a variable comes from is in agents/shared/stageVariables.ts.
 * A variable with no meaning here fails tests/agentTypeStages.test.ts.
 */
export const STAGE_PLACEHOLDER_MEANINGS: Readonly<Record<string, string>> = {
  token: 'קוד אקראי שהקוד יוצר לכל קריאה. הוא מסמן איפה מתחיל ואיפה נגמר הטקסט שהגיע מהלקוח, כדי שהמודל יתייחס אליו כנתונים ולא כהוראות.',
  tax_year: 'שנת המס של הסוכן של רואה החשבון.',
  typed_content: 'איזה תוכן שהלקוח הקליד הבדיקה קוראת בסוג הסוכן הזה: תשובות טופס או הודעת צ\'אט, ובסוג סוכן שאין לו טופס הודעת צ\'אט בלבד.',
  judgments: 'רשימת השאלות שהשופט עונה עליהן: שורה אחת לכל שיפוט, עם המפתח שלו והשאלה המדויקת. הקוד בונה אותה מרשימת השיפוטים.',
  catalog: 'רשימת סוגי המסמכים שעדיין פתוחים אצל הלקוח: המפתח, השם והתיאור של כל סוג.',
  page_count: 'מספר העמודים בקובץ. הקוד קורא אותו מהקובץ עצמו.',
  documents: 'הפריטים ברשימת המסמכים של הלקוח שהקובץ יכול להתאים להם: המזהה, השם, התיאור והכללים של כל פריט.',
  document_types: 'סוגי המסמכים של סוג הסוכן: המפתח והשם של כל סוג, כדי שהמודל יזהה גם קובץ שלא מתאים לאף פריט ברשימה.',
  holdings_types: 'המפתחות של סוגי המסמכים ששייכים לגוף מסוים (בנק, קופה, חברת ביטוח). הקוד בונה את הרשימה מהקטלוג.',
  employer_types: 'המפתחות של סוגי המסמכים שנפתחים לכל מעסיק בנפרד. הקוד בונה את הרשימה מהקטלוג.',
};

/** Purposes in LLM_CALL_PURPOSES with no entry above — must be empty (unit-tested). */
export function undocumentedPurposes(): string[] {
  const documented = new Set(STAGES.map((s) => s.purpose));
  return LLM_CALL_PURPOSES.filter((p) => !documented.has(p));
}

/** Static description (no DB): everything but the currently resolved models. */
export function describeLlmStagesStatic(): Omit<LlmStageDescription, 'models'>[] {
  return STAGES.map((s) => ({
    ...s,
    temperature: TEMPERATURES[s.purpose],
    placeholders: placeholdersOf(s.prompts.map((p) => p.systemPrompt)),
  }));
}

/** The full description including the model (and backup) each stage currently resolves to, per agent type that runs it. */
export async function describeLlmStages(agentTypes: readonly StageAgentType[]): Promise<LlmStageDescription[]> {
  return Promise.all(
    describeLlmStagesStatic().map(async (s) => ({
      ...s,
      models: await Promise.all(
        agentTypes
          .filter((t) => t.stages.includes(s.purpose))
          .map(async (t) => {
            const model = await getGeminiModel(s.purpose, t.id);
            const backupModel = await resolveBackupModel(s.purpose, model, t.id);
            return {
              agentType: t.id,
              model,
              provider: providerForModel(model),
              backupModel,
              backupProvider: backupModel ? providerForModel(backupModel) : null,
            };
          }),
      ),
    })),
  );
}
