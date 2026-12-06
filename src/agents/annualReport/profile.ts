import type { CollectorProfile } from '../shared/collectorProfileTypes.js';
import { loadPrompt } from '../shared/promptFile.js';
import { ANNUAL_REPORT_TOOLS } from '../declarationOfCapital/decisionTools.js';
import { ANNUAL_REPORT } from './agentType.js';
import { ANNUAL_REPORT_DOCUMENT_CATALOG } from './catalog.js';
import { ANNUAL_REPORT_QUESTIONS } from './questions.js';

/** The annual report type a downloaded document belongs to, by the capital-declaration type a fetch provider names. */
const FETCH_TYPE_KEYS: Record<string, string> = {
  pension_provident: 'ar_pension_provident',
  study_fund: 'ar_study_fund',
};

/**
 * The collector profile of the annual report agent (openspec
 * `annual-report-agent`): its own catalog, placeholder prompt, tool list and
 * intake questions; website downloads and company clarification on, the
 * chat-stated facts (cost, vehicle) off.
 */
export const ANNUAL_REPORT_PROFILE: CollectorProfile = {
  agentType: ANNUAL_REPORT,
  catalog: ANNUAL_REPORT_DOCUMENT_CATALOG,
  promptTemplate: loadPrompt(new URL('./prompt.md', import.meta.url)),
  tools: ANNUAL_REPORT_TOOLS,
  intake: 'questions',
  questions: ANNUAL_REPORT_QUESTIONS,
  forWorkHe: (taxYear) => `לדוח השנתי לשנת ${taxYear}`,
  yearContextHe:
    'המסמכים נאספים עבור הדוח השנתי למס הכנסה לשנת המס {{tax_year}}. אם המסמך הוא מסמך שנתי (כמו טופס 106, טופס 867 או דוח שנתי של קופה או קרן) והוא מתייחס במפורש לשנת מס אחרת - אל תקבע התאמה (matched_document_id: null). מסמכים שאינם תלויי-שנה אינם מושפעים מכך.',
  dateRuleHe: 'מסמך שנתי: חייב להתייחס לשנת המס {{tax_year}}',
  features: { documentFetch: true, companyClarification: true, chatStatedFacts: false },
  fetchTypeKey: (capitalTypeKey) => FETCH_TYPE_KEYS[capitalTypeKey] ?? capitalTypeKey,
};
