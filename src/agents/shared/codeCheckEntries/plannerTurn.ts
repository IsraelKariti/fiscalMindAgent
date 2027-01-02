import type { CheckAgentType, CodeCheckEntry } from '../codeCheckTypes.js';

/** A check only the annual report agent reaches: its tools each work alone, and it has a questionnaire and fixed reminders. */
const ANNUAL_ONLY: readonly CheckAgentType[] = ['annual_report_assistant'];
/** A check only the capital declaration path reaches: the calls of one checklist unit put together (assembleCalls). */
const CAPITAL_ONLY: readonly CheckAgentType[] = ['declaration_of_capital', 'capital_declaration_formless'];

const TURN = { stage: 'planner', home: 'engine', outcome: 'refuse_call' } as const;
/** A file tie the code refused: the file is not attached, the rest of the call stands, and the step of the call shows the code. */
const TIE = { stage: 'planner', home: 'engine', outcome: 'drop', traceKey: null } as const;
/** The tools that can add a list item together with files for it. */
const NEW_ITEM_TOOLS = ['add_instance', 'set_required'] as const;
/** Every tool that ties a file to a list item. */
const TIE_TOOLS = ['tie_file', 'add_instance', 'set_required'] as const;

/**
 * The checks of a whole planner turn and of the file ties: the `tool_calls`
 * check of every call (decisionTools.ts), the step rules of an agent whose
 * tools each work alone (standaloneStep.ts), the checks that run at the write
 * and the `ending` check (plan.ts), the section code rule (promptSafety.ts),
 * and the checks of a file tie (fileTies.ts). In the order the code runs them.
 */
