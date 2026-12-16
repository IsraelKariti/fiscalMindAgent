import type { IntakeQuestion } from '../shared/collectorProfileTypes.js';

/**
 * The intake questions of the annual report agent (openspec
 * `intake-questions`): the agent asks them in the chat and records each
 * answer with `record_client_answer_to_intake_question`. The list follows the structure of Form 1301
 * (research: docs/annual-report-documents.html, tax year 2025). Keys are
 * persisted (client_answers.question_key) — frozen once shipped.
 *
 * `decides` names the catalog types (annualReport/catalog.ts) the answer
 * settles, and nextStep.ts names the ones still open once the answer is recorded.
 * Every type except `ar_other` is decided by exactly one question
 * (tests/collectorProfile.test.ts), so a "no" settles all its types at once.
 *
 * Every question covers the client and the spouse. No text holds a money
 * threshold: thresholds change every year and the accountant applies them.
 */
export const ANNUAL_REPORT_QUESTIONS: readonly IntakeQuestion[] = [
  {
    key: 'family_change',
    textHe:
      'מה המצב המשפחתי שלך (רווק/ה, נשוי/אה, גרוש/ה, אלמן/ה), האם יש ילדים, והאם היה בשנת {{tax_year}} שינוי במצב המשפחתי (נישואין, גירושין, פרידה, לידת ילד)?',
    decides: ['ar_family_status'],
  },
  {
    key: 'employment',
    textHe:
      'האם את/ה או בן/בת הזוג עבדתם כשכירים במהלך שנת {{tax_year}}, ואצל אילו מעסיקים (גם לתקופה קצרה)? והאם מימשתם בשנה זו אופציות, מניות או RSU שקיבלתם ממעסיק?',
    decides: ['ar_form_106', 'ar_equity_compensation'],
  },
  {
    key: 'retirement',
    textHe:
      'האם את/ה או בן/בת הזוג סיימתם עבודה בשנת {{tax_year}} וקיבלתם פיצויים או מענק פרישה, או משכתם בשנה זו כספים מקופת גמל, מקרן פנסיה או מקרן השתלמות?',
    decides: ['ar_form_161', 'ar_fund_withdrawal'],
  },
  {
    key: 'pension_income',
    textHe: 'האם את/ה או בן/בת הזוג קיבלתם בשנת {{tax_year}} קצבה או פנסיה חודשית, ומאילו גופים (מעסיק לשעבר, קרן פנסיה, חברת ביטוח)?',
    decides: ['ar_pension_106'],
  },
  {
    key: 'national_insurance',
    textHe:
      'האם את/ה או בן/בת הזוג קיבלתם בשנת {{tax_year}} תשלום מביטוח לאומי - דמי לידה, דמי אבטלה, תגמולי מילואים ששולמו ישירות אליכם, דמי פגיעה בעבודה, או קצבה (זקנה, שאירים, נכות)?',
    decides: ['ar_ni_benefits'],
  },
  {
    key: 'self_employed',
    textHe:
      'האם היו לך או לבן/בת הזוג בשנת {{tax_year}} הכנסות מעסק או מעבודה כעצמאי/ת? אם כן - מי מנהל את הנהלת החשבונות של העסק (המשרד שלנו או גורם אחר), והאם לקוחות של העסק ניכו מס במקור מהתשלומים?',
    decides: ['ar_business_books', 'ar_withholding_857', 'ar_ni_payments'],
  },
  {
    key: 'rental_income',
    textHe: 'האם היו לך או לבן/בת הזוג בשנת {{tax_year}} הכנסות משכר דירה (מגורים או מסחרי, בארץ או בחו"ל), ומכמה נכסים?',
    decides: ['ar_rental_contract'],
  },
  {
    key: 'securities',
    textHe:
      'האם היה לך או לבן/בת הזוג בשנת {{tax_year}} תיק ניירות ערך, פיקדון או תוכנית חיסכון - באילו בנקים ובתי השקעות? והאם יש חשבון מסחר אצל ברוקר בחו"ל?',
    decides: ['ar_form_867', 'ar_foreign_broker_report'],
  },
  {
    key: 'asset_sales',
    textHe:
      'האם את/ה או בן/בת הזוג מכרתם בשנת {{tax_year}} דירה או נכס מקרקעין אחר, מניות בחברה פרטית, מטבעות דיגיטליים (כולל המרה ממטבע למטבע) או נכס אחר?',
    decides: ['ar_betterment_tax', 'ar_asset_sale', 'ar_crypto_report'],
  },
  {
    key: 'abroad',
    textHe:
      'האם היו לך או לבן/בת הזוג בשנת {{tax_year}} הכנסות מחוץ לישראל (עבודה, עסק, ריבית, דיבידנד)? האם יש לכם נכסים בחו"ל ומה שוויים הכולל בערך, האם אתם מחזיקים בחברה זרה, והאם העברתם כספים לחו"ל במהלך השנה?',
    decides: ['ar_foreign_income'],
  },
  {
    key: 'savings_deposits',
    textHe:
      'האם את/ה או בן/בת הזוג הפקדתם בשנת {{tax_year}} בעצמכם - לא דרך המעסיק - לקרן פנסיה, לקופת גמל, לביטוח מנהלים או לקרן השתלמות, ובאילו חברות? (הפקדות שעברו דרך תלוש השכר כבר מופיעות בטופס 106 ואינן נכללות בשאלה.)',
    decides: ['ar_pension_provident', 'ar_study_fund'],
  },
  {
    key: 'insurance_premiums',
    textHe: 'האם את/ה או בן/בת הזוג שילמתם בשנת {{tax_year}} באופן פרטי על ביטוח חיים (כולל ביטוח חיים למשכנתא) או על ביטוח אובדן כושר עבודה?',
    decides: ['ar_life_insurance'],
  },
  {
    key: 'donations',
    textHe: 'האם את/ה או בן/בת הזוג תרמתם בשנת {{tax_year}} למוסדות מוכרים (סעיף 46)?',
    decides: ['ar_donation_receipts'],
  },
  {
    key: 'credit_points',
    textHe:
      'האם אחד מאלה נכון לגביך או לגבי בן/בת הזוג, נכון לשנת {{tax_year}}: שחרור משירות סדיר או משירות לאומי בשלוש השנים האחרונות, סיום תואר אקדמי או לימודי מקצוע בשנים האחרונות, עלייה לישראל או חזרה אליה אחרי שנים בחו"ל, או מגורים ביישוב שמזכה בהנחה במס?',
    decides: ['ar_credit_points'],
  },
  {
    key: 'disability_care',
    textHe:
      'האם לך או לבן/בת הזוג יש נכות מוכרת, האם יש לכם ילד עם מוגבלות או עם לקות למידה חמורה, או האם שילמתם בשנת {{tax_year}} על החזקת קרוב משפחה (הורה, בן/בת זוג, ילד) במוסד?',
    decides: ['ar_disability_care'],
  },
  {
    key: 'company_owner',
    textHe: 'האם את/ה או בן/בת הזוג בעלי מניות בחברה פרטית? אם כן - האם קיבלתם ממנה בשנת {{tax_year}} דיבידנד, או משכתם ממנה כספים שאינם משכורת?',
    decides: ['ar_company_owner'],
  },
  {
    key: 'bank_account',
    textHe: 'האם חשבון הבנק שלך השתנה בשנת {{tax_year}} או אחריה (החשבון שאליו רשות המסים מעבירה החזרי מס)?',
    decides: ['ar_bank_account'],
  },
];

/** The questions with {{tax_year}} rendered — what the client is asked and what the answers tab shows. */
export function renderQuestions(questions: readonly IntakeQuestion[], taxYear: number): { key: string; text: string; decides: readonly string[] }[] {
  const year = String(taxYear);
  return questions.map((q) => ({ key: q.key, text: q.textHe.replaceAll('{{tax_year}}', year), decides: q.decides }));
}
