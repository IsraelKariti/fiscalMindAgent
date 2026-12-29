// The drawn permissions of the agent types tab and of the page of one agent
// type (openspec `visual-permissions`, task 4.3). See ../drawnPermissions.ts.
import type { DrawnPermission } from './types.js';

const CAPITAL = '#/agents/declaration_of_capital';
const ANNUAL = '#/agents/annual_report_assistant';

export const AGENT_TYPES_DRAWN: Record<string, DrawnPermission> = {
  'screen.agent_types': { hash: '#/agents' },
  'agent_types.models': { hash: `${CAPITAL}/models` },
  'agent_types.judge_mode': { hash: `${CAPITAL}/judge` },
  // Only the annual report agent sends questions as WhatsApp forms: the other agent type has no forms tab.
  'agent_types.forms': { hash: `${ANNUAL}/forms` },
};