export const PLANNER_TURN_CHECKS: readonly CodeCheckEntry[] = [
  {
    ...TURN,
    id: 'tool_is_offered',
    nameHe: 'הכלי שנקרא הוא אחד מהכלים שהוצעו',
    checksHe: 'כל קריאה נוקבת בשם של כלי מהרשימה שנשלחה למודל. קריאה לכלי אחר נדחית, והמודל מקבל את רשימת הכלים.',
    traceKey: 'tool_calls',
  },
  {
    ...TURN,
    id: 'fetch_tool_needs_offered_download',
    tools: ['document_fetch'],
    nameHe: 'כלי ההורדה מאתר נקרא רק כשמוצעת ללקוח הורדה',
    checksHe: 'הכלי של הורדה מאתר נקרא רק כשיש ללקוח הזה הורדה מוצעת (בקלט יש סעיף WEBSITE DOWNLOADS).',
    traceKey: 'tool_calls',
  },
  {
    ...TURN,
    id: 'checklist_tools_need_questionnaire',
    tools: ['set_required', 'add_instance', 'state_cost', 'state_vehicle', 'retire_document', 'set_company'],
    nameHe: 'כלי הרשימה נקראים רק ללקוח שיש לו שאלון',
    checksHe: 'כלי שמשנה את רשימת המסמכים נקרא רק ללקוח שיש לו שאלון, כי הרשימה נבנית מהתשובות שלו.',
    traceKey: 'tool_calls',
  },
  {
    ...TURN,
    id: 'tool_arguments_fit_schema',
    nameHe: 'הפרמטרים של הקריאה מתאימים לכלי',
    checksHe: 'בקריאה יש כל שדה שהכלי דורש, מהסוג הנכון, ואין בה שדה מיותר. המודל מקבל את המקום ואת התיאור של השגיאה הראשונה.',
    traceKey: 'tool_calls',
  },
  {
    ...TURN,
    id: 'set_required_once_per_row',
    tools: ['set_required'],
    agentTypes: CAPITAL_ONLY,
    nameHe: 'שורה נסגרת בקריאה אחת של set_required',
    checksHe: 'באותו תור, שורה ברשימה מקבלת קריאה אחת בלבד של set_required. קריאה שנייה לאותה שורה דוחה את כל היחידה.',
    traceKey: 'business_rules',
  },
  {
    ...TURN,
    id: 'statement_names_one_target',
    tools: ['state_cost', 'state_vehicle'],
    agentTypes: CAPITAL_ONLY,
    nameHe: 'הצהרה נוקבת ביעד אחד בדיוק',
    checksHe: 'הצהרה על עלות או על רכב נוקבת ביעד אחד: מזהה של פריט קיים, או שם של פריט שנוסף באותו תור. לא שניהם ולא אף אחד.',
    traceKey: 'business_rules',
  },
  {
    ...TURN,
    id: 'statement_instance_added_in_turn',
    tools: ['state_cost', 'state_vehicle'],
    agentTypes: CAPITAL_ONLY,
    nameHe: 'הפריט החדש שההצהרה נוקבת בו נוסף באותו תור',
    checksHe: 'הצהרה שנוקבת בפריט חדש לפי שם מוצאת קריאת add_instance באותו תור עם אותו שם בדיוק.',
    traceKey: 'business_rules',
  },
  {
    ...TURN,
    id: 'ending_call_is_alone',
    tools: ['send_whatsapp_text', 'send_whatsapp_template', 'ask_next_questionnaire_question', 'goal_complete', 'client_declined', 'wait'],
    agentTypes: ANNUAL_ONLY,
    nameHe: 'קריאה שמסיימת את הריצה עומדת לבד בצעד',
    checksHe: 'כלי שמסיים את הריצה נספר רק כשהוא הקריאה היחידה בצעד. כך המודל קורא את התוצאות של שאר הקריאות לפני שהוא מסיים.',
    traceKey: 'business_rules',
  },
  {
    ...TURN,
    id: 'list_tools_wait_for_approved_summary',
    tools: ['add_instance', 'set_required', 'retire_document', 'set_company', 'tie_file', 'mark_collected', 'document_fetch'],
    agentTypes: ANNUAL_ONLY,
    nameHe: 'כלי המסמכים מחכים לאישור סיכום התשובות',
    checksHe: 'כלי שנוגע ברשימת המסמכים, בקובץ או בהורדה מאתר רץ רק אחרי שהלקוח אישר את סיכום התשובות לשאלון. התשובות קובעות את הרשימה, ולכן שום דבר בה לא זז לפני כן.',
    traceKey: 'business_rules',
  },
  {
    ...TURN,
    id: 'list_unchanged_since_check',
    tools: ['add_instance', 'set_required', 'retire_document', 'set_company'],
    agentTypes: ANNUAL_ONLY,
    nameHe: 'השורה לא השתנתה בין הבדיקה לכתיבה',
    checksHe: 'השורה שהקריאה משנה נשארה כמו שהבדיקה ראתה אותה. כשהשורה השתנתה בינתיים, הקריאה לא עושה כלום והמודל מתבקש להסתכל שוב.',
    traceKey: 'business_rules',
  },
  {
    ...TURN,
    id: 'reminder_stop_question_still_open',
    tools: ['stop_weekly_reminders'],
    agentTypes: ANNUAL_ONLY,
    nameHe: 'השאלה למשרד עדיין פתוחה כשהתזכורות נעצרות',
    checksHe: 'עצירת התזכורות השבועיות נשענת על שאלה פתוחה למשרד. כשהמשרד סגר את השאלה בין הבדיקה לכתיבה, התזכורות לא נעצרות.',
    traceKey: 'business_rules',
  },
  {
    ...TURN,
    id: 'questionnaire_message_is_due',
    tools: ['ask_next_questionnaire_question'],
    agentTypes: ANNUAL_ONLY,
    nameHe: 'עדיין יש הודעת שאלון לשלוח',
    checksHe: 'כשההודעה הבאה של השאלון נקבעת לשליחה, עדיין מחכה שאלה או סיכום. כשכבר אין מה לשלוח, לא נקבעת הודעה.',
    traceKey: 'business_rules',
  },
  {
    stage: 'planner',
    home: 'shared',
    outcome: 'refuse_call',
    id: 'no_section_code_in_text',
    tools: ['send_whatsapp_text', 'send_whatsapp_template', 'ask_team', 'ask_next_questionnaire_question'],
    nameHe: 'בטקסט שיוצא אין את קוד הסעיפים של הקלט',
    checksHe: 'טקסט של הודעה, משתנה של תבנית, תשובה לפני שאלת שאלון ושאלה למשרד לא מכילים את הקוד שמופיע בגבולות הסעיפים של הקלט. לקוח שיכיר את הקוד יוכל לכתוב טקסט שנראה כמו סעיף של הקלט.',
    traceKey: 'business_rules',
  },
  {
    ...TIE,
    id: 'tie_file_known',
    tools: NEW_ITEM_TOOLS,
    nameHe: 'הקובץ הוא קובץ שהלקוח שלח',
    checksHe: 'מזהה הקובץ שהמודל נתן לפריט חדש הוא של קובץ שהלקוח הזה שלח.',
  },
  {
    ...TIE,
    id: 'tie_row_pending',
    tools: NEW_ITEM_TOOLS,
    nameHe: 'הפריט החדש מחכה למסמך',
    checksHe: 'הפריט החדש מחכה למסמך. פריט שהלקוח אמר שהמשרד כבר מחזיק לא מקבל קובץ.',
  },
  {
    ...TIE,
    id: 'tie_file_not_split_parent',
    tools: NEW_ITEM_TOOLS,
    nameHe: 'הקובץ אינו קובץ שפוצל לחלקים',
    checksHe: 'הקובץ אינו קובץ שמכיל כמה מסמכים ונחתך לחלקים. כל חלק נקשר בנפרד.',
  },
  {
    ...TIE,
    id: 'tie_file_verified_legible',
    tools: NEW_ITEM_TOOLS,
    nameHe: 'הקובץ עבר את בדיקות הבטיחות והוא קריא',
    checksHe: 'הקובץ עבר את סריקת ההזרקות, והניתוח שלו מצא שהוא קריא. קובץ שלא נקרא בבטחה לא נחשב מסמך.',
  },
  {
    ...TIE,
    id: 'tie_file_not_attached',
    tools: NEW_ITEM_TOOLS,
    nameHe: 'הקובץ עוד לא קשור לפריט אחר',
    checksHe: 'הקובץ לא קשור כבר לפריט אחר ברשימה.',
  },
  {
    ...TIE,
    id: 'tie_type_agrees',
    tools: TIE_TOOLS,
    nameHe: 'סוג הקובץ מתאים לסוג הפריט',
    checksHe: 'סוג המסמך שהניתוח קבע לקובץ מתאים לסוג הפריט. בפריט חדש הסוגים שווים. בפריט קיים שלא נוקב בחברה, הסוגים שווים או שסוג הקובץ מוכיח גם את סוג הפריט.',
  },
  {
    ...TIE,
    id: 'tie_paper_agrees',
    tools: TIE_TOOLS,
    nameHe: 'הנייר של הקובץ הוא הנייר שהפריט מייצג',
    checksHe: 'פריט שמייצג נייר מסוים (למשל חוזה רכישה) מקבל רק קובץ של אותו נייר. קובץ שהנייר שלו לא זוהה לא נקשר אליו.',
  },
  {
    ...TIE,
    id: 'tie_file_not_taken',
    tools: NEW_ITEM_TOOLS,
    nameHe: 'הקובץ לא ניתן לפריט חדש אחר באותו תור',
    checksHe: 'קובץ הולך לפריט אחד בלבד, הראשון שנוקב בו. פריט חדש אחר באותו תור לא מקבל אותו.',
  },
  {
    ...TIE,
    id: 'tie_companies_agree',
    tools: TIE_TOOLS,
    nameHe: 'החברה של הקובץ היא החברה של הפריט',
    checksHe: 'בסוג מסמך ששייך לגוף מסוים (בנק, קופה, חברת ביטוח), כשהחברה שעל הקובץ והחברה שבשם הפריט זוהו שתיהן, הן אותה חברה. דברי הלקוח לא משנים את זה.',
  },
  {
    ...TIE,
    id: 'tie_company_identified_or_quoted',
    tools: TIE_TOOLS,
    nameHe: 'החברה של הקובץ זוהתה, או שהלקוח קשר את הקובץ לפריט במילים שלו',
    checksHe: 'כשהחברה שעל הקובץ לא זוהתה, הקישור צריך ציטוט של הלקוח שקושר את הקובץ הזה לפריט הזה.',
  },
  {
    stage: 'planner',
    home: 'engine',
    outcome: 'answer_not_used',
    id: 'ending',
    nameHe: 'הריצה הסתיימה בקריאת סיום אחת',
    checksHe: 'ריצה של המתכנן מסתיימת בקריאת סיום אחת שהתקבלה: הודעה, goal_complete, client_declined או wait. ריצה שהגיעה למספר התורות המרבי, או שעשתה שני תורות ברצף בלי קריאה לכלי, נכשלת. מה שכבר בוצע בה נשאר.',
  },
];
