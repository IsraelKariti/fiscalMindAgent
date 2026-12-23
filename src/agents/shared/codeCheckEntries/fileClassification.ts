import type { CodeCheckEntry } from '../codeCheckTypes.js';

/**
 * The checks of validate_classification (analyzeFileRules.ts), in the order
 * the gate runs them. The first four drop the match of the file to a list
 * item; the last two put the file in quarantine and never change the verdict
 * of the model.
 */
export const FILE_CLASSIFICATION_CHECKS: readonly CodeCheckEntry[] = [
  {
    id: 'matched_id_known',
    stage: 'file_classification',
    home: 'engine',
    nameHe: 'המזהה שנבחר הוא מהרשימה שהוצגה למודל',
    checksHe: 'המודל התאים את הקובץ לפריט שבאמת נמצא ברשימת המסמכים שהוצגה לו. מזהה שלא ברשימה נזרק, והקובץ נשאר בלי התאמה.',
    outcome: 'drop',
  },
  {
    id: 'matched_type_agrees',
    stage: 'file_classification',
    home: 'engine',
    nameHe: 'סוג השורה שנבחרה תואם לסיווג הקובץ',
    checksHe: 'סוג המסמך שהמודל קבע לקובץ הוא הסוג של הפריט שהוא התאים אליו. כשהסוגים שונים ההתאמה נזרקת, והסוג שהמודל קבע לקובץ נשאר.',
    outcome: 'drop',
  },
  {
    id: 'matched_paper_agrees',
    stage: 'file_classification',
    home: 'engine',
    nameHe: 'הנייר של הקובץ הוא הנייר שהשורה מייצגת',
    checksHe: 'פריט שמייצג נייר מסוים (למשל חוזה רכישה) מקבל רק קובץ של אותו נייר. קובץ של נייר אחר, או קובץ שהנייר שלו לא זוהה, לא מותאם לפריט.',
    outcome: 'drop',
  },
  {
    id: 'issuer_matches_item',
    stage: 'file_classification',
    home: 'engine',
    nameHe: 'הגוף שהנפיק את הקובץ הוא הגוף שבשם השורה',
    checksHe: 'בסוג מסמך ששייך לגוף מסוים (בנק, קופה, חברת ביטוח), החברה שמודפסת על הקובץ זוהתה והיא החברה שבשם הפריט. פריט שלא נוקב בחברה מקבל את הקובץ לפי הסוג בלבד.',
    outcome: 'drop',
  },
  {
    id: 'not_injection_suspected',
    stage: 'file_classification',
    home: 'engine',
    nameHe: 'אין חשד להזרקת הוראות',
    checksHe: 'המודל לא סימן שהקובץ מנסה לתת הוראות למערכת. קובץ שסומן נכנס להסגר: הוא לא משמש ראיה ולא נקשר לפריט.',
    outcome: 'reject_file',
  },
  {
    id: 'legible',
    stage: 'file_classification',
    home: 'engine',
    nameHe: 'הקובץ קריא',
    checksHe: 'המודל הצליח לקרוא את הקובץ. קובץ שהמודל קבע שאינו קריא נכנס להסגר: הוא לא משמש ראיה ולא נקשר לפריט.',
    outcome: 'reject_file',
  },
];
