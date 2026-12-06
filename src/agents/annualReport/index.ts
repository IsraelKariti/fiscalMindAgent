import { collectorAgentDefinition } from '../declarationOfCapital/collectorAgent.js';
import { ANNUAL_REPORT_PROFILE } from './profile.js';

/**
 * The annual report collector (openspec `annual-report-agent`): the same
 * engine as the declaration of capital, with its own catalog, placeholder
 * prompt, tool list and intake questions asked in the chat instead of a
 * questionnaire filled beforehand. The id is the one the agent's first
 * version had (retired by migration 041, cleared by migration 094).
 */
export const annualReportAgent = collectorAgentDefinition(ANNUAL_REPORT_PROFILE);
