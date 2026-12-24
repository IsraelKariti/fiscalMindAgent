import { TRACE_KEY_JUDGMENT, type CodeCheckEntry } from '../codeCheckTypes.js';

/** A check of one failed judgment: when it fails, that judgment is "not decided" and refuses nothing; the other judgments stand. */
const JUDGMENT = { stage: 'message_judge', home: 'shared', outcome: 'drop', traceKey: TRACE_KEY_JUDGMENT } as const;

/**
 * The checks of validate_message_judge (messageJudgeRules.ts), in the order
 * the gate runs them: first the whole answer, then every judgment the judge
 * failed. A check here never turns a failed judgment into a passed one: it
 * makes it "not decided".
 */
export const MESSAGE_JUDGE_CHECKS: readonly CodeCheckEntry[] = [
  {
    id: 'judgments_complete',
    stage: 'message_judge',
    home: 'shared',
    nameHe: 'השופט ענה על כל שאלה פעם אחת',
    checksHe: 'בתשובה של השופט יש תוצאה אחת בדיוק לכל שאלה ברשימה, וכל תוצאה היא עבר, נכשל או לא רלוונטי. תשובה שלא עומדת בזה לא משמשת, וההודעה נשלחת כאילו השופט לא רץ.',
    outcome: 'answer_not_used',
  },
  {
    ...JUDGMENT,
    id: 'judgment_evidence_given',
    nameHe: 'כישלון מלווה בסיבה ובציטוט',
    checksHe: 'כשהשופט קבע ששאלה נכשלה, הוא חייב לכתוב סיבה ולצטט את המשפט הבעייתי. בלי סיבה או בלי ציטוט השאלה נרשמת "לא הוכרע" ולא דוחה את ההודעה.',
  },
  {
    ...JUDGMENT,
    id: 'judgment_evidence_verbatim',
    nameHe: 'הציטוט של השופט מופיע מילה במילה',
    checksHe: 'הציטוט שהשופט הביא נמצא מילה במילה בהודעה או בקלט שהשופט קיבל. ציטוט שלא נמצא הופך את השאלה ל"לא הוכרע".',
  },
  {
    ...JUDGMENT,
    id: 'judgment_reason_length',
    nameHe: 'הסיבה של השופט קצרה',
    checksHe: 'הסיבה של השופט היא עד 300 תווים, כי היא חוזרת למתכנן בתוך הדחייה. סיבה ארוכה יותר הופכת את השאלה ל"לא הוכרע".',
  },
  {
    ...JUDGMENT,
    id: 'judgment_reason_no_section_code',
    nameHe: 'הסיבה והציטוט בלי קוד הסעיפים',
    checksHe: 'בסיבה ובציטוט של השופט אין את קוד הסעיפים הפנימי של הקלט שלו. טקסט עם הקוד הופך את השאלה ל"לא הוכרע".',
  },
];
