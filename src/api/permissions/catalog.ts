/**
 * The list of admin permissions (openspec capability `admin-permissions`). One row = one thing a person who is not a full admin
 * may see or do. A full admin holds every row, always. A person with at least
 * one row is a "limited admin".
 *
 * Pure, and it imports nothing: the guards of the admin routes
 * (requireAdmin.ts), the map of the requests under "view as" (viewAsMap.ts),
 * the person page of the permissions screen (it reads the list through
 * GET /api/admin/permissions/catalog) and the tests all read this one list.
 *
 * THE KEYS ARE STORED (user_permissions.permission): never rename one. A new
 * admin route names a key of this list in its guard; a new request of a
 * workspace gets a row in viewAsMap.ts; a new screen control asks `can(key)`.
 *
 * Groups: `screen` = one admin screen; `view_as` = entering an accountant's
 * workspace; `see` = one item a person reads inside that workspace;
 * `workspace` = one action inside that workspace; `action` = one action of the
 * admin dashboard; `data` = one subject of the data pages for analysis
 * (src/api/analysisData/): rows with no personal data, read by a script. A
 * `data` row needs no other row and opens no screen. `requires` = the rows a row is granted together with (all
 * of them); `requiresAny` = at least one of them.
 */
export type PermissionGroup = 'screen' | 'view_as' | 'see' | 'data' | 'workspace' | 'action';

export interface PermissionRow {
  key: string;
  group: PermissionGroup;
  /** The card of the person page the row is shown in (PERMISSION_SECTIONS). */
  section: string;
  requires: readonly string[];
  requiresAny?: readonly string[];
  nameHe: string;
  doesHe: string;
}

/** The cards of the person page, in the order they are shown. */
export const PERMISSION_SECTIONS = [
  { id: 'screens', titleHe: 'מסכי לוח הניהול' },
  { id: 'view_as', titleHe: 'כניסה לחשבון של רואה חשבון' },
  { id: 'see_workspace', titleHe: 'מה רואים בחשבון של רואה חשבון' },
  { id: 'see_client', titleHe: 'מה רואים אצל לקוח' },
  { id: 'see_agent_work', titleHe: 'מה רואים מעבודת הסוכן' },
  { id: 'see_settings', titleHe: 'מה רואים בהגדרות החשבון' },
  { id: 'data', titleHe: 'נתונים לניתוח' },
  { id: 'ws_clients', titleHe: 'פעולות על לקוחות, בחשבון של רואה חשבון' },
  { id: 'ws_conversation', titleHe: 'פעולות בשיחה, בחשבון של רואה חשבון' },
  { id: 'ws_settings', titleHe: 'שינוי הגדרות, בחשבון של רואה חשבון' },
  { id: 'act_dashboards', titleHe: 'פעולות במסך הדשבורדים' },
  { id: 'act_accountants', titleHe: 'פעולות במסך רואי החשבון' },
  { id: 'act_agents', titleHe: 'פעולות על סוכן של רואה חשבון' },
  { id: 'act_keys', titleHe: 'מפתחות Anthropic של רואה חשבון' },
  { id: 'act_whatsapp', titleHe: 'מספרי WhatsApp ותבניות' },
  { id: 'act_site_access', titleHe: 'פעולות במסך הגישה לאתרים' },
  { id: 'act_audit', titleHe: 'פעולות במסך יומן הביקורת' },
  { id: 'act_review', titleHe: 'פעולות במסך בדיקת ההודעות' },
  { id: 'act_model_testing', titleHe: 'פעולות במסך בדיקת המודלים' },
  { id: 'act_agent_types', titleHe: 'פעולות במסך סוגי הסוכנים' },
  { id: 'act_settings', titleHe: 'פעולות במסך הגדרות הפלטפורמה' },
  { id: 'act_general', titleHe: 'פעולות כלליות' },
] as const;

