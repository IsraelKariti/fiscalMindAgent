import type { IntakeOption, IntakeQuestion } from '../shared/collectorProfileTypes.js';

/**
 * The questionnaire of the annual report agent (openspec `intake-questions`):
 * the office's fixed list, in its wording and its order. Code sends one
 * question per message (openspec `questionnaire-conversation`); the rules that
 * read the list are in questionnaire.ts. Keys and option ids are persisted
 * (client_answers.question_key / option_ids) and travel inside every tap —
 * frozen once shipped. The retired keys are in RETIRED_QUESTION_KEYS and must
 * never be used again.
 *
 * Where the list differs from the office's (owner, 2026-12-20): work, a
 * pension, a business, deposits as self-employed, life insurance, securities
 * and grants are each asked about the client and then, of a married client,
 * about the spouse, directly after; rent, income from abroad, a sale of an
 * asset, tax credits and other income are one question for both, with a second
 * text for a client who is not married; and a yes-or-no question opens with
 * "האם".
 */

const YES_NO: readonly IntakeOption[] = [
  { id: 'yes', labelHe: 'כן' },
  { id: 'no', labelHe: 'לא' },
];

const NI_BENEFITS: readonly IntakeOption[] = [
  { id: 'reserve_duty', labelHe: 'מילואים' },
  { id: 'work_injury', labelHe: 'פגיעה בעבודה' },
  { id: 'maternity', labelHe: 'דמי לידה' },
  { id: 'unemployment', labelHe: 'דמי אבטלה' },
  { id: 'none', labelHe: 'לא קיבלתי', none: true },
];

const GRANTS: readonly IntakeOption[] = [
  { id: 'roaring_lion', labelHe: 'מענק שאגת הארי' },
  { id: 'reservists_aid', labelHe: 'מענק סיוע לאנשי מילואים' },
  { id: 'none', labelHe: 'לא קיבלתי', none: true },
];

/** The deposits options; `noneHe` = the "nothing" option, worded for the person asked about. */
const depositsOptions = (noneHe: string): readonly IntakeOption[] => [
  { id: 'pension', labelHe: 'קרן פנסיה' },
  { id: 'study_fund', labelHe: 'קרן השתלמות' },
  { id: 'both', labelHe: 'גם פנסיה וגם השתלמות' },
  { id: 'none', labelHe: noneHe, none: true },
];

const MARRIED = { key: 'marital_status', options: ['married'] };
const yesTo = (key: string) => ({ key, options: ['yes'] });

/**
 * Which answers call for a document type (openspec `intake-questions`,
 * "Documents are decided from the answers"): question key -> the options that
 * may mean such a document. When none of them was chosen, code marks the type
 * as not required at the approval of the summary.
 */
export const TYPE_WANTED_BY: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  ar_form_106: { worked_as_employee: ['yes'], spouse_worked_as_employee: ['yes'] },
  ar_pension_106: { received_pension: ['yes'], spouse_received_pension: ['yes'] },
  ar_business_books: { own_business: ['yes'], spouse_own_business: ['yes'] },
  ar_withholding_857: { own_business: ['yes'], spouse_own_business: ['yes'] },
  ar_ni_payments: { own_business: ['yes'], spouse_own_business: ['yes'] },
  ar_pension_provident: { self_employed_deposits: ['pension', 'both'], spouse_self_employed_deposits: ['pension', 'both'] },
  ar_study_fund: { self_employed_deposits: ['study_fund', 'both'], spouse_self_employed_deposits: ['study_fund', 'both'] },
  ar_ni_benefits: {
    ni_benefits: ['reserve_duty', 'work_injury', 'maternity', 'unemployment'],
    spouse_ni_benefits: ['reserve_duty', 'work_injury', 'maternity', 'unemployment'],
  },
  ar_life_insurance: { private_life_insurance: ['yes'], spouse_private_life_insurance: ['yes'] },
  ar_rental_contract: { rent_income: ['yes'] },
  ar_form_867: { securities_investments: ['yes'], spouse_securities_investments: ['yes'] },
  ar_foreign_broker_report: { securities_investments: ['yes'], spouse_securities_investments: ['yes'], income_abroad: ['yes'] },
  ar_foreign_income: { income_abroad: ['yes'] },
  ar_betterment_tax: { asset_sale: ['yes'] },
  ar_asset_sale: { asset_sale: ['yes'] },
  ar_donation_receipts: { tax_credits: ['donations'] },
  ar_family_status: { tax_credits: ['child_birth', 'alimony'] },
  ar_credit_points: { tax_credits: ['single_parent', 'qualifying_settlement', 'degree', 'discharged_soldier', 'other'] },
  ar_disability_care: { tax_credits: ['child_disability', 'disability_9_5'] },
  ar_crypto_report: { other_income: ['yes'] },
  ar_company_owner: { other_income: ['yes'] },
};

