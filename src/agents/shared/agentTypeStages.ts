import { analysisPromptFor } from '../declarationOfCapital/analyzeFile.js';
import { documentTypeSpec, GENERIC_DOCUMENT_TYPE } from '../declarationOfCapital/documentTypes/index.js';
import { EXTRACTION_PLACEHOLDER_MEANINGS } from '../declarationOfCapital/documentTypes/types.js';
import { describeLlmStagesStatic, STAGE_PLACEHOLDER_MEANINGS, type LlmStageQueryPart } from '../../llm/llmStages.js';
import { providerForModel, type LlmCallPurpose } from '../../llm/modelCatalog.js';
import { getGeminiModel, resolveBackupModel } from '../../llm/modelSettings.js';
import { llmStagesOfAgentType, profileOrCapital } from './collectorProfile.js';
import type { CollectorProfile } from './collectorProfileTypes.js';
import { stageVariableSource, type ExampleContext } from './stageVariables.js';
import { defaultTaxYear } from './taxYear.js';

/**
 * The LLM stages of one agent type as the stages tab of the admin's agent type
 * screen shows them (openspec `admin-agent-type-page`, "The screen has a
 * stages tab", GET /api/admin/agent-types/:agentType/stages). Built from the
 * stage list the call sites are described in (llm/llmStages.ts), from the
 * stages the agent type runs (llmStagesOfAgentType) and from the list of
 * variable sources (stageVariables.ts), so the tab cannot drift from the code.
 * Every text is unfilled: a `{{name}}` stays as written. The value of a
 * variable is shown beside the text, as an example.
 */
export interface AgentTypeStageText {
  /** `default`, the key of this text among the texts of its stage (`text`, `file`), or the key of its document type (`generic` = the shared instructions). */
  id: string;
  /** A Hebrew title: which input the text is for, or the name of its document type; set only when the stage has more than one text. */
  title?: string;
  /** The system instructions as this agent type sends them. */
  systemPrompt: string;
  /** The parts of the user message, in the order they are sent. */
  query: LlmStageQueryPart[];
  /** An example of the value of every variable this text holds; null = the value is empty for this text. */
  examples: Record<string, string | null>;
  /** The answer form of this text, when the stage has one per text (the file check: one per document type). */
  schema?: Record<string, unknown>;
  /** The document type has no instructions of its own: this text is the shared instructions. */
  usesShared?: boolean;
}

/** One variable of a stage's instructions, with where its value comes from. */
export interface AgentTypeStageVariable {
  name: string;
  meaning: string;
  /** One Hebrew line: the code passes the value as it is, or a function builds it. */
  origin: string;
  /** The name of the function that builds the value, which is the key of its card on the functions tab; absent = passed as it is. */
  fn?: string;
  /** The example value changes on every request. */
  random?: true;
}

/** One stage without its models: everything that needs no database. */
export interface AgentTypeStageStatic {
  purpose: LlmCallPurpose;
  /** Hebrew: the name of the stage, one line on what it does, and when it runs. */
  name: string;
  note: string;
  runsWhen: string;
  /** The code check that checks the answer of the stage. */
  gate: string;
  temperature: number;
  /** The tab that already shows the instructions whole (the planner: the prompt tab); then `texts` and `variables` are empty and `schema` is absent. */
  shownOn?: 'prompt';
  /** Set when the texts are alternatives and the card shows one at a time: one text per document type of the agent type's catalog, then the shared instructions. */
  textChoice?: 'documentType';
  texts: AgentTypeStageText[];
  /** The `{{name}}` variables of `texts`, in the order they first appear. */
  variables: AgentTypeStageVariable[];
  /** The tax year the examples were built for: the last year that ended. */
  exampleTaxYear: number;
  /** The answer form of a stage that answers with one JSON object; absent when every text has its own. */
  schema?: Record<string, unknown>;
}

export interface AgentTypeStage extends AgentTypeStageStatic {
  /** The model the stage runs on now for this agent type, and its backup on another provider (null = none). */
  model: string;
  provider: string;
  backupModel: string | null;
  backupProvider: string | null;
}

export interface AgentTypeStages {
  agentType: string;
  /** One entry per stage the agent type runs, in the order of the stage list. */
  stages: AgentTypeStage[];
}

/** The key of the shared instructions among the texts of the file check, as on the documents tab. */
const SHARED_TEXT_ID = GENERIC_DOCUMENT_TYPE.key;

/**
 * The instructions that differ per agent type: the function the call site
 * itself calls with the profile of the client's agent type. A stage with no
 * entry sends the same text for every agent type.
 */
const TEXT_OF_AGENT_TYPE: Partial<Record<LlmCallPurpose, (agentType: string) => string>> = {
  file_classification: (agentType) => analysisPromptFor(profileOrCapital(agentType)),
};

/** The names of the `{{name}}` variables the texts hold, in the order they first appear. */
function placeholdersOf(texts: readonly string[]): string[] {
  const found = new Set<string>();
  for (const text of texts) for (const m of text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)) found.add(m[1] ?? '');
  return [...found].filter(Boolean);
}

