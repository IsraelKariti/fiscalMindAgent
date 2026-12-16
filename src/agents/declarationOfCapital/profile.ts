import type { CollectorProfile } from '../shared/collectorProfileTypes.js';
import { joinPromptSections } from '../shared/promptFile.js';
import { DECLARATION_OF_CAPITAL } from './agentType.js';
import { CAPITAL_DOCUMENT_CATALOG } from './catalog.js';
import { DECISION_TOOLS } from './decisionTools.js';
import { CAPITAL_PROMPT_SECTIONS } from './prompt/index.js';
import { CAPITAL_DATE_RULE, YEAR_CONTEXT } from './yearContext.js';

/**
 * The collector profile of the declaration of capital (openspec
 * `annual-report-agent`): today's catalog, prompt, tool list and wording,
 * unchanged. tests/capitalPins.test.ts pins the prompt and the tool list.
 */
export const CAPITAL_PROFILE: CollectorProfile = {
  agentType: DECLARATION_OF_CAPITAL,
  catalog: CAPITAL_DOCUMENT_CATALOG,
  promptSections: CAPITAL_PROMPT_SECTIONS,
  promptTemplate: joinPromptSections(CAPITAL_PROMPT_SECTIONS),
  tools: DECISION_TOOLS,
  intake: 'form',
  followUps: 'planner',
  questions: [],
  forWorkHe: () => 'להצהרת ההון',
  yearContextHe: YEAR_CONTEXT,
  dateRuleHe: CAPITAL_DATE_RULE,
  features: { documentFetch: true, companyClarification: true, chatStatedFacts: true },
  fetchTypeKey: (capitalTypeKey) => capitalTypeKey,
};
