import { zodToJsonSchema } from 'zod-to-json-schema';
import { LLM_CALL_PURPOSES, providerForModel, type LlmCallPurpose } from './modelCatalog.js';
import { getGeminiModel, resolveBackupModel } from './modelSettings.js';
import { FORM_INTAKE_PROMPT } from '../agents/declarationOfCapital/formIntakeCall.js';
import { buildFormIntakeSchema } from '../agents/declarationOfCapital/formIntakeRules.js';
import { CAPITAL_DOCUMENT_CATALOG } from '../agents/declarationOfCapital/catalog.js';
import { DOCUMENT_TYPES, GENERIC_DOCUMENT_TYPE } from '../agents/declarationOfCapital/documentTypes/index.js';
import { PLATFORM_SECTIONS, PROMPT_TEMPLATE, platformSectionNames } from '../agents/declarationOfCapital/prompt.js';
import { ANNUAL_REPORT_PROFILE } from '../agents/annualReport/profile.js';
import { FILE_SCREEN_PROMPT, InjectionScreenSchema, SCREEN_PROMPT } from '../agents/shared/injectionScreen.js';
import { ANALYSIS_PROMPT, YEAR_CONTEXT } from '../agents/declarationOfCapital/analyzeFile.js';
import { CapitalFileAnalysisSchema } from '../agents/declarationOfCapital/analyzeFileRules.js';
import { FILE_SPLIT_PROMPT, FILE_SPLIT_TEMPERATURE } from '../agents/declarationOfCapital/splitFile.js';
import { FileSplitSchema } from '../agents/declarationOfCapital/splitFileRules.js';
import { TERMINAL_TOOL_NAMES, toolJsonSchemas, type DecisionToolJson } from '../agents/declarationOfCapital/decisionTools.js';
import { buildUntrustedDataDoctrine } from '../agents/shared/promptSafety.js';
import { MAX_TOOL_TURNS } from './llmCall.js';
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
  systemPrompt: string;
  /** The answer schema of this variant, when it has one of its own (the extraction stage: one per document type). */
  schema?: Record<string, unknown>;
}

export interface LlmStageQueryPart {
  kind: 'text' | 'binary';
  body: string;
}

export interface LlmStageDescription {
  purpose: LlmCallPurpose;
  title: string;
  /** Where the call site lives. */
  file: string;
  /** The code gate that checks this stage's answer before anything uses it. */
  gate: string;
  /** The model the admin setting currently resolves to, and its provider. */
  model: string;
  provider: string;
  /** The backup model on another provider (openspec `llm-model-settings`), or null when the stage has none. */
  backupModel: string | null;
  backupProvider: string | null;
  temperature: number;
  placeholders: string[];
  prompts: LlmStagePrompt[];
  /** The layout of the user turn(s). */
  query: { variant: string; parts: LlmStageQueryPart[] }[];
  /** Response JSON schema (the first/most complete variant) — for a stage that answers with one JSON object. */
  schema?: Record<string, unknown>;
  /** The tools the model answers with (openspec `planner-answer-tools`) — for a stage that answers with tool calls. */
  tools?: DecisionToolJson[];
  /** The continuation rule of a tool-call stage: the call that closes the answer and the turn cap (OpenAI's reasoning models make one call per turn). */
  continuation?: ToolContinuation;
}