/** The types the office's list does not ask about (owner's decision, 2026-12-16): not required, unless the client mentions such a case. */
export const TYPES_NOT_ASKED: readonly string[] = ['ar_form_161', 'ar_fund_withdrawal', 'ar_equity_compensation', 'ar_bank_account'];

const LIST: readonly Omit<IntakeQuestion, 'decides'>[] = [
  {
    key: 'marital_status',
    textHe: 'מה היה המצב המשפחתי שלך בסוף שנת המס {{tax_year}}?',
    topicHe: 'מצב משפחתי',
    kind: 'one',
    options: [
      { id: 'married', labelHe: 'נשוי/אה' },
      { id: 'single', labelHe: 'רווק/ה' },
      { id: 'divorced', labelHe: 'גרוש/ה' },
      { id: 'widowed', labelHe: 'אלמן/ה' },
    ],
  },
  {
    key: 'worked_as_employee',
    textHe: 'האם עבדת כשכיר/ה?',
    topicHe: 'עבודה כשכיר/ה',
    kind: 'one',
    options: YES_NO,
  },
  {
    key: 'spouse_worked_as_employee',
    textHe: 'האם בן/ת הזוג עבד/ה כשכיר/ה?',
    topicHe: 'עבודה כשכיר/ה של בן/ת הזוג',
    kind: 'one',
    options: YES_NO,
    dueWhen: MARRIED,
  },
  {
    key: 'received_pension',
    textHe: 'האם קיבלת קצבת פנסיה?',
    topicHe: 'קצבת פנסיה',
    kind: 'one',
    options: YES_NO,
  },
  {
    key: 'spouse_received_pension',
    textHe: 'האם בן/ת הזוג קיבל/ה קצבת פנסיה?',
    topicHe: 'קצבת פנסיה של בן/ת הזוג',
    kind: 'one',
    options: YES_NO,
    dueWhen: MARRIED,
  },
  {
    key: 'own_business',
    textHe: 'האם היה לך עסק עצמאי (עוסק פטור או מורשה) או חלק בשותפות?',
    topicHe: 'עסק עצמאי או שותפות',
    kind: 'one',
    options: YES_NO,
  },
  {
    key: 'spouse_own_business',
    textHe: 'האם לבן/ת הזוג היה עסק עצמאי (עוסק פטור או מורשה) או חלק בשותפות?',
    topicHe: 'עסק עצמאי או שותפות של בן/ת הזוג',
    kind: 'one',
    options: YES_NO,
    dueWhen: MARRIED,
  },
  {
    key: 'self_employed_deposits',
    textHe: 'האם הפקדת *כעצמאי/ת* לקרן פנסיה או לקרן השתלמות, בגין שנת המס {{tax_year}}?',
    topicHe: 'הפקדות כעצמאי/ת',
    kind: 'one',
    options: depositsOptions('לא הפקדתי'),
    dueWhen: yesTo('own_business'),
  },
  {
    key: 'spouse_self_employed_deposits',
    textHe: 'האם בן/ת הזוג הפקיד/ה *כעצמאי/ת* לקרן פנסיה או לקרן השתלמות, בגין שנת המס {{tax_year}}?',
    topicHe: 'הפקדות כעצמאי/ת של בן/ת הזוג',
    kind: 'one',
    options: depositsOptions('לא הפקיד/ה'),
    dueWhen: yesTo('spouse_own_business'),
  },
  {
    key: 'ni_benefits',
    textHe: 'האם קיבלת גמלה מביטוח לאומי?',
    topicHe: 'גמלאות מביטוח לאומי',
    kind: 'several',
    options: NI_BENEFITS,
    formKey: 'ni_benefits',
  },
  {
    key: 'spouse_ni_benefits',
    textHe: 'האם בן/ת הזוג קיבל/ה גמלה מביטוח לאומי?',
    topicHe: 'גמלאות מביטוח לאומי של בן/ת הזוג',
    kind: 'several',
    options: NI_BENEFITS,
    dueWhen: MARRIED,
    formKey: 'ni_benefits',
  },
  {
    key: 'private_life_insurance',
    textHe: 'האם הפקדת באופן פרטי לביטוח חיים (כולל ביטוח חיים למשכנתא)?',
    topicHe: 'ביטוח חיים פרטי',
    kind: 'one',
    options: YES_NO,
  },
  {
    key: 'spouse_private_life_insurance',
    textHe: 'האם בן/ת הזוג הפקיד/ה באופן פרטי לביטוח חיים (כולל ביטוח חיים למשכנתא)?',
    topicHe: 'ביטוח חיים פרטי של בן/ת הזוג',
    kind: 'one',
    options: YES_NO,
    dueWhen: MARRIED,
  },
  {
    key: 'rent_income',
    textHe: 'האם היו לך או לבן/ת הזוג הכנסות משכר דירה?',
    textAloneHe: 'האם היו לך הכנסות משכר דירה?',
    topicHe: 'הכנסות משכר דירה',
    kind: 'one',
    options: YES_NO,
  },
  {
    key: 'rented_apartments',
    textHe: 'כמה דירות השכרתם?',
    textAloneHe: 'כמה דירות השכרת?',
    topicHe: 'מספר הדירות שהושכרו',
    kind: 'one',
    options: [
      { id: 'one', labelHe: '1' },
      { id: 'two', labelHe: '2' },
      { id: 'three', labelHe: '3' },
      { id: 'four_or_more', labelHe: '4 ומעלה' },
    ],
    dueWhen: yesTo('rent_income'),
  },
  {
    key: 'lives_in_rent',
    textHe: 'האם אתם גרים בעצמכם בשכירות במקביל?',
    textAloneHe: 'האם את/ה גר/ה בעצמך בשכירות במקביל?',
    topicHe: 'מגורים בשכירות במקביל',
    kind: 'one',
    options: YES_NO,
    dueWhen: yesTo('rent_income'),
  },
  {
    key: 'securities_investments',
    textHe: 'האם היו לך השקעות בניירות ערך?',
    topicHe: 'השקעות בניירות ערך',
    kind: 'one',
    options: YES_NO,
  },
  {
    key: 'spouse_securities_investments',
    textHe: 'האם לבן/ת הזוג היו השקעות בניירות ערך?',
    topicHe: 'השקעות בניירות ערך של בן/ת הזוג',
    kind: 'one',
    options: YES_NO,
    dueWhen: MARRIED,
  },
  {
    key: 'income_abroad',
    textHe: 'האם היו לך או לבן/ת הזוג הכנסות מחו"ל? למשל שכירות, רווח הון או LLC',
    textAloneHe: 'האם היו לך הכנסות מחו"ל? למשל שכירות, רווח הון או LLC',
    topicHe: 'הכנסות מחו"ל',
    kind: 'one',
    options: YES_NO,
  },
  {
    key: 'asset_sale',
    textHe: 'האם את/ה או בן/ת הזוג מכרתם דירה, מניות בחברה פרטית או נכס אחר?',
    textAloneHe: 'האם מכרת דירה, מניות בחברה פרטית או נכס אחר?',
    topicHe: 'מכירת דירה, מניות או נכס אחר',
    kind: 'one',
    options: YES_NO,
  },
  {
    key: 'tax_credits',
    textHe: 'האם יש לך או לבן/ת הזוג זכאות לאחד מהזיכויים הבאים?',
    textAloneHe: 'האם יש לך זכאות לאחד מהזיכויים הבאים?',
    topicHe: 'זיכויים',
    kind: 'several',
    options: [
      { id: 'donations', labelHe: 'תרומות' },
      { id: 'single_parent', labelHe: 'הורה יחיד' },
      { id: 'child_disability', labelHe: 'ילד עם מוגבלות' },
      { id: 'child_birth', labelHe: 'לידת ילד נוסף' },
      { id: 'alimony', labelHe: 'משלם/ת מזונות' },
      { id: 'qualifying_settlement', labelHe: 'ישוב מזכה' },
      { id: 'degree', labelHe: 'סיום תואר' },
      { id: 'discharged_soldier', labelHe: 'חייל/ת משוחרר/ת' },
      { id: 'disability_9_5', labelHe: 'נכות לפי סעיף 9(5)' },
      { id: 'other', labelHe: 'אחר' },
      { id: 'none', labelHe: 'אין זכאות לאף אחד', none: true },
    ],
    formKey: 'tax_credits',
  },
  {
    key: 'tax_credits_other',
    textHe: 'לאיזה זיכוי אחר? ספר/י לי בקצרה.',
    topicHe: 'זיכוי אחר',
    kind: 'text',
    options: [],
    dueWhen: { key: 'tax_credits', options: ['other'] },
  },
  {
    key: 'grants',
    textHe: 'האם קיבלת מענק שאגת הארי או מענק סיוע לאנשי מילואים?',
    topicHe: 'מענקים',
    kind: 'several',
    options: GRANTS,
    formKey: 'grants',
  },
  {
    // The same options and the same form as the client's question, so no second form is registered.
    key: 'spouse_grants',
    textHe: 'האם בן/ת הזוג קיבל/ה מענק שאגת הארי או מענק סיוע לאנשי מילואים?',
    topicHe: 'מענקים של בן/ת הזוג',
    kind: 'several',
    options: GRANTS,
    dueWhen: MARRIED,
    formKey: 'grants',
  },
  {
    key: 'other_income',
    textHe: 'האם היו לך או לבן/ת הזוג עוד הכנסות שלא שאלנו עליהן? למשל ממטבעות דיגיטליים, דיבידנד מחברה פרטית, תמלוגים או זכייה',
    textAloneHe: 'האם היו לך עוד הכנסות שלא שאלנו עליהן? למשל ממטבעות דיגיטליים, דיבידנד מחברה פרטית, תמלוגים או זכייה',
    topicHe: 'הכנסות נוספות',
    kind: 'one',
    options: YES_NO,
  },
  {
    key: 'other_income_details',
    textHe: 'ספר/י לי בקצרה אילו הכנסות.',
    topicHe: 'פירוט ההכנסות הנוספות',
    kind: 'text',
    options: [],
    dueWhen: yesTo('other_income'),
  },
  {
    key: 'note_to_advisor',
    textHe: 'האם יש עוד משהו שחשוב שיועצת המס שלך תדע?',
    topicHe: 'הערה ליועצת המס',
    kind: 'one',
    options: YES_NO,
  },
  {
    key: 'note_to_advisor_details',
    textHe: 'ספר/י לי בקצרה, ואעביר את זה ליועצת המס.',
    topicHe: 'תוכן ההערה',
    kind: 'text',
    options: [],
    dueWhen: yesTo('note_to_advisor'),
  },
];

