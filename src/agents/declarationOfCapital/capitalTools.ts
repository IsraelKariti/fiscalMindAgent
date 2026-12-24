import { DECISION_TOOLS, type DecisionTool, type DecisionToolName } from './decisionTools.js';
import { CAPITAL_TOOL_NAMES, inCapitalToolNames, type CapitalToolName } from './toolNames.js';

const OFFERED_NAME = new Map<DecisionToolName, CapitalToolName>((Object.entries(CAPITAL_TOOL_NAMES) as [CapitalToolName, DecisionToolName][]).map(([offered, shared]) => [shared, offered]));

/**
 * The declaration of capital planner's fixed list (openspec
 * `planner-answer-tools`): the fifteen shared tools of decisionTools.ts
 * `DECISION_TOOLS`, in the same order and with the same parameters, each
 * offered under the name of toolNames.ts. A description names the other tools
 * by their offered names too. The engine still runs every call by the shared
 * name (`sharedName`).
 */
export const CAPITAL_TOOLS: readonly DecisionTool[] = DECISION_TOOLS.map((tool) => {
  const shared = tool.name as DecisionToolName;
  const offered = OFFERED_NAME.get(shared);
  if (!offered) throw new Error(`capitalTools: the shared tool ${shared} has no name in toolNames.ts`); // not a check
  return { ...tool, name: offered, sharedName: shared, description: inCapitalToolNames(tool.description) };
});
