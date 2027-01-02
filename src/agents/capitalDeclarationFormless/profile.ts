import type { CollectorProfile } from '../shared/collectorProfileTypes.js';
import { joinPromptSections } from '../shared/promptFile.js';
import { MAX_TOOL_TURNS } from '../../llm/toolLoop.js';
import { DECLARATION_OF_CAPITAL } from '../declarationOfCapital/agentType.js';
import { CAPITAL_DOCUMENT_CATALOG } from '../declarationOfCapital/catalog.js';
import { CAPITAL_TOOLS } from '../declarationOfCapital/capitalTools.js';
import { CAPITAL_DATE_RULE, YEAR_CONTEXT } from '../declarationOfCapital/yearContext.js';
import { CAPITAL_DECLARATION_FORMLESS } from './agentType.js';
import { FORMLESS_PROMPT_SECTIONS } from './prompt/index.js';

/**
 * The collector profile of the formless capital declaration agent (openspec
 * `capital-declaration-formless`). It is the declaration of capital's profile
 * with three differences: no form settles the list (`intake: 'conversation'`),
 * the instructions are its own (prompt/index.ts), and its first message is its
 * own intro template. The catalog and the tool list are the same objects as the
 * declaration of capital's, so a document rule or a tool exists once.
 */
export const FORMLESS_PROFILE: CollectorProfile = {
  agentType: CAPITAL_DECLARATION_FORMLESS,
  catalog: CAPITAL_DOCUMENT_CATALOG,
  promptSections: FORMLESS_PROMPT_SECTIONS,
  promptTemplate: joinPromptSections(FORMLESS_PROMPT_SECTIONS),
  tools: CAPITAL_TOOLS,
  stepRunner: 'grouped',
  maxSteps: MAX_TOOL_TURNS,
  intake: 'conversation',
  work: 'capital_declaration',
  // The later-contact text and the handoff text name only the capital declaration, so they are the declaration of capital's (openspec `whatsapp-templates`).
  templatesFrom: { agentType: DECLARATION_OF_CAPITAL, purposes: ['reopen', 'handoff'] },
  followUps: 'planner',
  questions: [],
  forWorkHe: () => 'להצהרת ההון',
  yearContextHe: YEAR_CONTEXT,
  dateRuleHe: CAPITAL_DATE_RULE,
  features: { documentFetch: true, companyClarification: true, chatStatedFacts: true },
  fetchTypeKey: (capitalTypeKey) => capitalTypeKey,
};