export const ANNUAL_REPORT_QUESTIONS: readonly IntakeQuestion[] = LIST.map((q) => ({
  ...q,
  decides: Object.entries(TYPE_WANTED_BY).flatMap(([type, wantedBy]) => (q.key in wantedBy ? [type] : [])),
}));

/**
 * The topics the answers PDF groups the questions under (openspec
 * `questionnaire-pdf`). Every question has exactly one, and the topics keep the
 * order of the list, so the file reads in the order the client was asked.
 */
export const QUESTION_TOPICS: readonly { titleHe: string; keys: readonly string[] }[] = [
  { titleHe: 'מצב משפחתי, עבודה ופנסיה', keys: ['marital_status', 'worked_as_employee', 'spouse_worked_as_employee', 'received_pension', 'spouse_received_pension'] },
  { titleHe: 'עסק עצמאי', keys: ['own_business', 'spouse_own_business', 'self_employed_deposits', 'spouse_self_employed_deposits'] },
  { titleHe: 'ביטוח לאומי וביטוח חיים', keys: ['ni_benefits', 'spouse_ni_benefits', 'private_life_insurance', 'spouse_private_life_insurance'] },
  { titleHe: 'שכר דירה', keys: ['rent_income', 'rented_apartments', 'lives_in_rent'] },
  { titleHe: 'השקעות, חו"ל ומכירת נכסים', keys: ['securities_investments', 'spouse_securities_investments', 'income_abroad', 'asset_sale'] },
  { titleHe: 'זיכויים ומענקים', keys: ['tax_credits', 'tax_credits_other', 'grants', 'spouse_grants'] },
  { titleHe: 'הכנסות נוספות והערות', keys: ['other_income', 'other_income_details', 'note_to_advisor', 'note_to_advisor_details'] },
];

/**
 * The question keys that left the list: the list before 2026-12-16, and the two
 * combined work-or-pension questions that were split on 2026-12-20. Their
 * answers are still stored and count nowhere: never use one again.
 */
export const RETIRED_QUESTION_KEYS: readonly string[] = [
  'family_change',
  'employment',
  'retirement',
  'pension_income',
  'national_insurance',
  'self_employed',
  'rental_income',
  'securities',
  'asset_sales',
  'abroad',
  'savings_deposits',
  'insurance_premiums',
  'donations',
  'credit_points',
  'disability_care',
  'company_owner',
  'bank_account',
  'employee_or_pension',
  'spouse_employee_or_pension',
];