const ACC = ['screen.accountants'] as const;
const DASHBOARDS = ['screen.dashboards'] as const;
const START = ['view_as.start'] as const;
const CLIENTS = ['see.clients'] as const;
const CONVERSATION = ['see.conversation'] as const;

function row(
  key: string,
  group: PermissionGroup,
  section: (typeof PERMISSION_SECTIONS)[number]['id'],
  requires: readonly string[],
  nameHe: string,
  doesHe: string,
  requiresAny?: readonly string[],
): PermissionRow {
  return { key, group, section, requires, nameHe, doesHe, ...(requiresAny ? { requiresAny } : {}) };
}

export const PERMISSIONS: readonly PermissionRow[] = [
  // ── The admin screens ──
  row('screen.overview', 'screen', 'screens', [], 'מסך הסקירה', 'רואה את מסך הסקירה: המספרים של כל הפלטפורמה.'),
  row('screen.dashboards', 'screen', 'screens', [], 'מסך הדשבורדים', 'רואה את לשונית הדשבורדים ופותח כל דשבורד. רואה כל מה שיוצר הדשבורד כתב בו. מספרים חיים מוצגים לו רק אם יש לו גם הרשאת הניתוח המתאימה.'),
  row('screen.accountants', 'screen', 'screens', [], 'מסך רואי החשבון', 'רואה את רשימת רואי החשבון, את הדף של כל רואה חשבון ואת הדף של כל סוכן שלו.'),
  row('screen.agent_types', 'screen', 'screens', [], 'מסך סוגי הסוכנים', 'רואה את ההנחיות, המשתנים, הכלים, המסמכים, השלבים, בדיקות הקוד, השופט, המודלים והטפסים של כל סוג סוכן.'),
  row('screen.usage', 'screen', 'screens', [], 'מסך העלויות והשימוש', 'רואה את העלויות ואת השימוש במודלים.'),
  row('screen.site_access', 'screen', 'screens', [], 'מסך הגישה לאתרים', 'רואה את האתרים החיצוניים שהסוכן נכנס אליהם, את מצב הכניסות ואת הראיות של כל הורדה.'),
  row('screen.twilio', 'screen', 'screens', [], 'מסך Twilio', 'רואה את מספרי הטלפון שב-Twilio.'),
  row('screen.versions', 'screen', 'screens', [], 'מסך העלות לפי גרסה', 'רואה את העלות של כל גרסה של המערכת.'),
  row('screen.fallbacks', 'screen', 'screens', [], 'מסך המעבר למודל הגיבוי', 'רואה את הקריאות שעברו למודל הגיבוי.'),
  row('screen.audit', 'screen', 'screens', [], 'מסך יומן הביקורת', 'רואה את יומן הביקורת ואת ההתראות.'),
  row('screen.review', 'screen', 'screens', [], 'מסך בדיקת ההודעות', 'רואה את ההודעות שמחכות לאישור לפני שליחה.'),
  row('screen.llm_calls', 'screen', 'screens', [], 'מסך קריאות המודל', 'רואה כל קריאה למודל של כל לקוח: הבקשה, התשובה והקובץ שנשלח.'),
  row('screen.model_testing', 'screen', 'screens', [], 'מסך בדיקת המודלים', 'רואה את ההרצות החוזרות השמורות, את הציונים ואת הבדיקות שלהן.'),
  row('screen.llm_stages', 'screen', 'screens', [], 'מסך שלבי המודל', 'רואה את רשימת השלבים שבהם המערכת קוראת למודל.'),
  row('screen.permissions', 'screen', 'screens', [], 'מסך ההרשאות', 'רואה כל אדם ואת ההרשאות שלו. אינו יכול לשנות אותן.'),
  row('screen.settings', 'screen', 'screens', [], 'מסך הגדרות הפלטפורמה', 'רואה את הגדרות הפלטפורמה. שינוי של כל הגדרה דורש הרשאה משלו.'),

  // ── "View as" ──
  row('view_as.start', 'view_as', 'view_as', ACC, 'כניסה לחשבון של רואה חשבון', 'נכנס לחשבון של כל רואה חשבון ורואה שם את הסוכנים שלו בלבד. כל דבר נוסף שהוא רואה שם דורש הרשאה משלו.'),

  // ── What a person reads in a workspace under "view as" ──
  row('see.clients', 'see', 'see_workspace', START, 'רשימת הלקוחות', 'רואה את רשימת הלקוחות: השם של כל לקוח ומצב השיחה שלו.'),
  row('see.test_clients', 'see', 'see_workspace', CLIENTS, 'לקוחות בדיקה', 'רואה ברשימה גם את לקוחות הבדיקה.'),
  row('see.deleted_clients', 'see', 'see_workspace', CLIENTS, 'לקוחות שנמחקו', 'רואה את הלקוחות שנמחקו מהרשימה.'),
  row('see.agent_dashboard', 'see', 'see_workspace', START, 'לוח הבקרה של הסוכן', 'רואה את לוח הבקרה של סוכן: המספרים והפעילות של כל הלקוחות יחד.'),
  row('see.client_details', 'see', 'see_client', CLIENTS, 'פרטי הלקוח', 'רואה את לשונית הפרטים של לקוח: אימייל, טלפון, מועד סיום האיסוף ומצב ה-WhatsApp.'),
  row('see.conversation', 'see', 'see_client', CLIENTS, 'השיחה עם הלקוח', 'קורא את ההודעות בין הסוכן ללקוח.'),
  row('see.files', 'see', 'see_client', CLIENTS, 'הקבצים של הלקוח', 'פותח ומוריד את הקבצים של לקוח, מכל מקום שמציג אותם.'),
  row('see.documents', 'see', 'see_client', CLIENTS, 'רשימת המסמכים', 'רואה את לשונית המסמכים של לקוח: אילו מסמכים התבקשו ומה המצב של כל אחד.'),
  row('see.client_dashboard', 'see', 'see_client', ['see.conversation', 'see.documents'], 'לוח הבקרה של הלקוח', 'רואה את לשונית לוח הבקרה של לקוח.'),
  row('see.team_questions', 'see', 'see_client', CLIENTS, 'שאלות לצוות', 'רואה את השאלות שהסוכן שאל את הצוות על לקוח.'),
  row('see.answers', 'see', 'see_client', CLIENTS, 'תשובות השאלון', 'רואה את התשובות של הלקוח לשאלון, ואת קובץ ה-PDF שלהן.'),
  row('see.questionnaire_form', 'see', 'see_client', CLIENTS, 'הטופס שהלקוח מילא', 'רואה את הטופס שהלקוח מילא לפני תחילת השיחה.'),
  row('see.llm_calls', 'see', 'see_agent_work', CONVERSATION, 'קריאות המודל של הלקוח', 'רואה בשיחה כל קריאה למודל: הבקשה והתשובה.'),
  row('see.code_steps', 'see', 'see_agent_work', CONVERSATION, 'צעדי הקוד ובדיקות הקוד', 'רואה בשיחה את צעדי הקוד של הסוכן ואת בדיקות הקוד של כל צעד.'),
  row('see.cost', 'see', 'see_agent_work', CLIENTS, 'העלות של הלקוח', 'רואה את לשונית העלות ואת גרף העלות של לקוח, ואת העלות שליד כל לקוח ברשימה.'),
  row('see.fetch_evidence', 'see', 'see_agent_work', ['see.code_steps'], 'ראיות של הורדה מאתר', 'רואה את הראיות של כל צעד בהורדה מאתר חיצוני.'),
  row('see.message_analytics', 'see', 'see_agent_work', START, 'ניתוח הטיוטות', 'רואה את לשונית ניתוח הטיוטות בהגדרות של סוכן.'),
  row('see.document_cost', 'see', 'see_agent_work', START, 'עלות המסמכים', 'רואה את לשונית עלות המסמכים בהגדרות של סוכן.'),
  row('see.settings_connections', 'see', 'see_settings', START, 'החיבורים של החשבון', 'רואה את מצב החיבורים: monday, Google, WhatsApp Business, תיבת הדואר, וכתובת האימייל ומספר ה-WhatsApp של הסוכן.'),
  row('see.settings_client_sources', 'see', 'see_settings', START, 'מקורות הלקוחות', 'רואה מאילו לוחות וגיליונות מגיעים הלקוחות, ואת מיפוי העמודות שלהם.'),
  row('see.settings_staff', 'see', 'see_settings', START, 'רשימת הצוות', 'רואה את רשימת אנשי הצוות של רואה החשבון.'),

  // ── The data pages for analysis: rows with no personal data ──
  row('data.usage', 'data', 'data', [], 'נתוני שימוש ועלות', 'קורא שורה לכל קריאה למודל: שלב, מודל, טוקנים, עלות ומשך. בלי הבקשה ובלי התשובה.'),
  row('data.clients', 'data', 'data', [], 'נתוני לקוחות והודעות', 'קורא שורה לכל סוכן, לכל לקוח ולכל הודעה: מצב ותאריכים. בלי שם, טלפון או תוכן ההודעה.'),
  row('data.documents', 'data', 'data', [], 'נתוני מסמכים וקבצים', 'קורא שורה לכל מסמך, לכל אירוע של מסמך ולכל קובץ: סוג, מצב ותאריכים. בלי שם הקובץ ובלי התוכן שלו.'),
  row('data.downloads', 'data', 'data', [], 'נתוני הורדות מאתרים', 'קורא שורה לכל הורדה מאתר חיצוני: האתר, התוצאה והתאריכים.'),

  // ── Actions in a workspace under "view as" ──
  row('ws.client.add', 'workspace', 'ws_clients', CLIENTS, 'הוספת לקוח', 'מוסיף לקוח לרשימה.'),
  row('ws.client.edit', 'workspace', 'ws_clients', ['see.client_details'], 'עריכת פרטי לקוח', 'משנה את הפרטים של לקוח ואת מועד סיום האיסוף שלו.'),
  row('ws.client.whatsapp', 'workspace', 'ws_clients', ['see.client_details'], 'הפעלה וכיבוי של WhatsApp ללקוח', 'מפעיל או מכבה את ה-WhatsApp של לקוח.'),
  row('ws.client.delete', 'workspace', 'ws_clients', CLIENTS, 'מחיקת לקוח', 'מוחק לקוח מהרשימה.'),
  row('ws.documents.edit', 'workspace', 'ws_clients', ['see.documents'], 'שינוי שורת מסמך', 'משנה שורת מסמך של לקוח: נדרש או לא, אישור, פתיחה מחדש, הסרה.'),
  row('ws.test_client.add', 'workspace', 'ws_clients', ['see.test_clients'], 'יצירת לקוח בדיקה', 'יוצר לקוח בדיקה.'),
  row('ws.tax_advisor.reread', 'workspace', 'ws_clients', CLIENTS, 'קריאה מחדש של עמודת יועץ המס', 'מריץ קריאה מחדש של עמודת יועץ המס מהלוח.'),
  row('ws.conversation.pause', 'workspace', 'ws_conversation', CONVERSATION, 'השהיה והמשך של שיחה', 'משהה שיחה וממשיך אותה, כולל שחרור של הודעה ראשונה שמחכה לאישור.'),
  row('ws.conversation.send', 'workspace', 'ws_conversation', CONVERSATION, 'שליחה מיידית וניסיון חוזר', 'שולח עכשיו הודעה מתוזמנת, ומנסה שוב שליחה שנכשלה.'),
  row('ws.conversation.redraft', 'workspace', 'ws_conversation', CONVERSATION, 'בקשת טיוטה חדשה', 'מבקש מהסוכן טיוטה חדשה.'),
  row('ws.team_question.answer', 'workspace', 'ws_conversation', ['see.team_questions'], 'מענה לשאלה של הסוכן', 'עונה על שאלה שהסוכן שאל את הצוות, או סוגר אותה.'),
  row('ws.client_sources.edit', 'workspace', 'ws_settings', ['see.settings_client_sources'], 'שינוי מקורות הלקוחות', 'בוחר מאילו לוחות וגיליונות מגיעים הלקוחות, ואת מיפוי העמודות.'),
  row('ws.client_sources.import', 'workspace', 'ws_settings', ['see.settings_client_sources'], 'ייבוא לקוחות עכשיו', 'מריץ ייבוא של לקוחות מהמקורות עכשיו.'),
  row('ws.kickoff_link.see', 'workspace', 'ws_settings', ['see.settings_client_sources'], 'קישור ההפעלה של סוכן', 'רואה ומעתיק את קישור ההפעלה של סוכן.'),
  row('ws.integrations.edit', 'workspace', 'ws_settings', ['see.settings_connections'], 'חיבור וניתוק של monday ו-Google', 'מחבר ומנתק את monday ואת Google.'),
  row('ws.whatsapp_business.edit', 'workspace', 'ws_settings', ['see.settings_connections'], 'חיבור וניתוק של WhatsApp Business', 'מחבר ומנתק את חשבון ה-WhatsApp Business.'),
  row('ws.staff.edit', 'workspace', 'ws_settings', ['see.settings_staff'], 'הוספה והסרה של אנשי צוות', 'מוסיף ומסיר אנשי צוות של רואה החשבון.'),

  // ── Actions of the admin dashboard ──
  // The dashboards the admins push (openspec `admin-dashboards`): each action covers every dashboard, whoever created it.
  row('dashboards.create', 'action', 'act_dashboards', DASHBOARDS, 'העלאת דשבורד חדש', 'מעלה דשבורד חדש: קובץ HTML שנבנה עם Claude Code. הדשבורד מוצג לכל מי שרואה את מסך הדשבורדים.'),
  row('dashboards.edit', 'action', 'act_dashboards', DASHBOARDS, 'החלפת דשבורד קיים', 'מחליף את הקובץ של כל דשבורד, גם של אדם אחר, ומוריד את הקובץ השמור שלו.'),
  row('dashboards.delete', 'action', 'act_dashboards', DASHBOARDS, 'מחיקת דשבורד', 'מוחק כל דשבורד, גם של אדם אחר.'),
  row('accountants.add', 'action', 'act_accountants', ACC, 'הוספת רואה חשבון', 'מוסיף רואה חשבון לרשימה ומפעיל את החשבון שלו.'),
  row('accountants.rename', 'action', 'act_accountants', ACC, 'שינוי השם בעברית', 'משנה את השם בעברית של רואה חשבון.'),
  row('accountants.deactivate', 'action', 'act_accountants', ACC, 'ביטול גישה של רואה חשבון', 'מבטל את הגישה של רואה חשבון. הנתונים שלו נשארים.'),
  row('accountants.delete', 'action', 'act_accountants', ACC, 'מחיקת חשבון של רואה חשבון', 'מוחק את החשבון של רואה חשבון.'),
  row('agents.enable', 'action', 'act_agents', ACC, 'הפעלת סוג סוכן', 'מפעיל סוג סוכן לרואה חשבון.'),
  row('agents.disable', 'action', 'act_agents', ACC, 'השבתת סוכן', 'משבית סוכן של רואה חשבון.'),
  row('agents.email', 'action', 'act_agents', ACC, 'כתובת האימייל של סוכן', 'קובע את כתובת האימייל של סוכן.'),
  row('agents.tax_year', 'action', 'act_agents', ACC, 'שנת המס של סוכן', 'קובע את שנת המס של סוכן.'),
  row('agents.collection_window', 'action', 'act_agents', ACC, 'חלון האיסוף של סוכן', 'קובע כמה ימים הסוכן אוסף מסמכים.'),
  row('agents.first_message_approval', 'action', 'act_agents', ACC, 'אישור ההודעה הראשונה', 'מפעיל או מכבה את האישור של ההודעה הראשונה לפני שליחה.'),
  row('agents.review_mode', 'action', 'act_agents', ACC, 'בדיקה של כל הודעה', 'מפעיל או מכבה את הבדיקה של כל הודעה לפני שליחה.'),
  row('agents.pause', 'action', 'act_agents', ACC, 'עצירת השליחה של סוכן', 'עוצר ומחדש את כל השליחה של סוכן אחד.'),
  row('agents.logo', 'action', 'act_agents', ACC, 'התמונה של סוכן', 'קובע ומסיר את התמונה של סוכן.'),
  row('anthropic_keys.edit', 'action', 'act_keys', ACC, 'שמירה והסרה של מפתחות', 'שומר ומסיר את מפתחות Anthropic של רואה חשבון, ורואה את הרמז של מפתח שמור.'),
  row('anthropic_keys.check', 'action', 'act_keys', ACC, 'בדיקת מפתח', 'בודק מפתח שמור מול Anthropic.'),
  row('wa.assign', 'action', 'act_whatsapp', ACC, 'שיוך מספר קיים לסוכן', 'נותן לסוכן מספר WhatsApp קיים.'),
  row('wa.buy', 'action', 'act_whatsapp', ACC, 'קניית מספר חדש', 'קונה מספר WhatsApp חדש. הפעולה עולה כסף.'),
  row('wa.detach', 'action', 'act_whatsapp', ACC, 'ניתוק מספר מסוכן', 'מנתק מספר WhatsApp מסוכן.'),
  row('wa.release', 'action', 'act_whatsapp', [], 'החזרת מספר ל-Twilio', 'מחזיר מספר ל-Twilio.', ['screen.accountants', 'screen.twilio']),
  row('wa.templates', 'action', 'act_whatsapp', ACC, 'תבניות WhatsApp', 'מוסיף ומסיר תבניות WhatsApp.'),
  row('site_access.route', 'action', 'act_site_access', ['screen.site_access'], 'מסלול הגישה לאתר', 'קובע לכל אתר אם הסוכן ניגש אליו דרך הפרוקסי או ישירות.'),
  row('alerts.ack', 'action', 'act_audit', ['screen.audit'], 'סימון התראה כטופלה', 'מסמן התראה כטופלה.'),
  row('review.approve', 'action', 'act_review', ['screen.review'], 'אישור הודעה', 'מאשר הודעה שמחכה, והיא נשלחת.'),
  row('review.regenerate', 'action', 'act_review', ['screen.review'], 'בקשת טיוטה חדשה להודעה', 'מבקש טיוטה חדשה להודעה שמחכה.'),
  row('review.pause_client', 'action', 'act_review', ['screen.review'], 'עצירת לקוח מתור הבדיקה', 'עוצר ומחדש לקוח אחד מתוך תור הבדיקה.'),
  row('model_testing.rerun', 'action', 'act_model_testing', ['screen.model_testing'], 'הרצה חוזרת במודל אחר', 'שולח קריאה שוב למודל אחר. הפעולה עולה כסף.'),
  row('model_testing.remove', 'action', 'act_model_testing', ['screen.model_testing'], 'הסרת קריאה מהבדיקה', 'מסיר קריאה ממסך בדיקת המודלים.'),
  row('model_testing.judge', 'action', 'act_model_testing', ['screen.model_testing'], 'שמירת תוצאות הבדיקות', 'שומר את תשובות השופט, ומסמן בדיקה כנכונה או כשגויה.'),
  row('agent_types.models', 'action', 'act_agent_types', ['screen.agent_types'], 'המודלים של השלבים', 'קובע לכל שלב את המודל, את מודל הגיבוי ואת משך המטמון.'),
  row('agent_types.judge_mode', 'action', 'act_agent_types', ['screen.agent_types'], 'מצב שופט ההודעות', 'קובע את מצב שופט ההודעות: כבוי, רישום בלבד או חוסם.'),
  row('agent_types.forms', 'action', 'act_agent_types', ['screen.agent_types'], 'טופסי ה-WhatsApp של השאלות', 'קובע את טופס ה-WhatsApp של שאלה.'),
  row('settings.kill_switch', 'action', 'act_settings', ['screen.settings'], 'עצירת חירום', 'מפעיל או מכבה את עצירת החירום של כל הסוכנים.'),
  row('settings.budget', 'action', 'act_settings', ['screen.settings'], 'תקרת ההוצאה', 'קובע את תקרת ההוצאה על המודלים.'),
  row('settings.message_timing', 'action', 'act_settings', ['screen.settings'], 'ההמתנות בין הודעות', 'קובע את ההמתנות בין ההודעות.'),
  row('settings.logo', 'action', 'act_settings', ['screen.settings'], 'התמונה של האפליקציה', 'קובע ומסיר את התמונה של האפליקציה.'),
  row('settings.tied_rows_repair', 'action', 'act_settings', ['screen.settings'], 'תיקון שורות מסמכים', 'מפעיל את התיקון של שורות מסמכים שיש להן קובץ ולא נבדקו.'),
  row('outage.probe', 'action', 'act_general', [], 'בדיקה מחדש של ספק מודלים', 'מנסה עכשיו שוב ספק מודלים שהמערכת עצרה את הקריאות אליו.'),
];

