import { CAPITAL_TOOLS } from '../declarationOfCapital/capitalTools.js';
import { sharedNameOf, type DecisionTool, type DecisionToolName } from '../declarationOfCapital/decisionTools.js';
import { inCapitalToolNames } from '../declarationOfCapital/toolNames.js';

/**
 * The descriptions the formless capital declaration words itself (openspec
 * `capital-declaration-formless`, "The type shares the capital declaration's
 * documents, tools and checks"), by the shared name of the tool: a description
 * of the declaration of capital that names the questionnaire, written here
 * without it. Nothing else may differ: the text is the declaration of
 * capital's description (decisionTools.ts) in every other word, so a change of
 * that description is made here too (tests/formlessModelTexts.test.ts fails
 * otherwise). Written with the shared tool names, like the original.
 *
 * A tool that is not named here has one description for both types.
 */
export const FORMLESS_OWN_DESCRIPTIONS: Partial<Record<DecisionToolName, string>> = {
  state_vehicle:
    "Vehicle facts the client stated in the chat for a client-vehicle-declaration item (paper vehicle_declaration): an existing item (document_id set, instance_name \"\") — pending, or already stated when adding facts — or an item added in this same turn (document_id \"\", instance_name = that add_instance name). Give ONLY facts the client wrote in the quoted message, spelled as there — the car's name in the item name is not a quote and must stay ''; '' / 0 = not stated. All empty with a quote = the client knows nothing more (the item still closes).",
};

/**
 * The formless capital declaration planner's fixed list: the declaration of
 * capital's list (capitalTools.ts `CAPITAL_TOOLS`) — the same fifteen tools,
 * names, order and parameters — where a tool of FORMLESS_OWN_DESCRIPTIONS
 * carries the type's own description. Every other entry is the declaration of
 * capital's tool object itself, so a change of it reaches both types.
 */
export const FORMLESS_TOOLS: readonly DecisionTool[] = CAPITAL_TOOLS.map((tool) => {
  const own = FORMLESS_OWN_DESCRIPTIONS[sharedNameOf(tool)];
  return own === undefined ? tool : { ...tool, description: inCapitalToolNames(own) };
});
