import type { CodeCheckEntry } from '../codeCheckTypes.js';

/**
 * The checks of the file check (verify_extraction): the rules over the data
 * the model read from a file, in the order the trace lists them. Which of
 * them a document type runs is the list of its own file
 * (documentTypes/<type>.ts · verify). A failed check does not approve the
 * document: it opens again for the client, with the failure text as the
 * reason, and after three failures in a row the office takes over.
 */
export const FILE_CHECK_CHECKS: readonly CodeCheckEntry[] = [
  {
    id: 'extraction_no_attack_text',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'בקובץ אין טקסט שמנסה להנחות מערכת AI',
    checksHe: 'המודל לא מצא בקובץ טקסט שמנסה לתת הוראות למערכת AI. קובץ כזה לא נבדק הלאה: המסמך נעצר ועובר למשרד.',
    outcome: 'reject_file',
    traceKey: null,
  },
  {
    id: 'extraction_legible',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'הקובץ קריא',
    checksHe: 'המודל הצליח לקרוא את הקובץ מספיק טוב כדי לקרוא ממנו את הנתונים. הבדיקה רצה על כל מסמך.',
    outcome: 'reject_file',
    traceKey: 'legible',
  },
  {
    id: 'expected_type',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'המסמך מהסוג הנדרש',
    checksHe: 'המודל זיהה את הקובץ כמסמך מהסוג שהפריט ברשימה מבקש. הבדיקה רצה על כל מסמך, והטקסט אומר מה המודל זיהה במקום.',
    outcome: 'reject_file',
  },
  {
    id: 'fund_kind_matches_item',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'סוג הקופה בקובץ הוא סוג הקופה של הפריט',
    checksHe: 'סוג הקופה שמודפס בקובץ הוא הסוג שהפריט ברשימה מציין: קרן השתלמות, קרן פנסיה, או קופת גמל (כולל קופת גמל להשקעה). הקוד קורא את הסוג מכותרות הקובץ ("אישור מס עבור…", "דוח שנתי לעמית ב…"), ובקובץ בלי כותרת כזו משם הקופה שהמודל חילץ. קובץ עם כמה סוגים מתאים כשאחד מהם הוא סוג הפריט. הבדיקה רצה בפריט פנסיה וגמל ובפריט קרן השתלמות, כששם הפריט מציין סוג אחד ואפשר לקרוא סוג מהקובץ. הטקסט אומר מה סוג הקובץ ומה סוג הפריט.',
    outcome: 'reject_file',
  },
  {
    id: 'subject',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'אחד מבעלי המסמך הוא הלקוח או בן/בת הזוג',
    checksHe: 'לפחות אחד מבעלי המסמך הוא הלקוח או בן/בת הזוג הרשומים, לפי תעודת זהות או לפי שם. בעלים נוספים אינם סיבה לדחות. הבדיקה רצה בסוגי מסמך שחייבים להיות של הלקוח עצמו.',
    outcome: 'reject_file',
  },
  {
    id: 'id_checksum',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'מספרי תעודות הזהות של בעלי המסמך תקינים',
    checksHe: 'כל מספר תעודת זהות שמודפס ליד אחד מבעלי המסמך הוא מספר תקין (ספרת הביקורת נכונה). הבדיקה רצה כשמודפס מספר ליד לפחות אחד מהבעלים.',
    outcome: 'reject_file',
  },
  {
    id: 'owner_id_may_be_spouse',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'תעודת זהות לא מוכרת יכולה להיות של בן/בת הזוג',
    checksHe:
      'מספר שמודפס ליד אחד מהבעלים, ואינו של הלקוח ואינו של בן/בת הזוג הרשומים, מתקבל כמספר של בן/בת הזוג רק כשהוא תקין, כשעוד לא רשום מספר לבן/בת הזוג, כשהלקוח לא רשום כלא נשוי, וכשהשם שלידו מתאים לשם בן/בת הזוג הרשום. אחרת הבעלים הזה הוא אדם אחר, והטקסט הוא הסיבה של הבדיקה id_matches_client.',
    outcome: 'reject_file',
    traceKey: 'id_matches_client',
  },
  {
    id: 'id_matches_client',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'תעודת זהות של אחד מבעלי המסמך היא של הלקוח או של בן/בת הזוג הרשומים',
    checksHe: 'מספר שמודפס ליד אחד מבעלי המסמך הוא המספר של הלקוח או של בן/בת הזוג. הבדיקה רצה כשמודפס מספר במסמך ולנו רשום מספר של הלקוח.',
    outcome: 'reject_file',
  },
  {
    id: 'client_id_on_file',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'ללקוח רשומה תעודת זהות להשוואה',
    checksHe: 'ללקוח רשום מספר תעודת זהות שאפשר להשוות אליו את המספרים שבמסמך. כשאין מספר רשום הבדיקה מדווחת על כך, אבל היא לא קובעת אם המסמך מאושר.',
    outcome: 'info_only',
  },
  {
    id: 'spouse_adopted',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'בן/בת הזוג נרשמו במערכת מהמסמך הזה',
    checksHe: 'מדווחת שמספר תעודת הזהות שמודפס ליד אחד מהבעלים נרשם כמספר של בן/בת הזוג. הבדיקה אף פעם לא נכשלת.',
    outcome: 'info_only',
  },
  {
    id: 'co_owners',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'בעלים נוספים במסמך שאינם הלקוח או בן/בת הזוג (לידיעה בלבד)',
    checksHe: 'מדווחת מי מבעלי מסמך שהתקבל אינו הלקוח ואינו בן/בת הזוג. בעלים נוספים רק נרשמים, והבדיקה אף פעם לא נכשלת.',
    outcome: 'info_only',
  },
  {
    id: 'as_of_date',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'תאריך המסמך הוא המועד הקובע',
    checksHe: 'היתרות במסמך מתייחסות בדיוק ל-31.12 של שנת המס. הבדיקה רצה בסוגי מסמך שמוכיחים יתרה ליום הזה.',
    outcome: 'reject_file',
  },
  {
    id: 'type_fields',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'השדות הייעודיים לסוג המסמך נקראו ותקינים',
    checksHe:
      'כל שדה חובה של סוג המסמך נקרא מהקובץ והערך שלו תקין: תאריך בפורמט YYYY-MM-DD, שנה סבירה, מספר שלא קטן מהמינימום של השדה, וטקסט בפורמט של השדה. בסוג שיש לו קבוצת שדות שמספיק אחד מהם, לפחות אחד נמצא.',
    outcome: 'reject_file',
  },
  {
    id: 'period_covers_valuation_date',
    stage: 'file_content_extraction',
    home: 'engine',
    nameHe: 'תקופת הפוליסה כוללת את המועד הקובע',
    checksHe: 'התקופה שהמסמך מצהיר עליה (שני תאריכים, למשל של פוליסת ביטוח) כוללת את 31.12 של שנת המס. הבדיקה רצה רק כששני התאריכים נקראו.',
    outcome: 'reject_file',
  },
];
