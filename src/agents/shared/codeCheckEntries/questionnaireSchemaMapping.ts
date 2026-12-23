import { TRACE_KEY_DOCUMENT_TYPE, type CodeCheckEntry } from '../codeCheckTypes.js';

/**
 * The checks of validate_form_resolutions (formIntakeRules.ts), in the order
 * the gate runs them over one verdict. The first that fails drops the verdict
 * of that document type; the row stays open and the conversation covers it.
 * The conversation trace lists one entry per document type, under the key of
 * the type, with the text of the failed check as its note.
 */
const base = { stage: 'questionnaire_schema_mapping', home: 'engine', outcome: 'drop', traceKey: TRACE_KEY_DOCUMENT_TYPE, agentTypes: ['declaration_of_capital'] } as const;

export const FORM_MAPPING_CHECKS: readonly CodeCheckEntry[] = [
  {
    ...base,
    id: 'form_type_is_open_row',
    nameHe: 'הקביעה היא על סוג מסמך פתוח של הלקוח',
    checksHe: 'המודל קבע משהו רק לסוג מסמך שעדיין פתוח ברשימה של הלקוח. קביעה על סוג אחר נזרקת.',
  },
  {
    ...base,
    id: 'form_not_required_has_evidence',
    nameHe: 'קביעת "לא נדרש" מלווה בראיה',
    checksHe: 'כשהמודל קבע שסוג מסמך לא נדרש, הוא הביא את השאלה ואת התשובה של הלקוח שעליהן הוא נשען.',
  },
  {
    ...base,
    id: 'form_not_required_has_question',
    nameHe: 'הראיה ל"לא נדרש" נוקבת בשאלה',
    checksHe: 'הראיה לקביעת "לא נדרש" כוללת את השאלה בשאלון שהיא נשענת עליה.',
  },
  {
    ...base,
    id: 'form_empty_question_was_empty',
    nameHe: '"לא נדרש" בלי ציטוט נשען על שאלה שנשארה ריקה',
    checksHe: 'קביעת "לא נדרש" בלי ציטוט מותרת רק כשהלקוח באמת השאיר את השאלה ריקה בשאלון.',
  },
  {
    ...base,
    id: 'form_quote_in_answers',
    nameHe: 'הציטוט מופיע מילה במילה בתשובות השאלון',
    checksHe: 'הציטוט שהמודל הביא לקביעת "לא נדרש" נמצא מילה במילה בתשובות שהלקוח כתב בשאלון.',
  },
  {
    ...base,
    id: 'form_required_has_instances',
    nameHe: 'קביעת "נדרש" כוללת לפחות פריט אחד',
    checksHe: 'כשהמודל קבע שסוג מסמך נדרש, הוא פירט לפחות פריט מוחשי אחד (למשל חשבון בבנק מסוים).',
  },
  {
    ...base,
    id: 'form_instance_name_length',
    nameHe: 'שם של פריט באורך 1 עד 200 תווים',
    checksHe: 'לכל פריט שהמודל פירט יש שם, והשם אינו ארוך מ-200 תווים.',
  },
  {
    ...base,
    id: 'form_instance_paper',
    nameHe: 'הנייר של הפריט שייך לסוג המסמך',
    checksHe: 'בסוג מסמך שיש לו ניירות, כל פריט מייצג אחד מהניירות של אותו סוג. בסוג בלי ניירות, אף פריט לא נוקב בנייר.',
  },
  {
    ...base,
    id: 'form_single_instance_type',
    nameHe: 'סוג של פריט יחיד מקבל פריט אחד',
    checksHe: 'בסוג מסמך שמתיר פריט אחד בלבד, המודל פירט פריט אחד.',
  },
  {
    ...base,
    id: 'form_instances_within_cap',
    nameHe: 'מספר הפריטים בגבול המותר',
    checksHe: 'המודל פירט לא יותר מ-10 פריטים לסוג מסמך אחד.',
  },
];
