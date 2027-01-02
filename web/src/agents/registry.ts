import { annualReportUI } from './annualReport';
import { capitalDeclarationFormlessUI } from './capitalDeclarationFormless';
import { declarationOfCapitalUI } from './declarationOfCapital';
import type { AgentGroupStringKey } from './groups';
import type { AgentTypeUI, MessageStringKey } from './types';

// The names of the groups and of the flavours (groups.ts) are plain strings of the screens: a key that is none fails here.
const groupKeysAreStrings: AgentGroupStringKey extends MessageStringKey ? true : never = true;
void groupKeysAreStrings;

const registry: Record<string, AgentTypeUI> = {
  [declarationOfCapitalUI.agentType]: declarationOfCapitalUI,
  [annualReportUI.agentType]: annualReportUI,
  [capitalDeclarationFormlessUI.agentType]: capitalDeclarationFormlessUI,
};

/** Unknown types fall back to the declaration-of-capital collector. */
export function getAgentUI(agentType: string): AgentTypeUI {
  return registry[agentType] ?? declarationOfCapitalUI;
}

/** Non-throwing, no-fallback lookup — for labeling historical data (e.g. usage rows) that may reference retired agent types. */
export function getAgentUIIfKnown(agentType: string): AgentTypeUI | undefined {
  return registry[agentType];
}

/** Every registered agent type (registry insertion order). */
export function getAllAgentUIs(): AgentTypeUI[] {
  return Object.values(registry);
}
