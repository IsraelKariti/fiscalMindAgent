import { analysisPromptFor } from '../declarationOfCapital/analyzeFile.js';
import { describeLlmStagesStatic, STAGE_PLACEHOLDER_MEANINGS, type LlmStageQueryPart } from '../../llm/llmStages.js';
import { providerForModel, type LlmCallPurpose } from '../../llm/modelCatalog.js';
import { getGeminiModel, resolveBackupModel } from '../../llm/modelSettings.js';
import { llmStagesOfAgentType, profileOrCapital } from './collectorProfile.js';

/**
 * The LLM stages of one agent type as the stages tab of the admin's agent type
 * screen shows them (openspec `admin-agent-type-page`, "The screen has a
 * stages tab", GET /api/admin/agent-types/:agentType/stages). Built from the
 * stage list the call sites are described in (llm/llmStages.ts) and from the
 * stages the agent type runs (llmStagesOfAgentType), so the tab cannot drift
 * from the code. Every text is unfilled: a `{{name}}` stays as written.
 */
export interface AgentTypeStageText {
  /** `default`, or the key of this text among the texts of its stage (`text`, `file`). */
  id: string;
  /** A Hebrew title that says which input the text is for; set only when the stage has more than one text. */
  title?: string;
  /** The system instructions as this agent type sends them. */
  systemPrompt: string;
  /** The parts of the user message, in the order they are sent. */
  query: LlmStageQueryPart[];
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
  /** The tab that already shows the instructions whole; then `texts` and `variables` are empty and `schema` is absent. */
  shownOn?: 'prompt' | 'documents';
  texts: AgentTypeStageText[];
  /** The `{{name}}` variables of `texts`, in the order they first appear, each with its Hebrew meaning. */
  variables: { name: string; meaning: string }[];
  /** The answer form of a stage that answers with one JSON object. */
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

/** The meaning of one variable; a variable nobody explained is a bug of the stage list, not something to show empty. */
function meaningOf(name: string): string {
  const meaning = STAGE_PLACEHOLDER_MEANINGS[name];
  if (!meaning) throw new Error(`The stage variable {{${name}}} has no meaning in STAGE_PLACEHOLDER_MEANINGS (llm/llmStages.ts).`);
  return meaning;
}

/** The stages of one agent type without their models (no database). */
export function describeAgentTypeStagesStatic(agentType: string): AgentTypeStageStatic[] {
  const runs = new Set<LlmCallPurpose>(llmStagesOfAgentType(agentType));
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
      };
      // Another tab shows these instructions whole: no copy here.
      if (stage.shownOn) return { ...base, shownOn: stage.shownOn, texts: [], variables: [] };
      const ownText = TEXT_OF_AGENT_TYPE[stage.purpose];
      const texts: AgentTypeStageText[] = stage.prompts.map((prompt) => {
        const id = prompt.id ?? 'default';
        const query = stage.query.find((q) => (q.id ?? 'default') === id) ?? stage.query[0];
        return {
          id,
          ...(prompt.titleHe ? { title: prompt.titleHe } : {}),
          systemPrompt: ownText ? ownText(agentType) : prompt.systemPrompt,
          query: query?.parts ?? [],
        };
      });
      return {
        ...base,
        texts,
        variables: placeholdersOf(texts.map((text) => text.systemPrompt)).map((name) => ({ name, meaning: meaningOf(name) })),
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