const TEMPERATURES: Record<LlmCallPurpose, number> = {
  planner: 0.3,
  questionnaire_schema_mapping: 0,
  injection_detection_llm: 0,
  file_splitting: FILE_SPLIT_TEMPERATURE,
  file_classification: 0.1,
  extract_document: 0,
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

type StageStatic = Omit<LlmStageDescription, 'model' | 'provider' | 'backupModel' | 'backupProvider' | 'temperature' | 'placeholders'>;

const STAGES: StageStatic[] = [
  {
    purpose: 'injection_detection_llm',
    title: 'Injection screen',
    file: 'src/agents/shared/injectionScreen.ts · screenForInjection / screenFileForInjection',
    gate: 'validate_injection_scan',
    prompts: [
      { variant: 'text — form answers, inbound message', systemPrompt: SCREEN_PROMPT },
      { variant: 'file — PDF or image bytes', systemPrompt: FILE_SCREEN_PROMPT },
    ],
    query: [
      { variant: 'text', parts: [{ kind: 'text', body: '--- TEXT UNDER REVIEW [{{token}}] ---\n<the sanitized text>\n--- END TEXT UNDER REVIEW [{{token}}] ---' }] },
      { variant: 'file', parts: [{ kind: 'binary', body: 'the file bytes (PDF / image)' }, { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' }] },
    ],
    schema: jsonSchema(InjectionScreenSchema),
  },
  {
    purpose: 'questionnaire_schema_mapping',
    title: 'Questionnaire → checklist mapping',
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
    file: 'src/agents/declarationOfCapital/decide.ts · decide (prompt: prompt.ts + prompt.md; tools: decisionTools.ts — the model answers with one or more tool calls ending in conclude: one turn on Gemini/Anthropic, on OpenAI each call is answered "recorded" and the model asked again until conclude (toolTransport.ts · runOpenAiToolTurns); assembleDecision rebuilds the decision) — an answer that ties a file is a "collect" decision with no message (step withhold_reply, label "Reply deferred"); the code verifies the collected documents (extract_document), then runs once more and that second call writes the reply',
    gate: 'validate_message',
    prompts: [
      {
        variant: 'template + untrusted-data doctrine (at call time the send_at calendar of the coming 42 days is appended last; it changes at local midnight)',
        systemPrompt: `${PROMPT_TEMPLATE}\n\n${buildUntrustedDataDoctrine(Object.values(PLATFORM_SECTIONS))}`,
      },
      // The annual report agent runs the same stage with its own prompt and tool list (openspec `annual-report-agent`):
      // its tools are the shared ones without state_cost / state_vehicle, plus record_answer (decisionTools.ts · ANNUAL_REPORT_TOOLS).
      {
        variant: 'annual report agent (placeholder prompt): template + untrusted-data doctrine; tools: ' + ANNUAL_REPORT_PROFILE.tools.map((t) => t.name).join(', '),
        systemPrompt: ANNUAL_REPORT_PROFILE.promptTemplate + '\n\n' + buildUntrustedDataDoctrine(platformSectionNames(ANNUAL_REPORT_PROFILE)),
      },
    ],
    query: [
      {
        variant: 'default',
        parts: [
          {
            kind: 'text',
            body: '--- SUBMITTED QUESTIONNAIRE [{{token}}] --- (only when the client submitted one: fixed after kickoff, so it opens the input and the provider cache serves it) … --- DOCUMENT TYPE REQUIREMENTS [{{token}}] --- (the requirements paragraph of every document type of the catalog, once per type; it depends on the tax year only, so it is the same on every call and the provider cache serves it; a REQUIRED DOCUMENTS line points to the entry of its type) … --- MESSAGE THREAD - EARLIER MESSAGES [{{token}}] --- (every delivered message up to the last one of the agent, each with the files that came with it and their content analysis — at the start, so a later run of the same client repeats it byte for byte and the provider cache serves it; the token is fixed per client) … --- RUN CONTEXT [{{token}}] --- (accountant, client + WhatsApp number, engagement start, clock — in the input so the system prompt stays identical across the calls of one day and cacheable) … --- REQUIRED DOCUMENTS [{{token}}] --- … --- INTAKE STATUS [{{token}}] --- … --- UNSENT DRAFTS [{{token}}] --- (only when the agent has undelivered drafts) … --- VERIFICATION RESULTS [{{token}}] --- (only in the follow-up cycle after a verification batch: each file of this turn with APPROVED / REJECTED + reasons / HANDED TO THE OFFICE / NOT VERIFIED YET) … --- MESSAGE THREAD - NEW MESSAGES [{{token}}] --- (what the client wrote after the last message of the agent — last, so the model reads what it must answer at the end) …\n\nDecide the next action now.',
          },
        ],
      },
    ],
    // Documented for the capital declaration without a fetch offer (production today); per call the set drops what the client cannot use.
    tools: toolJsonSchemas(),
    continuation: { terminalTools: [...TERMINAL_TOOL_NAMES], maxTurns: MAX_TOOL_TURNS },
  },
  {
    purpose: 'file_splitting',
    title: 'File splitting (multi-document PDFs)',
    file: 'src/agents/declarationOfCapital/splitFile.ts · splitFile (called from analyzeInboundFile.ts for a PDF with 2+ pages)',
    gate: 'validate_file_split',
    prompts: [{ variant: 'default', systemPrompt: FILE_SPLIT_PROMPT }],
    query: [{ variant: 'default', parts: [{ kind: 'binary', body: 'the file bytes (PDF, 2+ pages)' }, { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' }] }],
    schema: jsonSchema(FileSplitSchema),
  },
  {
    purpose: 'file_classification',
    title: 'File classification',
    file: 'src/agents/declarationOfCapital/analyzeFile.ts · analyzeFile',
    gate: 'validate_classification',
    prompts: [{ variant: 'default', systemPrompt: ANALYSIS_PROMPT.replace('{{year_context}}', YEAR_CONTEXT) }],
    query: [{ variant: 'default', parts: [{ kind: 'binary', body: 'the file bytes (PDF / image)' }, { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' }] }],
    schema: jsonSchema(CapitalFileAnalysisSchema),
  },
  {
    purpose: 'extract_document',
    title: 'Extraction for verification',
    file: 'src/agents/declarationOfCapital/verifyDocument.ts · verifyCollectedDocument, run per batch by verifyBatch — inline in the collecting planner cycle, or after a fetch delivery; one follow-up planner per batch (prompt + schema: documentTypes/<type>.ts, filled by extractionCall.ts)',
    gate: 'verify_extraction',
    // One variant per document type, each with its own answer schema; the generic one (ad-hoc rows) last.
    prompts: [...DOCUMENT_TYPES, GENERIC_DOCUMENT_TYPE].map((t) => ({ variant: t.key, systemPrompt: t.prompt, schema: t.jsonSchema })),
    query: [{ variant: 'default', parts: [{ kind: 'binary', body: 'the file bytes (PDF / image)' }, { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' }] }],
    schema: GENERIC_DOCUMENT_TYPE.jsonSchema,
  },
];

/** Purposes in LLM_CALL_PURPOSES with no entry above — must be empty (unit-tested). */
export function undocumentedPurposes(): string[] {
  const documented = new Set(STAGES.map((s) => s.purpose));
  return LLM_CALL_PURPOSES.filter((p) => !documented.has(p));
}

/** Static description (no DB): everything but the currently resolved models. */
export function describeLlmStagesStatic(): Omit<LlmStageDescription, 'model' | 'provider' | 'backupModel' | 'backupProvider'>[] {
  return STAGES.map((s) => ({
    ...s,
    temperature: TEMPERATURES[s.purpose],
    placeholders: placeholdersOf(s.prompts.map((p) => p.systemPrompt)),
  }));
}

/** The full description including the model (and backup) each purpose currently resolves to (admin settings). */
export async function describeLlmStages(): Promise<LlmStageDescription[]> {
  return Promise.all(
    describeLlmStagesStatic().map(async (s) => {
      const model = await getGeminiModel(s.purpose);
      const backupModel = await resolveBackupModel(s.purpose, model);
      return {
        ...s,
        model,
        provider: providerForModel(model),
        backupModel,
        backupProvider: backupModel ? providerForModel(backupModel) : null,
      };
    }),
  );
}
