import type { CollectorProfile } from '../shared/collectorProfileTypes.js';
import { joinPromptSections } from '../shared/promptFile.js';
import { MAX_TOOL_TURNS } from '../../llm/toolLoop.js';
import { DECLARATION_OF_CAPITAL } from '../declarationOfCapital/agentType.js';
import { CAPITAL_DOCUMENT_CATALOG } from '../declarationOfCapital/catalog.js';
import { CAPITAL_DATE_RULE, YEAR_CONTEXT } from '../declarationOfCapital/yearContext.js';
import { CAPITAL_DECLARATION_FORMLESS } from './agentType.js';
import { FORMLESS_OWN_BLOCKS, FORMLESS_PROMPT_SECTIONS } from './prompt/index.js';
import { FORMLESS_TOOLS } from './tools.js';

/**
 * The collector profile of the formless capital declaration agent (openspec
 * `capital-declaration-formless`). It is the declaration of capital's profile
 * with three differences: no form settles the list (`intake: 'conversation'`),
 * the instructions are its own (prompt/index.ts), and its first message is its
 * own intro template. The catalog is the same object as the declaration of
 * capital's, and the tool list is that type's list (tools.ts), so a document
 * rule or a tool exists once. A text of the declaration of capital that names
 * the questionnaire is not shared: the type words it itself (the input-safety
 * rule, a tool description, the source of the marital status, what the text
 * screen reads).
 */
export const FORMLESS_PROFILE: CollectorProfile = {
  agentType: CAPITAL_DECLARATION_FORMLESS,
  catalog: CAPITAL_DOCUMENT_CATALOG,
  promptSections: FORMLESS_PROMPT_SECTIONS,
  promptTemplate: joinPromptSections(FORMLESS_PROMPT_SECTIONS),
  ownBlocks: FORMLESS_OWN_BLOCKS,
  tools: FORMLESS_TOOLS,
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
  // No questionnaire: the kickoff reads the marital status from the CRM card only (crmIdentity.ts).
  maritalStatusSourceEn: 'CRM card',
  // The text screen of this type reads chat messages only: no form answers are ever screened for it.
  screenTypedContentHe: "הודעת צ'אט",
  features: { documentFetch: true, companyClarification: true, chatStatedFacts: true },
  fetchTypeKey: (capitalTypeKey) => capitalTypeKey,
};