const ROWS_BY_KEY: ReadonlyMap<string, PermissionRow> = new Map(PERMISSIONS.map((p) => [p.key, p]));

export const PERMISSION_KEYS: readonly string[] = PERMISSIONS.map((p) => p.key);

export function isPermissionKey(key: unknown): key is string {
  return typeof key === 'string' && ROWS_BY_KEY.has(key);
}

export function permissionRow(key: string): PermissionRow | undefined {
  return ROWS_BY_KEY.get(key);
}

/** The rows a key needs that the set does not hold: every `requires`, and one `requiresAny` when none is held. */
function missingFor(row: PermissionRow, held: ReadonlySet<string>): string[] {
  const missing = row.requires.filter((key) => !held.has(key));
  if (row.requiresAny && !row.requiresAny.some((key) => held.has(key))) missing.push(row.requiresAny[0]!);
  return missing;
}

/** The set with every row its rows need, and the rows those need (what the person page does on a switch). Unknown keys are dropped. */
export function closeUnder(keys: Iterable<string>): string[] {
  const held = new Set([...keys].filter(isPermissionKey));
  for (let added = true; added; ) {
    added = false;
    for (const key of [...held]) {
      for (const needed of missingFor(ROWS_BY_KEY.get(key)!, held)) {
        held.add(needed);
        added = true;
      }
    }
  }
  return PERMISSION_KEYS.filter((key) => held.has(key));
}

/** The keys of the set whose needed rows are missing. Empty = the set may be saved. */
export function brokenRequires(keys: Iterable<string>): string[] {
  const held = new Set(keys);
  return [...held].filter((key) => {
    const found = ROWS_BY_KEY.get(key);
    return found !== undefined && missingFor(found, held).length > 0;
  });
}

/**
 * "Sees everything, changes nothing": every screen, the "view as" row, every
 * reading row and every analysis data row. What the read-only admin of
 * migration 116 had, and the data rows migration 118 gave him.
 */
export const PRESET_SEES_EVERYTHING: readonly string[] = PERMISSIONS.filter(
  (p) => p.group === 'screen' || p.group === 'view_as' || p.group === 'see' || p.group === 'data',
).map((p) => p.key);
