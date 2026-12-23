import { describeLlmStagesStatic } from '../../llm/llmStages.js';
import type { LlmCallPurpose } from '../../llm/modelCatalog.js';
import { llmStagesOfAgentType, profileOrCapital } from './collectorProfile.js';
import { READ_SOURCE_LABELS, STAGE_VARIABLES, type ExampleContext, type ReadSource, type ValueFunction } from './stageVariables.js';
import { defaultTaxYear } from './taxYear.js';

/**
 * The functions that build the values of the stage variables of one agent
 * type, as the functions tab of the admin's agent type screen shows them
 * (openspec `admin-agent-type-page`, "The screen has a functions tab",
 * GET /api/admin/agent-types/:agentType/functions). Read from the list the
 * stages tab reads (stageVariables.ts), so the two tabs cannot differ. The
 * code of a function is the text of its file; its example is what the function
 * returns for the example input of this agent type. No database.
 */
export interface AgentTypeFunction {
  /** The name of the function: the key of its card and of its address. */
  name: string;
  /** The path of its file in the repository. */
  file: string;
  /** One Hebrew line: what the function does. */
  note: string;
  /** The stages and the variables that use the function, in stage order. */
  usedBy: { purpose: LlmCallPurpose; stageName: string; variable: string }[];
  /** What the function reads, each with its Hebrew. */
  reads: { key: ReadSource; label: string }[];
  /** What the function returns for the example input; null = no document type of this agent type gives a value. */
  example: string | null;
  /** The document type the example was built for, when the value depends on the document type. */
  exampleType?: { key: string; name: string };
  /** The example changes on every request. */
  random?: true;
  /** The text of the file of the function, as it is written. */
  code: string;
}

export interface AgentTypeFunctions {
  agentType: string;
  /** The tax year the examples were built for: the last year that ended. */
  exampleTaxYear: number;
  /** One entry per function a stage of this agent type uses, in the order of the stages and of their variables. */
  functions: AgentTypeFunction[];
}

/** The example of a function for this agent type: for a value per document type, of the first type of the catalog that gives one. */
function exampleOf(fn: ValueFunction, ctx: ExampleContext): Pick<AgentTypeFunction, 'example' | 'exampleType'> {
  if (!fn.perDocumentType) return { example: fn.example(ctx) };
  for (const type of ctx.profile.catalog) {
    const example = fn.example({ ...ctx, typeKey: type.key });
    if (example !== null) return { example, exampleType: { key: type.key, name: type.shortNameHe } };
  }
  return { example: null };
}

/** The functions of one agent type. The examples are for the last tax year that ended at `now`. */
export function describeAgentTypeFunctions(agentType: string, now: Date = new Date()): AgentTypeFunctions {
  const runs = new Set<LlmCallPurpose>(llmStagesOfAgentType(agentType));
  const ctx: ExampleContext = { profile: profileOrCapital(agentType), taxYear: defaultTaxYear(now) };
  const byName = new Map<string, AgentTypeFunction>();
  for (const stage of describeLlmStagesStatic()) {
    if (!runs.has(stage.purpose)) continue;
    for (const variable of STAGE_VARIABLES[stage.purpose] ?? []) {
      const fn = variable.fn;
      if (!fn) continue;
      let entry = byName.get(fn.name);
      if (!entry) {
        entry = {
          name: fn.name,
          file: fn.file,
          note: fn.noteHe,
          usedBy: [],
          reads: fn.reads.map((key) => ({ key, label: READ_SOURCE_LABELS[key] })),
          ...exampleOf(fn, ctx),
          ...(fn.random ? { random: true as const } : {}),
          code: fn.code,
        };
        byName.set(fn.name, entry);
      }
      entry.usedBy.push({ purpose: stage.purpose, stageName: stage.nameHe, variable: variable.name });
    }
  }
  return { agentType, exampleTaxYear: ctx.taxYear, functions: [...byName.values()] };
}
