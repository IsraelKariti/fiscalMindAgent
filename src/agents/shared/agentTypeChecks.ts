import { describeLlmStagesStatic } from '../../llm/llmStages.js';
import type { LlmCallPurpose } from '../../llm/modelCatalog.js';
import { sharedNameOf } from '../declarationOfCapital/decisionTools.js';
import { CODE_CHECKS, type CheckAgentType, type CodeCheck, type CodeCheckOutcome } from './codeChecks.js';
import { llmStagesOfAgentType, profileOrCapital } from './collectorProfile.js';

/**
 * The code checks of the model answers of one agent type, as the code checks
 * tab of the admin's agent type screen shows them (openspec
 * `admin-agent-type-page`, "The screen has a code checks tab",
 * GET /api/admin/agent-types/:agentType/checks). Read from the one list of the
 * checks (codeChecks.ts): a group per stage the agent type runs, in the order
 * of the stages tab; in a group, the checks that apply to this agent type. The
 * code of a check is the text of its file. No database.
 */

/** Who reads the failure text of a check. */
export type CheckReader =
  /** The planner model reads it as the result of its tool call. */
  | 'model'
  /** The planner gets it as the reason the document opened again, and tells the client; the workspace shows it. */
  | 'planner_and_client'
  /** Nobody but the reader of the conversation trace. */
  | 'trace';

export interface AgentTypeCheck {
  /** The id of the check: the key of its card and of its address. */
  id: string;
  /** Hebrew: a short name of what must hold. */
  name: string;
  /** Hebrew: one line on what the check checks. */
  checks: string;
  /** Planner only: the tools the check applies to, by the names this agent type offers them under. */
  tools: string[];
  outcome: { key: CodeCheckOutcome; label: string };
  reader: { key: CheckReader; label: string };
  /** The key the conversation trace lists the check under; null when it lists it under no key. */
  traceKey: string | null;
  /** The name of the function, which is the name of its file. */
  fn: string;
  /** The path of the file in the repository. */
  file: string;
  /** The text of the file, as it is written. */
  code: string;
}

export interface AgentTypeCheckGroup {
  stage: LlmCallPurpose;
  /** The Hebrew name of the stage. */
  stageName: string;
  /** The key of the code check of the stage (validate_… / verify_…). */
  gate: string;
  /** Planner only: the tools of this agent type that a check of the group names, in the order they are offered. */
  tools: string[];
  checks: AgentTypeCheck[];
}

export interface AgentTypeChecks {
  agentType: string;
  /** One group per stage the agent type runs, in the order of the stages tab. */
  groups: AgentTypeCheckGroup[];
}

const OUTCOME_LABELS: Record<CodeCheckOutcome, string> = {
  refuse_call: 'הקריאה לכלי נדחית. המודל מקבל את הסיבה כתוצאה של הקריאה, ויכול לקרוא שוב.',
  drop: 'החלק הזה של התשובה נזרק, ושאר התשובה נשאר.',
  reject_file: 'הקובץ לא מתקבל.',
  answer_not_used: 'לא משתמשים בתשובה.',
  info_only: 'לידיעה בלבד: הבדיקה אף פעם לא מכשילה.',
};

const READER_LABELS: Record<CheckReader, string> = {
  model: 'המודל של המתכנן, כתוצאה של הקריאה לכלי.',
  planner_and_client: 'המתכנן מקבל את הטקסט כסיבה שהמסמך נפתח מחדש ומסביר ללקוח. הטקסט מוצג גם במסך הלקוח.',
  trace: 'רק מי שקורא את מעקב השיחה.',
};

/** Who reads the failure text of one check. */
function readerOf(check: CodeCheck): CheckReader {
  if (check.outcome === 'info_only' || check.outcome === 'answer_not_used') return 'trace';
  if (check.stage === 'planner') return 'model';
  if (check.stage === 'file_content_extraction') return 'planner_and_client';
  return 'trace';
}

/** Does a check apply to an agent type? A check of the annual report's own tools applies to it only. */
function appliesTo(check: CodeCheck, agentType: string): boolean {
  if (check.home === 'annual') return agentType === 'annual_report_assistant';
  return check.agentTypes === undefined || check.agentTypes.includes(agentType as CheckAgentType);
}

/** The checks of one agent type, group by group. */
export function describeAgentTypeChecks(agentType: string): AgentTypeChecks {
  const runs = new Set<LlmCallPurpose>(llmStagesOfAgentType(agentType));
  // The tools of the type in the order they are offered, each under its shared name.
  const offered = profileOrCapital(agentType).tools.map((t) => ({ shared: sharedNameOf(t) as string, name: t.name as string }));
  const position = new Map(offered.map((t, i) => [t.shared, i]));
  const groups: AgentTypeCheckGroup[] = [];
  for (const stage of describeLlmStagesStatic()) {
    if (!runs.has(stage.purpose)) continue;
    const kept: { check: CodeCheck; tools: typeof offered }[] = [];
    for (const check of CODE_CHECKS) {
      if (check.stage !== stage.purpose || !appliesTo(check, agentType)) continue;
      const tools = offered.filter((t) => (check.tools ?? []).includes(t.shared as never));
      // A check of tools this type does not offer says nothing about it.
      if (check.tools !== undefined && tools.length === 0) continue;
      kept.push({ check, tools });
    }
    // The planner: the checks of the whole turn first, then tool by tool in the order the tools are offered.
    const firstTool = (tools: typeof offered): number => (tools.length === 0 ? -1 : Math.min(...tools.map((t) => position.get(t.shared) ?? 0)));
    const ordered = kept.map((k, i) => ({ ...k, i })).sort((a, b) => firstTool(a.tools) - firstTool(b.tools) || a.i - b.i);
    const used = new Set(ordered.flatMap((k) => k.tools.map((t) => t.name)));
    groups.push({
      stage: stage.purpose,
      stageName: stage.nameHe,
      gate: stage.gate,
      tools: offered.filter((t) => used.has(t.name)).map((t) => t.name),
      checks: ordered.map(({ check, tools }) => {
        const reader = readerOf(check);
        return {
          id: check.id,
          name: check.nameHe,
          checks: check.checksHe,
          tools: tools.map((t) => t.name),
          outcome: { key: check.outcome, label: OUTCOME_LABELS[check.outcome] },
          reader: { key: reader, label: READER_LABELS[reader] },
          traceKey: check.traceKey === undefined ? check.id : check.traceKey,
          fn: check.fn,
          file: check.file,
          code: check.code,
        };
      }),
    });
  }
  return { agentType, groups };
}
