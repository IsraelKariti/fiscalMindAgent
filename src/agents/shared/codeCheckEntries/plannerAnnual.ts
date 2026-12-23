import type { CodeCheckEntry } from '../codeCheckTypes.js';

const base = { stage: 'planner', home: 'annual', outcome: 'refuse_call', traceKey: 'business_rules' } as const;

/**
 * The rules of the tools only the annual report agent has (annualReport/tools/).
 * Tool by tool in the order the tools are offered, and inside a tool in the
 * order the code runs them. A check that several tools share is listed once,
 * at the first tool that runs it. The other rules of these tools are rules of
 * the engine (the evidence of a quote, a file as proof): they are listed with
 * the engine's checks.
 */
export const PLANNER_ANNUAL_CHECKS: readonly CodeCheckEntry[] = [
  // mark_document_as_received_outside_whatsapp (markReceivedOutsideWhatsapp.ts)
  {
    ...base,
    id: 'annual_document_id_on_list',
    tools: ['mark_collected', 'tie_file', 'set_required', 'retire_document'],
    nameHe: 'ה-document_id הוא שורה ברשימה של הלקוח',
    checksHe: 'המזהה שהמודל נתן ב-document_id הוא של שורה שנמצאת ברשימת המסמכים של הלקוח הזה.',
  },
  {
    ...base,
    id: 'annual_outside_line_is_document',
    tools: ['mark_collected'],
    nameHe: 'השורה שמסומנת היא מסמך שהלקוח התבקש להביא',
    checksHe:
      'מסמך שהגיע למשרד בדרך אחרת מסומן רק בשורה שהיא כבר מסמך ברשימה. שורה פתוחה, או שורה שסומנה "לא נדרש", היא עדיין לא מסמך: קודם מוסיפים את המסמך עם add_required_document_to_client_list.',
  },
  {
    ...base,
    id: 'annual_outside_document_waits_for_client',
    tools: ['mark_collected'],
    nameHe: 'המסמך עדיין מחכה ללקוח',
    checksHe: 'מסמנים רק מסמך שעדיין מחכה ללקוח (pending). במסמך שכבר התקבל, אושר או הוסר אין מה לסמן.',
  },
  // attach_received_file_to_required_document (attachReceivedFile.ts)
  {
    ...base,
    id: 'annual_attach_file_is_received',
    tools: ['tie_file'],
    nameHe: 'ה-file_id הוא קובץ שהלקוח שלח',
    checksHe: 'המזהה שהמודל נתן ב-file_id הוא של קובץ שהתקבל מהלקוח הזה.',
  },
  {
    ...base,
    id: 'annual_attach_file_not_cut',
    tools: ['tie_file'],
    nameHe: 'הקובץ לא נחתך לחלקים',
    checksHe: 'קובץ שהכיל כמה מסמכים ונחתך לחלקים לא נקשר למסמך. כל חלק שלו נקשר בנפרד.',
  },
  {
    ...base,
    id: 'annual_attach_file_readable',
    tools: ['tie_file'],
    nameHe: 'הקובץ נקרא בצורה בטוחה',
    checksHe: 'קובץ שנחסם בבדיקת האבטחה, קובץ שיש בו חשד להזרקת הוראות, או קובץ שאינו קריא, לא נחשב מסמך ולא נקשר לשורה.',
  },
  {
    ...base,
    id: 'annual_attach_line_is_document',
    tools: ['tie_file'],
    nameHe: 'הקובץ נקשר לשורה שהיא מסמך',
    checksHe:
      'קובץ נקשר רק לשורה שהיא כבר מסמך ברשימה. לשורה פתוחה, או לשורה שסומנה "לא נדרש", קודם מוסיפים את המסמך עם add_required_document_to_client_list ונוקבים בקובץ ב-file_ids.',
  },
  // add_required_document_to_client_list (addRequiredDocument.ts)
  {
    ...base,
    id: 'annual_add_client_has_document_list',
    tools: ['add_instance'],
    nameHe: 'ללקוח יש רשימת מסמכים',
    checksHe: 'מסמך מתווסף רק ללקוח שיש לו רשימת מסמכים.',
  },
  {
    ...base,
    id: 'annual_add_document_id_on_list',
    tools: ['add_instance'],
    nameHe: 'ה-document_id של המסמך החדש הוא שורה ברשימה של הלקוח',
    checksHe: 'המזהה שהמודל נתן ב-document_id הוא של שורה ברשימת המסמכים של הלקוח הזה. השורה קובעת לאיזה סוג מסמך המסמך החדש שייך.',
  },
  {
    ...base,
    id: 'annual_add_line_has_document_type',
    tools: ['add_instance'],
    nameHe: 'השורה שהמסמך מתווסף לפיה שייכת לסוג מסמך',
    checksHe: 'השורה שהמודל נקב בה שייכת לסוג מסמך. לשורה שהמשרד הוסיף ביד אין סוג, ולכן אי אפשר להוסיף מסמך לפיה.',
  },
  {
    ...base,
    id: 'annual_add_name_length',
    tools: ['add_instance'],
    nameHe: 'לשם המסמך יש 1 עד 200 תווים',
    checksHe: 'השם של המסמך החדש לא ריק ולא ארוך מ-200 תווים. רווחים בתחילת השם ובסופו לא נספרים.',
  },
  {
    ...base,
    id: 'annual_add_one_document_per_type',
    tools: ['add_instance'],
    nameHe: 'לסוג שמותר בו מסמך אחד עוד אין מסמך',
    checksHe: 'בסוג מסמך שמותר בו מסמך אחד בלבד, לא מוסיפים מסמך שני כשכבר יש מסמך ברשימה.',
  },
  {
    ...base,
    id: 'annual_add_file_proves_document_type',
    tools: ['add_instance'],
    nameHe: 'קובץ שמשמש הוכחה הוא קובץ שמוכיח את עצמו',
    checksHe:
      'כשקובץ משמש הוכחה במקום ציטוט של הלקוח (proven_by_file_id), הוא קובץ שמוכיח את עצמו (self-evident). היום שום קלט לא מגיע לכישלון של הבדיקה הזו: כלל של המנוע שרץ לפניה כבר מסרב לכל קובץ אחר.',
  },
  {
    ...base,
    id: 'annual_add_name_not_on_list',
    tools: ['add_instance'],
    nameHe: 'אין ברשימה מסמך באותו שם',
    checksHe: 'לסוג המסמך עוד אין מסמך באותו שם. שמות שנבדלים רק ברווחים או באותיות גדולות וקטנות נחשבים אותו שם.',
  },
  // mark_document_type_as_not_required (markTypeNotRequired.ts)
  {
    ...base,
    id: 'annual_line_not_already_not_required',
    tools: ['set_required', 'retire_document'],
    nameHe: 'השורה לא מסומנת כבר "לא נדרש"',
    checksHe: 'שורה שכבר סומנה "לא נדרש" היא סגורה, ואין מה לעשות בה.',
  },
  {
    ...base,
    id: 'annual_not_required_line_not_removed',
    tools: ['set_required'],
    nameHe: 'השורה לא הוסרה כבר מהרשימה',
    checksHe: 'שורה שכבר הוסרה מהרשימה לא מסומנת "לא נדרש": אין מה לעשות בה.',
  },
  {
    ...base,
    id: 'annual_not_required_line_is_open',
    tools: ['set_required'],
    nameHe: 'השורה שמסומנת "לא נדרש" היא שורה פתוחה',
    checksHe: 'רק שורה פתוחה (unresolved) מסומנת "לא נדרש". שורה שהיא כבר מסמך ברשימה מוסרת עם remove_document_from_client_list.',
  },
  // remove_document_from_client_list (removeDocument.ts)
  {
    ...base,
    id: 'annual_remove_line_has_document_type',
    tools: ['retire_document'],
    nameHe: 'המסמך שמוסר שייך לסוג מסמך',
    checksHe: 'שורה בלי סוג מסמך נוספה על ידי המשרד, ורק המשרד מסיר אותה.',
  },
  {
    ...base,
    id: 'annual_remove_line_is_document',
    tools: ['retire_document'],
    nameHe: 'השורה שמוסרת היא מסמך ולא שורה פתוחה',
    checksHe: 'מסירים רק מסמך. שורה פתוחה (unresolved) אף פעם לא הייתה מסמך: סוגרים אותה עם mark_document_type_as_not_required.',
  },
  {
    ...base,
    id: 'annual_remove_document_not_removed',
    tools: ['retire_document'],
    nameHe: 'המסמך לא הוסר כבר',
    checksHe: 'מסמך שכבר הוסר מהרשימה לא מוסר שוב: אין מה לעשות בו.',
  },
];
