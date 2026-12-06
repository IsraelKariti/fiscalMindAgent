import { collectorAgentDefinition } from './collectorAgent.js';
import { CAPITAL_PROFILE } from './profile.js';

/**
 * The declaration-of-capital collector — the platform's only agent: converses
 * with clients over WhatsApp to collect the documents a הצהרת הון needs as of
 * the 31.12.{{tax_year}} valuation date (client_documents, seeded from the
 * catalog and resolved by the intake interview), with LLM-scheduled
 * follow-ups and per-document verification; the goal completes when the list is settled.
 */
export const declarationOfCapitalAgent = collectorAgentDefinition(CAPITAL_PROFILE);
