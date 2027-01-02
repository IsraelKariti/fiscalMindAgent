import type { CollectorProfile } from '../shared/collectorProfileTypes.js';
import { joinPromptSections } from '../shared/promptFile.js';
import { ANNUAL_REPORT_TOOLS } from './tools/index.js';
import { ANNUAL_REPORT } from './agentType.js';
import { ANNUAL_REPORT_DOCUMENT_CATALOG } from './catalog.js';
import { ANNUAL_REPORT_OWN_BLOCKS, ANNUAL_REPORT_PROMPT_SECTIONS } from './prompt/index.js';
import { ANNUAL_REPORT_QUESTIONS } from './questions.js';

/** The annual report type a downloaded document belongs to, by the capital-declaration type a fetch provider names. */
const FETCH_TYPE_KEYS: Record<string, string> = {
  pension_provident: 'ar_pension_provident',
  study_fund: 'ar_study_fund',
};

/**
 * The collector profile of the annual report agent (openspec
 * `annual-report-agent`): its own catalog, prompt, tool list and
 * intake questions; website downloads and company clarification on, the
 * chat-stated facts (cost, vehicle) off.
 */
export const ANNUAL_REPORT_PROFILE: CollectorProfile = {
  agentType: ANNUAL_REPORT,
  catalog: ANNUAL_REPORT_DOCUMENT_CATALOG,
  promptSections: ANNUAL_REPORT_PROMPT_SECTIONS,
  promptTemplate: joinPromptSections(ANNUAL_REPORT_PROMPT_SECTIONS),
  ownBlocks: ANNUAL_REPORT_OWN_BLOCKS,
  tools: ANNUAL_REPORT_TOOLS,
  stepRunner: 'standalone',
  // One call per step is normal, so a run needs room for every question (21), every document type (26) and some steps for files, corrections and the message (tests/annualReportTools.test.ts).
  maxSteps: 60,
  intake: 'questions',
  work: 'annual_report',
  followUps: { everyDays: 7 },
  questions: ANNUAL_REPORT_QUESTIONS,
  forWorkHe: (taxYear) => `לדוח השנתי לשנת ${taxYear}`,
  yearContextHe:
    'המסמכים נאספים עבור הדוח השנתי למס הכנסה לשנת המס {{tax_year}}. אם המסמך הוא מסמך שנתי (כמו טופס 106, טופס 867 או דוח שנתי של קופה או קרן) והוא מתייחס במפורש לשנת מס אחרת - אל תקבע התאמה (matched_document_id: null). מסמכים שאינם תלויי-שנה אינם מושפעים מכך.',
  dateRuleHe: 'מסמך שנתי: חייב להתייחס לשנת המס {{tax_year}}',
  features: { documentFetch: true, companyClarification: true, chatStatedFacts: false },
  fetchTypeKey: (capitalTypeKey) => FETCH_TYPE_KEYS[capitalTypeKey] ?? capitalTypeKey,
};
