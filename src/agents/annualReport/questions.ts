import type { IntakeQuestion } from '../shared/collectorProfileTypes.js';

/**
 * PLACEHOLDER intake questions of the annual report agent (openspec
 * `intake-questions`): the agent asks them in the chat and records each
 * answer with `record_answer`. The office's real question list replaces this
 * content in a later change. Keys are persisted
 * (client_answers.question_key) — frozen once shipped.
 *
 * `decides` names the catalog types (annualReport/catalog.ts) the answer
 * settles: the agent then calls `set_required` / `add_instance` for them.
 */
export const ANNUAL_REPORT_QUESTIONS: readonly IntakeQuestion[] = [
  {
    key: 'employment',
    textHe: 'האם עבדת כשכיר/ה במהלך שנת {{tax_year}}, ואצל אילו מעסיקים?',
    decides: ['ar_form_106'],
  },
  {
    key: 'self_employed',
    textHe: 'האם היו לך בשנת {{tax_year}} הכנסות מעסק או מעבודה כעצמאי/ת?',
    decides: [],
  },
  {
    key: 'rental_income',
    textHe: 'האם היו לך בשנת {{tax_year}} הכנסות משכר דירה (מגורים או מסחרי)?',
    decides: ['ar_rental_contract'],
  },
  {
    key: 'securities',
    textHe: 'האם היה לך בשנת {{tax_year}} תיק ניירות ערך, או הכנסות מריבית או מדיבידנד?',
    decides: ['ar_form_867'],
  },
  {
    key: 'savings_deposits',
    textHe: 'האם הפקדת בשנת {{tax_year}} לקרן פנסיה, לקופת גמל או לקרן השתלמות, ובאילו חברות?',
    decides: ['ar_pension_provident', 'ar_study_fund'],
  },
  {
    key: 'donations',
    textHe: 'האם תרמת בשנת {{tax_year}} למוסדות מוכרים (סעיף 46)?',
    decides: ['ar_donation_receipts'],
  },
  {
    key: 'family_change',
    textHe: 'האם היה בשנת {{tax_year}} שינוי במצב המשפחתי (נישואין, גירושין, לידת ילד)?',
    decides: [],
  },
];

/** The questions with {{tax_year}} rendered — what the client is asked and what the answers tab shows. */
export function renderQuestions(questions: readonly IntakeQuestion[], taxYear: number): { key: string; text: string; decides: readonly string[] }[] {
  const year = String(taxYear);
  return questions.map((q) => ({ key: q.key, text: q.textHe.replaceAll('{{tax_year}}', year), decides: q.decides }));
}