/** One variable as the card shows it; a variable nobody explained is a bug of the stage lists, not something to show empty. */
function describeVariable(purpose: LlmCallPurpose, name: string): AgentTypeStageVariable {
  const meaning = (purpose === 'file_content_extraction' ? EXTRACTION_PLACEHOLDER_MEANINGS : STAGE_PLACEHOLDER_MEANINGS)[name];
  if (!meaning) throw new Error(`The stage variable {{${name}}} of ${purpose} has no meaning (STAGE_PLACEHOLDER_MEANINGS in llm/llmStages.ts, EXTRACTION_PLACEHOLDER_MEANINGS for the file check).`);
  const source = stageVariableSource(purpose, name);
  if (!source) throw new Error(`The stage variable {{${name}}} of ${purpose} has no source in STAGE_VARIABLES (agents/shared/stageVariables.ts).`);
  return { name, meaning, origin: source.originHe, ...(source.fn ? { fn: source.fn.name } : {}), ...(source.fn?.random ? { random: true as const } : {}) };
}

/** An example of the value of every variable one text holds. */
function examplesOf(purpose: LlmCallPurpose, text: string, ctx: ExampleContext): Record<string, string | null> {
  return Object.fromEntries(placeholdersOf([text]).map((name) => [name, stageVariableSource(purpose, name)?.example(ctx) ?? null]));
}

/**
 * The texts of the file check: the instructions the call sends for a list item
 * of each document type of the agent type's catalog, in catalog order, then
 * the shared instructions (a list item with no catalog type).
 */
function fileCheckTexts(profile: CollectorProfile, taxYear: number, query: LlmStageQueryPart[]): AgentTypeStageText[] {
  const textOf = (id: string, title: string | undefined, typeKey: string | null): AgentTypeStageText => {
    const spec = documentTypeSpec(typeKey);
    return {
      id,
      ...(title ? { title } : {}),
      systemPrompt: spec.prompt,
      query,
      examples: examplesOf('file_content_extraction', spec.prompt, { profile, taxYear, typeKey }),
      schema: spec.jsonSchema,
      ...(typeKey && spec === GENERIC_DOCUMENT_TYPE ? { usesShared: true } : {}),
    };
  };
  return [...profile.catalog.map((type) => textOf(type.key, type.shortNameHe, type.key)), textOf(SHARED_TEXT_ID, undefined, null)];
}

/** The stages of one agent type without their models (no database). The examples are for the last tax year that ended at `now`. */
export function describeAgentTypeStagesStatic(agentType: string, now: Date = new Date()): AgentTypeStageStatic[] {
  const runs = new Set<LlmCallPurpose>(llmStagesOfAgentType(agentType));
  const profile = profileOrCapital(agentType);
  const exampleTaxYear = defaultTaxYear(now);
  return describeLlmStagesStatic()
    .filter((stage) => runs.has(stage.purpose))
    .map((stage) => {
      const base = {
        purpose: stage.purpose,
        name: stage.nameHe,
        note: stage.noteHe,
        runsWhen: stage.runsWhenHe,
        gate: stage.gate,
        temperature: stage.temperature,
        exampleTaxYear,
      };
      // Another tab shows these instructions whole: no copy here.
      if (stage.shownOn) return { ...base, shownOn: stage.shownOn, texts: [], variables: [] };
      const variablesOf = (texts: readonly AgentTypeStageText[]) => placeholdersOf(texts.map((text) => text.systemPrompt)).map((name) => describeVariable(stage.purpose, name));
      if (stage.purpose === 'file_content_extraction') {
        const texts = fileCheckTexts(profile, exampleTaxYear, stage.query[0]?.parts ?? []);
        return { ...base, textChoice: 'documentType' as const, texts, variables: variablesOf(texts) };
      }
      const ownText = TEXT_OF_AGENT_TYPE[stage.purpose];
      const texts: AgentTypeStageText[] = stage.prompts.map((prompt) => {
        const id = prompt.id ?? 'default';
        const query = stage.query.find((q) => (q.id ?? 'default') === id) ?? stage.query[0];
        const systemPrompt = ownText ? ownText(agentType) : prompt.systemPrompt;
        return {
          id,
          ...(prompt.titleHe ? { title: prompt.titleHe } : {}),
          systemPrompt,
          query: query?.parts ?? [],
          examples: examplesOf(stage.purpose, systemPrompt, { profile, taxYear: exampleTaxYear }),
        };
      });
      return {
        ...base,
        texts,
        variables: variablesOf(texts),
        ...(stage.schema ? { schema: stage.schema } : {}),
      };
    });
}

/** The stages of one agent type, each with the model and the backup it runs on now. */
export async function describeAgentTypeStages(agentType: string): Promise<AgentTypeStages> {
  const stages = await Promise.all(
    describeAgentTypeStagesStatic(agentType).map(async (stage) => {
      const model = await getGeminiModel(stage.purpose, agentType);
      const backupModel = await resolveBackupModel(stage.purpose, model, agentType);
      return {
        ...stage,
        model,
        provider: providerForModel(model),
        backupModel,
        backupProvider: backupModel ? providerForModel(backupModel) : null,
      };
    }),
  );
  return { agentType, stages };
}
