// Fictional data of one group of screens (openspec `visual-permissions`). See ./accountants.ts for the pattern.
// The page of a client: its tabs and its conversation (tasks 5.2 and 5.3).
//
// One small world, the same one the admin side shows (./llm.ts, ./workspace.ts):
//   - Uri is the main client: a conversation of twelve messages, three received
//     files, a document list with a row in every status, one open and one closed
//     team question, and a message that waits for its time;
//   - Shira is complete, Alon is paused with a preserved message, the test
//     client has only its first message, and Maya is the client of the annual
//     report agent, with her answers to its questionnaire.
// The LLM calls are the ten calls of ./llm.ts, with the same ids, times, models
// and tokens: a call that opens from the conversation or from a cost tab is
// answered by that file (`/admin/llm-calls/:callId`), which knows no other id.
import type {
  AdminConversation,
  AdminConversationMessage,
  AdminConversationStep,
  ClientAnswer,
  ClientDocument,
  ClientFile,
  DocumentStatus,
  LlmCallSummary,
  Message,
  NextScheduled,
  QuestionnaireState,
  StepFile,
  TeamQuestion,
  WorkspaceApi,
} from '../../api';
import type { Fixture } from '../sampleTransport';
import { ACCOUNTANT_ID, AGENT_ID, daysAgo, daysAhead, minutesAgo, SAMPLE_TAX_YEAR } from './people';
import { CLIENT_ID, SAMPLE_CLIENTS, sampleClient } from './workspace';

/** What the page of one client loads first. */
interface ClientPage {
  nextScheduled: NextScheduled | null;
  planWaitUntil: string | null;
  documents: ClientDocument[];
  teamQuestions: TeamQuestion[];
  messages: Message[];
  files: ClientFile[];
}

const EMPTY_PAGE: ClientPage = { nextScheduled: null, planWaitUntil: null, documents: [], teamQuestions: [], messages: [], files: [] };

const DANA = { name: 'דנה לוי', email: 'dana.levi@example.com' };
const YEAR_END = `31.12.${SAMPLE_TAX_YEAR}`;

/** An id of the sample: a fixed first part per kind of thing, and a number. */
const idOf = (kind: string, n: number): string => `00000000-0000-4000-8000-${kind}${String(n).padStart(4, '0')}`;
const messageId = (n: number) => idOf('0000000d', n);
/** The documents and the files share the numbers of ./llm.ts: 1 and 2 are the two list items of Uri, 11 is his bank file. */
const itemId = (n: number) => idOf('0000000f', n);
const stepId = (n: number) => idOf('00000005', n);
const runId = (n: number) => idOf('00000009', n);
const callId = (n: number) => idOf('0000000c', n);

/** A time some seconds after another. */
const later = (iso: string, seconds: number): string => new Date(Date.parse(iso) + seconds * 1000).toISOString();

// ---------------------------------------------------------------------------
// Conversations: the messages and the files that came with them
// ---------------------------------------------------------------------------

/** A file a client sent with a message. */
interface FileSeed {
  n: number;
  filename: string;
  /** The list item the file check matched, by its number; null when it matched none. */
  document: number | null;
  kind: string;
  summary: string;
  bytes: number;
}

/** One message of a conversation, in the order it was sent. */
interface Line {
  from: 'agent' | 'client';
  at: string;
  text: string;
  /** A template, or the control of a question: the client saw these answers to choose from. */
  options?: string[];
  questionKey?: string;
  reasoning?: string;
  files?: FileSeed[];
}

const agent = (at: string, text: string, more: Partial<Line> = {}): Line => ({ from: 'agent', at, text, ...more });
const client = (at: string, text: string, more: Partial<Line> = {}): Line => ({ from: 'client', at, text, ...more });
const pdf = (n: number, filename: string, document: number | null, kind: string, summary: string, bytes: number): FileSeed => ({ n, filename, document, kind, summary, bytes });

/** The messages and the files of one client. Message numbers start at `first`. */
function conversation(clientId: string, clientName: string, first: number, lines: Line[]): { messages: Message[]; files: ClientFile[] } {
  const messages: Message[] = [];
  const files: ClientFile[] = [];
  lines.forEach((line, i) => {
    const id = messageId(first + i);
    const outbound = line.from === 'agent';
    messages.push({
      id,
      client_id: clientId,
      direction: outbound ? 'outbound' : 'inbound',
      status: outbound ? 'sent' : 'received',
      channel: 'whatsapp',
      subject: '',
      body: line.text,
      reasoning: line.reasoning ?? null,
      question_key: line.questionKey ?? null,
      wa_content_sid: outbound && line.options ? 'HXsample' : null,
      offered_options: outbound && line.options ? line.options.map((label, at) => ({ id: `option_${at + 1}`, label })) : null,
      blocked: null,
      sent_at: line.at,
      created_at: line.at,
    });
    for (const seed of line.files ?? [])
      files.push({
        id: itemId(seed.n),
        client_id: clientId,
        message_id: id,
        client_document_id: seed.document === null ? null : itemId(seed.document),
        filename: seed.filename,
        label: null,
        content_type: 'application/pdf',
        size_bytes: String(seed.bytes),
        analysis_status: 'done',
        analysis: {
          document_kind: seed.kind,
          summary: seed.summary,
          tax_year: String(SAMPLE_TAX_YEAR),
          subject_name: clientName,
          matched_document_id: seed.document === null ? null : itemId(seed.document),
          legible: true,
          confidence: seed.document === null ? 'low' : 'high',
        },
        blocked: null,
        parent_file_id: null,
        page_from: null,
        page_to: null,
        page_list: null,
        analyzed_at: later(line.at, 90),
        created_at: line.at,
      });
  });
  return { messages, files };
}

/** A message that waits for its time. */
const scheduled = (scheduledFor: string, body: string, more: Partial<NextScheduled> = {}): NextScheduled => ({
  scheduledFor,
  sendFailedAt: null,
  reviewPending: false,
  heldAt: null,
  channel: 'whatsapp',
  subject: null,
  body,
  reasoning: null,
  fixedReminder: false,
  ...more,
});

// ---------------------------------------------------------------------------
// Document lists
// ---------------------------------------------------------------------------

/** The verdict of the file check on an approved file. */
const verified = (issuer: string, subject: string, label: string, value: number): ClientDocument['verification'] => ({
  passed: true,
  attempts: 1,
  reasons: [],
  extracted: { issuer, subject_name: subject, as_of_date: `${SAMPLE_TAX_YEAR}-12-31`, amounts: [{ label, value, currency: 'ILS' }] },
});

/** The list of one client: `row` makes one item, with the type key of the agent's own list of document types. */
function documentList(clientId: string, createdAt: string) {
  return (n: number, typeKey: string, name: string, status: DocumentStatus, more: Partial<ClientDocument> = {}): ClientDocument => ({
    id: itemId(n),
    client_id: clientId,
    name,
    description: null,
    status,
    type_key: typeKey,
    verification: null,
    replaced_by: null,
    resolution_evidence: null,
    created_at: createdAt,
    updated_at: createdAt,
    ...more,
  });
}

// ---------------------------------------------------------------------------
// Uri: the main client of the capital declaration agent
// ---------------------------------------------------------------------------

const URI = { id: CLIENT_ID.uri, name: 'אורי בן דוד' };
const URI_BANK_FILE = 'אישור יתרה - בנק לדוגמה.pdf';
/** The messages of Uri the other parts of his page point at. */
const URI_MESSAGE = { contract: messageId(4), bankFile: messageId(8), vehicle: messageId(10), last: messageId(12) };

const URI_TALK = conversation(URI.id, URI.name, 1, [
  agent(daysAgo(12, 10, 5), `שלום אורי, כאן העוזר הדיגיטלי של משרד דנה לוי.\nאאסוף ממך כאן את המסמכים להצהרת ההון ליום ${YEAR_END}. אפשר להתחיל?`, { options: ['מתחילים', 'לא מעוניין'] }),
  client(daysAgo(12, 10, 42), 'היי, כן. מה צריך לשלוח?'),
  agent(daysAgo(12, 10, 45), 'מצוין, תודה. לפי השאלון שמילאת נצטרך אישור יתרה מבנק לדוגמה, דוח שנתי מקרן הפנסיה לדוגמה, את חוזה הרכישה של הדירה ואת פרטי הרכב.\nאפשר להתחיל בחוזה הרכישה של הדירה?'),
  client(daysAgo(9, 18, 20), 'מצרף את חוזה הרכישה ועוד דף שסרקתי. יש לי גם קרן השתלמות, צריך ממנה משהו?', {
    files: [
      pdf(12, 'חוזה רכישה - דירה.pdf', 4, 'חוזה רכישה', 'חוזה רכישה של דירה (טקסט לדוגמה).', 2_412_544),
      pdf(13, 'סריקה 0412.pdf', null, 'מסמך לא מזוהה', 'דף סרוק שלא מתאים לאף מסמך ברשימה (טקסט לדוגמה).', 318_464),
    ],
  }),
  agent(daysAgo(9, 18, 24), 'תודה אורי, קיבלתי את חוזה הרכישה. לגבי קרן ההשתלמות אני בודק מול המשרד וחוזר אליך.'),
  agent(daysAgo(8, 9, 15), 'בדקתי מול המשרד: נצטרך גם את הדוח השנתי המקוצר של קרן ההשתלמות לדוגמה, עם אישור מס להצהרת הון. הוספתי אותו לרשימה.'),
  agent(daysAgo(5, 9, 30), `שלום אורי, תזכורת קטנה: עדיין מחכים לאישור היתרה מבנק לדוגמה ליום ${YEAR_END}. אפשר לשלוח צילום או קובץ.`),
  client(daysAgo(2, 9, 8), 'מצרף את אישור היתרה מהבנק.', {
    files: [pdf(11, URI_BANK_FILE, 1, 'אישור יתרות בנק', `אישור יתרות ליום ${YEAR_END} מבנק לדוגמה (טקסט לדוגמה).`, 184_320)],
  }),
  agent(daysAgo(2, 9, 14), 'שלום אורי, קיבלנו את אישור היתרה מבנק לדוגמה, והוא אושר. נשאר לנו רק הדוח השנתי מקרן הפנסיה לדוגמה. אפשר לשלוח אותו?', {
    reasoning: 'קובץ אחד אושר, ופריט אחד ברשימה עדיין פתוח.',
  }),
  client(minutesAgo(185), 'דרך אגב, את הרכב קניתי ב-2021 ב-85,000 ש"ח ואין לי קבלה. זה בסדר?'),
  agent(minutesAgo(178), 'תודה, רשמתי את פרטי הרכב כפי שמסרת. את השאלה על הקבלה העברתי לדנה מהמשרד, ואעדכן כשתהיה תשובה.'),
  client(minutesAgo(95), 'תודה, אשלח את הדוח של קרן הפנסיה עד סוף השבוע.'),
]);

const uriRow = documentList(URI.id, daysAgo(12));
const URI_DOCUMENTS: ClientDocument[] = [
  uriRow(1, 'bank_balance', 'אישור יתרה, בנק לדוגמה', 'approved', { verification: verified('בנק לדוגמה', URI.name, 'יתרה', 48_250), updated_at: daysAgo(2, 9, 12) }),
  uriRow(2, 'pension_provident', 'דוח שנתי, קרן פנסיה לדוגמה', 'pending'),
  uriRow(3, 'study_fund', 'דוח שנתי, קרן השתלמות לדוגמה', 'pending', { description: 'הדוח השנתי המקוצר, עם אישור מס להצהרת הון.', created_at: daysAgo(8, 9, 14) }),
  uriRow(4, 'real_estate', 'חוזה רכישה, דירה ברחוב הדוגמה 1', 'collected', {
    verification: { passed: false, stalled: true, attempts: 3, reasons: ['בקובץ חסר עמוד החתימות'] },
    updated_at: daysAgo(9, 18, 23),
  }),
  uriRow(5, 'vehicle', 'רכב פרטי, הצהרת הלקוח', 'stated', {
    resolution_evidence: {
      source: 'chat_vehicle',
      statements: [{ message_id: URI_MESSAGE.vehicle, quote: 'את הרכב קניתי ב-2021 ב-85,000 ש"ח ואין לי קבלה' }],
      facts: { production_year: 2021, purchase_cost: 85_000, currency: 'ILS' },
    },
    updated_at: minutesAgo(180),
  }),
  uriRow(6, 'mortgage_balance', 'אישור יתרת משכנתא, בנק לדוגמה', 'pending'),
  uriRow(7, 'contents_insurance', 'פוליסת ביטוח תכולה', 'claimed', { description: 'הלקוח מסר שהעביר את הפוליסה למשרד.' }),
  uriRow(8, 'prior_declaration', 'הצהרת הון קודמת', 'approved', { description: 'נמצאת בתיק המשרד.' }),
  uriRow(9, 'securities_portfolio', 'תיק ניירות ערך', 'unresolved'),
  // Marked by hand: the list holds it, and the documents card shows no "not required" row.
  uriRow(10, 'loan_taken', 'אישור יתרת הלוואה', 'not_required'),
];

const URI_QUESTIONS: TeamQuestion[] = [
  {
    id: idOf('0000000e', 1),
    question: 'הלקוח מסר את עלות הרכב ואת שנת הרכישה, ואין בידיו קבלה. האם ההצהרה שלו מספיקה, או שצריך לבקש מסמך נוסף?',
    reason: 'אין לי כלל שמכריע מתי הצהרה בלי קבלה מספיקה ללקוח הזה.',
    evidenceMessageId: URI_MESSAGE.vehicle,
    askedAt: minutesAgo(180),
    toEmail: DANA.email,
    toName: DANA.name,
    toMatch: 'accountant',
    closedHow: null,
    closedText: null,
    closedAt: null,
    closedByName: null,
  },
  {
    id: idOf('0000000e', 2),
    question: 'הלקוח שאל אם נדרש מסמך מקרן ההשתלמות שלו. היא לא הופיעה בשאלון. להוסיף אותה לרשימה?',
    reason: 'הקרן לא הופיעה בשאלון שהלקוח מילא.',
    evidenceMessageId: URI_MESSAGE.contract,
    askedAt: daysAgo(9, 18, 23),
    toEmail: DANA.email,
    toName: DANA.name,
    toMatch: 'accountant',
    closedHow: 'answered',
    closedText: 'כן. צריך את הדוח השנתי המקוצר של הקרן, עם אישור מס להצהרת הון.',
    closedAt: daysAgo(8, 9, 10),
    closedByName: DANA.name,
  },
];

const URI_PAGE: ClientPage = {
  nextScheduled: scheduled(daysAhead(1, 9, 30), 'שלום אורי, תודה על העדכון. כשהדוח השנתי של קרן הפנסיה לדוגמה יהיה אצלך, אפשר לשלוח אותו כאן. נשאר לנו גם הדוח של קרן ההשתלמות.', {
    reasoning: 'הלקוח כתב שישלח את הדוח עד סוף השבוע, ולכן ההודעה הבאה היא תזכורת קצרה.',
  }),
  planWaitUntil: null,
  documents: URI_DOCUMENTS,
  teamQuestions: URI_QUESTIONS,
  ...URI_TALK,
};

// ---------------------------------------------------------------------------
// Shira: a client whose collection is complete
// ---------------------------------------------------------------------------

const SHIRA = { id: CLIENT_ID.shira, name: 'שירה גולן' };

const SHIRA_TALK = conversation(SHIRA.id, SHIRA.name, 101, [
  agent(daysAgo(30, 10, 5), `שלום שירה, כאן העוזר הדיגיטלי של משרד דנה לוי.\nאאסוף ממך כאן את המסמכים להצהרת ההון ליום ${YEAR_END}. אפשר להתחיל?`, { options: ['מתחילים', 'לא מעוניינת'] }),
  client(daysAgo(30, 12, 30), 'שלום, אפשר להתחיל.'),
  agent(daysAgo(30, 12, 32), 'תודה שירה. נתחיל באישור היתרה מבנק לדוגמה. אפשר לשלוח אותו כאן כקובץ או כצילום.'),
  client(daysAgo(29, 9, 15), 'מצרפת את אישור היתרה.', { files: [pdf(111, 'אישור יתרה בנק.pdf', 101, 'אישור יתרות בנק', 'אישור יתרות מבנק לדוגמה (טקסט לדוגמה).', 201_728)] }),
  agent(daysAgo(29, 9, 19), 'תודה, אישור היתרה התקבל ואושר. הבא בתור: הדוח השנתי של קרן הפנסיה לדוגמה.'),
  client(daysAgo(27, 20, 40), 'הנה הדוח של הפנסיה.', { files: [pdf(112, 'דוח שנתי פנסיה.pdf', 102, 'דוח שנתי של קרן פנסיה', 'דוח שנתי מקוצר עם אישור מס להצהרת הון (טקסט לדוגמה).', 412_672)] }),
  agent(daysAgo(27, 20, 44), 'התקבל ואושר, תודה. נשאר גם הדוח השנתי המקוצר של קרן ההשתלמות לדוגמה.'),
  client(daysAgo(24, 8, 50), 'זה של קרן ההשתלמות.', { files: [pdf(113, 'קרן השתלמות דוח שנתי.pdf', 103, 'דוח שנתי של קרן השתלמות', 'דוח שנתי מקוצר עם אישור מס להצהרת הון (טקסט לדוגמה).', 389_120)] }),
  agent(daysAgo(24, 8, 54), 'מעולה, גם הוא אושר. עכשיו מסמכי הדירה: אפשר לשלוח את חוזה הרכישה?'),
  agent(daysAgo(20, 9, 30), 'שלום שירה, תזכורת קטנה לגבי חוזה הרכישה של הדירה.'),
  client(daysAgo(18, 19, 10), 'מצאתי את החוזה.', { files: [pdf(114, 'חוזה רכישה.pdf', 104, 'חוזה רכישה', 'חוזה רכישה של דירה (טקסט לדוגמה).', 2_904_064)] }),
  agent(daysAgo(18, 19, 15), 'תודה, החוזה אושר. נשארו אישור יתרת המשכנתא ורישיון הרכב.'),
  client(daysAgo(12, 13, 5), 'אישור יתרת המשכנתא מצורף.', { files: [pdf(115, 'יתרת משכנתא.pdf', 105, 'אישור יתרת משכנתא', 'אישור יתרת משכנתא מבנק לדוגמה (טקסט לדוגמה).', 156_672)] }),
  agent(daysAgo(12, 13, 9), 'התקבל ואושר. נשאר רק רישיון הרכב.'),
  client(daysAgo(7, 18, 20), 'רישיון הרכב.', { files: [pdf(116, 'רישיון רכב.pdf', 106, 'רישיון רכב', 'רישיון רכב על שם הלקוחה (טקסט לדוגמה).', 98_304)] }),
  agent(daysAgo(7, 18, 24), 'תודה שירה, גם הרישיון אושר.'),
  client(daysAgo(3, 16, 18), 'שלחתי את כל מה שביקשתם. יש עוד משהו?'),
  agent(daysAgo(3, 16, 21), 'שלום שירה, תודה על המסמכים. נשארה שאלה אחת: האם יש לך חשבון בנק נוסף שלא הופיע בשאלון?'),
  client(daysAgo(3, 16, 25), 'לא, רק החשבון הזה.'),
  agent(daysAgo(3, 16, 27), 'תודה רבה שירה. כל המסמכים להצהרת ההון התקבלו ואושרו, והתיק עבר למשרד דנה לוי להמשך הטיפול.'),
]);

const shiraRow = documentList(SHIRA.id, daysAgo(30));
const SHIRA_PAGE: ClientPage = {
  ...EMPTY_PAGE,
  documents: [
    shiraRow(101, 'bank_balance', 'אישור יתרה, בנק לדוגמה', 'approved', { verification: verified('בנק לדוגמה', SHIRA.name, 'יתרה', 23_900) }),
    shiraRow(102, 'pension_provident', 'דוח שנתי, קרן פנסיה לדוגמה', 'approved', { verification: verified('קרן פנסיה לדוגמה', SHIRA.name, 'סך ההפקדות', 141_300) }),
    shiraRow(103, 'study_fund', 'דוח שנתי, קרן השתלמות לדוגמה', 'approved', { verification: verified('קרן השתלמות לדוגמה', SHIRA.name, 'סך ההפקדות', 62_480) }),
    shiraRow(104, 'real_estate', 'חוזה רכישה, דירה ברחוב הדוגמה 7', 'approved'),
    shiraRow(105, 'mortgage_balance', 'אישור יתרת משכנתא, בנק לדוגמה', 'approved', { verification: verified('בנק לדוגמה', SHIRA.name, 'יתרת קרן', 612_000) }),
    shiraRow(106, 'vehicle', 'רישיון רכב, רכב פרטי', 'approved'),
    shiraRow(107, 'contents_insurance', 'פוליסת ביטוח תכולה', 'approved', { description: 'נמסרה למשרד.' }),
    shiraRow(108, 'prior_declaration', 'הצהרת הון קודמת', 'approved', { description: 'נמצאת בתיק המשרד.' }),
  ],
  ...SHIRA_TALK,
};

// ---------------------------------------------------------------------------
// Alon: a paused client, with a message that was kept
// ---------------------------------------------------------------------------

const ALON = { id: CLIENT_ID.alon, name: 'אלון שגיא' };

const ALON_TALK = conversation(ALON.id, ALON.name, 201, [
  agent(daysAgo(8, 10, 10), `שלום אלון, כאן העוזר הדיגיטלי של משרד דנה לוי.\nאאסוף ממך כאן את המסמכים להצהרת ההון ליום ${YEAR_END}. אפשר להתחיל?`, { options: ['מתחילים', 'לא מעוניין'] }),
  agent(daysAgo(6, 9, 30), 'שלום אלון, רק מוודא שההודעה הקודמת הגיעה אליך. אפשר להמשיך כאן?', { options: ['ממשיכים'] }),
  client(daysAgo(5, 11, 38), 'מילאתי את השאלון. מה השלב הבא?'),
  agent(daysAgo(5, 11, 41), `שלום אלון, תודה על התשובות לשאלון. השלב הבא הוא אישור יתרה ליום ${YEAR_END} מבנק לדוגמה. אפשר לשלוח צילום או קובץ?`),
]);

const alonRow = documentList(ALON.id, daysAgo(8));
const ALON_PAGE: ClientPage = {
  ...EMPTY_PAGE,
  // The message waits for the admin (the review screen lists it) and its time has passed; a paused client shows none of it.
  nextScheduled: scheduled(minutesAgo(40), `שלום אלון, תודה על התשובות לשאלון.\nכדי להתקדם נצטרך אישור יתרה ליום ${YEAR_END} מבנק לדוגמה. אפשר לשלוח צילום או קובץ.`, {
    reviewPending: true,
    heldAt: minutesAgo(40),
    reasoning: 'השאלון הושלם, ועדיין לא התקבל אף מסמך.',
  }),
  documents: [
    alonRow(201, 'bank_balance', 'אישור יתרה, בנק לדוגמה', 'pending'),
    alonRow(202, 'pension_provident', 'דוח שנתי, קרן פנסיה לדוגמה', 'pending'),
    alonRow(203, 'real_estate', 'חוזה רכישה, דירה ברחוב הדוגמה 12', 'pending'),
    alonRow(204, 'mortgage_balance', 'אישור יתרת משכנתא, בנק לדוגמה', 'pending'),
    alonRow(205, 'study_fund', 'דוח שנתי, קרן השתלמות', 'unresolved'),
    alonRow(206, 'securities_portfolio', 'תיק ניירות ערך', 'unresolved'),
    alonRow(207, 'prior_declaration', 'הצהרת הון קודמת', 'approved', { description: 'נמצאת בתיק המשרד.' }),
  ],
  ...ALON_TALK,
};

// ---------------------------------------------------------------------------
// The test client: only its first message
// ---------------------------------------------------------------------------

const TEST = { id: CLIENT_ID.test, name: 'לקוח בדיקה' };

const testRow = documentList(TEST.id, daysAgo(1));
const TEST_PAGE: ClientPage = {
  ...EMPTY_PAGE,
  nextScheduled: scheduled(daysAhead(1, 11, 0), 'שלום, רק מוודא שההודעה הקודמת הגיעה אליך. אפשר להמשיך כאן?', { reasoning: 'הלקוח עוד לא ענה להודעה הראשונה.' }),
  documents: [
    testRow(301, 'bank_balance', 'אישור יתרות בנק', 'unresolved'),
    testRow(302, 'pension_provident', 'אישור יתרות קופות גמל ופנסיה', 'unresolved'),
    testRow(303, 'study_fund', 'אישור יתרת קרן השתלמות', 'unresolved'),
    testRow(304, 'real_estate', 'מסמכי נכס נדל"ן', 'unresolved'),
    testRow(305, 'vehicle', 'מסמכי כלי רכב', 'unresolved'),
    testRow(306, 'mortgage_balance', 'אישור יתרת משכנתא', 'unresolved'),
  ],
  ...conversation(TEST.id, TEST.name, 301, [
    agent(daysAgo(1, 12, 0), `שלום, כאן העוזר הדיגיטלי של משרד דנה לוי.\nאאסוף ממך כאן את המסמכים להצהרת ההון ליום ${YEAR_END}. אפשר להתחיל?`, { options: ['מתחילים', 'לא מעוניין'] }),
  ]),
};

// ---------------------------------------------------------------------------
// Maya: the client of the annual report agent
// ---------------------------------------------------------------------------

const MAYA = { id: CLIENT_ID.maya, name: 'מאיה רוזן' };
const MAYA_MESSAGE = { maritalStatus: messageId(1104) };

const MAYA_TALK = conversation(MAYA.id, MAYA.name, 1101, [
  agent(daysAgo(20, 10, 0), `שלום מאיה, כאן העוזר הדיגיטלי של משרד דנה לוי.\nנכין יחד את הדוח השנתי לשנת ${SAMPLE_TAX_YEAR}: כמה שאלות קצרות, ואחריהן המסמכים. אפשר להתחיל?`, { options: ['מתחילים', 'לא מעוניינת'] }),
  client(daysAgo(16, 14, 12), 'מתחילים'),
  agent(daysAgo(16, 14, 12), `מה היה המצב המשפחתי שלך בסוף שנת המס ${SAMPLE_TAX_YEAR}?`, { options: ['נשוי/אה', 'רווק/ה', 'גרוש/ה', 'אלמן/ה'], questionKey: 'marital_status' }),
  client(daysAgo(16, 14, 13), 'רווק/ה', { questionKey: 'marital_status' }),
  agent(daysAgo(16, 14, 31), 'תודה מאיה, השאלון הושלם. לפי התשובות נצטרך בין השאר את טופס 106, אישור ניהול חשבון בנק, קבלות על תרומות וטופס 867.\nאפשר לשלוח כאן קבצים או צילומים, בקצב שנוח לך.'),
  agent(daysAgo(9, 10, 0), 'שלום מאיה, תזכורת שבועית: עדיין מחכים למסמכים לדוח השנתי. אפשר לשלוח אותם כאן.'),
  client(daysAgo(8, 19, 5), 'מצרפת את מה שיש לי כרגע.', {
    files: [
      pdf(1121, 'אישור ניהול חשבון.pdf', 1102, 'אישור ניהול חשבון בנק', 'אישור ניהול חשבון מבנק לדוגמה (טקסט לדוגמה).', 88_064),
      pdf(1122, 'קבלות תרומות.pdf', 1103, 'קבלות על תרומות', 'שלוש קבלות על תרומות (טקסט לדוגמה).', 642_048),
      pdf(1123, 'אישור שנתי ביטוח חיים.pdf', 1104, 'אישור שנתי על ביטוח חיים', 'אישור שנתי למס הכנסה מחברת ביטוח לדוגמה (טקסט לדוגמה).', 132_096),
      pdf(1124, 'טופס 867.pdf', 1105, 'טופס 867', 'טופס 867 מבנק לדוגמה (טקסט לדוגמה).', 119_808),
    ],
  }),
  agent(daysAgo(8, 19, 10), 'תודה מאיה. ארבעת הקבצים התקבלו ואושרו: אישור ניהול חשבון, הקבלות על התרומות, האישור של ביטוח החיים וטופס 867. נשאר בעיקר טופס 106 מהמעסיק.'),
  agent(daysAgo(2, 10, 0), 'שלום מאיה, תזכורת שבועית: עדיין מחכים לטופס 106 ולשאר המסמכים שנשארו ברשימה.'),
  client(daysAgo(1, 11, 40), 'אשלח את טופס 106 בשבוע הבא.'),
]);

const mayaRow = documentList(MAYA.id, daysAgo(16, 14, 30));
const MAYA_PAGE: ClientPage = {
  ...EMPTY_PAGE,
  // The weekly reminder is a fixed text that code sends, so it has no "new draft" control.
  nextScheduled: scheduled(daysAhead(5, 10, 0), 'שלום מאיה, תזכורת שבועית: עדיין מחכים לטופס 106 ולשאר המסמכים שנשארו ברשימה.', { fixedReminder: true }),
  documents: [
    mayaRow(1101, 'ar_form_106', `טופס 106 לשנת ${SAMPLE_TAX_YEAR}, מעסיק לדוגמה`, 'pending'),
    mayaRow(1102, 'ar_bank_account', 'אישור ניהול חשבון בנק', 'approved'),
    mayaRow(1103, 'ar_donation_receipts', `קבלות על תרומות בשנת ${SAMPLE_TAX_YEAR}`, 'approved'),
    mayaRow(1104, 'ar_life_insurance', 'אישור שנתי, ביטוח חיים לדוגמה', 'approved'),
    mayaRow(1105, 'ar_form_867', 'טופס 867, בנק לדוגמה', 'approved'),
    mayaRow(1106, 'ar_credit_points', 'אישור זכאות לתואר', 'approved', { description: 'נמסר למשרד.' }),
    mayaRow(1107, 'ar_form_867', 'טופס 867, בית השקעות לדוגמה', 'pending'),
    mayaRow(1108, 'ar_ni_benefits', 'אישור ביטוח לאומי על דמי מילואים', 'pending'),
    mayaRow(1109, 'ar_rental_contract', 'חוזה שכירות, הדירה המושכרת', 'claimed', { description: 'הלקוחה מסרה שהחוזה כבר במשרד.' }),
    mayaRow(1110, 'ar_crypto_report', 'דוח שנתי על מטבעות דיגיטליים', 'pending'),
    mayaRow(1111, 'ar_foreign_broker_report', 'דוח שנתי, בית השקעות זר לדוגמה', 'unresolved'),
    mayaRow(1112, 'ar_other', 'אישור על החזר מס משנה קודמת', 'unresolved'),
  ],
  ...MAYA_TALK,
};

/**
 * Her answers to the questionnaire of the annual report agent: the keys, the
 * order and the wording of the questions are the ones of the agent
 * (src/agents/annualReport/questions.ts, as a client who is not married is
 * asked them); the answers are invented.
 */
function mayaAnswers(): ClientAnswer[] {
  const answeredAt = (minute: number) => daysAgo(16, 14, minute);
  const tap = (key: string, question: string, minute: number, options: string[], parentKey: string | null = null): ClientAnswer => ({
    key,
    question,
    parentKey,
    answer: options.join(', '),
    options,
    freeText: '',
    source: 'tap',
    quote: null,
    messageId: key === 'marital_status' ? MAYA_MESSAGE.maritalStatus : null,
    answeredAt: answeredAt(minute),
  });
  const typed = (key: string, question: string, minute: number, text: string, parentKey: string): ClientAnswer => ({
    key,
    question,
    parentKey,
    answer: text,
    options: [],
    freeText: text,
    source: 'text',
    quote: text,
    messageId: null,
    answeredAt: answeredAt(minute),
  });
  return [
    tap('marital_status', `מה היה המצב המשפחתי שלך בסוף שנת המס ${SAMPLE_TAX_YEAR}?`, 13, ['רווק/ה']),
    tap('worked_as_employee', 'האם עבדת כשכיר/ה?', 14, ['כן']),
    tap('received_pension', 'האם קיבלת קצבת פנסיה?', 15, ['לא']),
    tap('own_business', 'האם היה לך עסק עצמאי (עוסק פטור או מורשה) או חלק בשותפות?', 16, ['לא']),
    tap('self_employed_deposits', `האם הפקדת כעצמאי/ת לקרן פנסיה או לקרן השתלמות, בגין שנת המס ${SAMPLE_TAX_YEAR}?`, 17, ['לא הפקדתי']),
    tap('ni_benefits', 'האם קיבלת גמלה מביטוח לאומי?', 18, ['מילואים']),
    tap('private_life_insurance', 'האם הפקדת באופן פרטי לביטוח חיים (כולל ביטוח חיים למשכנתא)?', 19, ['כן']),
    tap('rent_income', 'האם היו לך הכנסות משכר דירה?', 20, ['כן']),
    tap('rented_apartments', 'כמה דירות השכרת?', 21, ['1'], 'rent_income'),
    tap('lives_in_rent', 'האם את/ה גר/ה בעצמך בשכירות במקביל?', 22, ['לא'], 'rent_income'),
    tap('securities_investments', 'האם היו לך השקעות בניירות ערך?', 23, ['כן']),
    tap('income_abroad', 'האם היו לך הכנסות מחו"ל? למשל שכירות, רווח הון או LLC', 24, ['לא']),
    tap('asset_sale', 'האם מכרת דירה, מניות בחברה פרטית או נכס אחר?', 25, ['לא']),
    tap('tax_credits', 'האם יש לך זכאות לאחד מהזיכויים הבאים?', 26, ['תרומות', 'סיום תואר']),
    tap('grants', 'האם קיבלת מענק שאגת הארי או מענק סיוע לאנשי מילואים?', 27, ['לא קיבלתי']),
    tap('other_income', 'האם היו לך עוד הכנסות שלא שאלנו עליהן? למשל ממטבעות דיגיטליים, דיבידנד מחברה פרטית, תמלוגים או זכייה', 28, ['כן']),
    typed('other_income_details', 'ספר/י לי בקצרה אילו הכנסות.', 29, 'מכרתי קצת מטבעות דיגיטליים במהלך השנה.', 'other_income'),
    tap('note_to_advisor', 'האם יש עוד משהו שחשוב שיועצת המס שלך תדע?', 30, ['לא']),
  ];
}

const MAYA_QUESTIONNAIRE: QuestionnaireState = { status: 'approved', approvedAt: daysAgo(16, 14, 31) };

/** The page of each fictional client, by client id. A client with no entry has an empty page. */
const PAGES: Record<string, ClientPage> = {
  [CLIENT_ID.uri]: URI_PAGE,
  [CLIENT_ID.shira]: SHIRA_PAGE,
  [CLIENT_ID.alon]: ALON_PAGE,
  [CLIENT_ID.test]: TEST_PAGE,
  [CLIENT_ID.maya]: MAYA_PAGE,
};

const pageOf = (clientId: string): ClientPage => PAGES[clientId] ?? EMPTY_PAGE;

// ---------------------------------------------------------------------------
// The LLM calls of each client: the trace of the conversation and the two cost tabs
// ---------------------------------------------------------------------------

/** The models of the calls (ids of MODEL_LABELS), with the invented prices per single token of ./llm.ts. */
type Model = 'claude-sonnet-5' | 'gpt-5.4-mini' | 'gemini-3.5-flash' | 'gemini-3.5-flash-lite';
const MODELS: Record<Model, { provider: string; input: number; output: number; cached: number; write5m: number | null; write1h: number | null }> = {
  'claude-sonnet-5': { provider: 'anthropic', input: 3e-6, output: 15e-6, cached: 0.3e-6, write5m: 3.75e-6, write1h: 6e-6 },
  'gpt-5.4-mini': { provider: 'openai', input: 0.4e-6, output: 1.6e-6, cached: 0.04e-6, write5m: null, write1h: null },
  'gemini-3.5-flash': { provider: 'gemini', input: 0.3e-6, output: 2.5e-6, cached: 0.03e-6, write5m: null, write1h: null },
  'gemini-3.5-flash-lite': { provider: 'gemini', input: 0.1e-6, output: 0.4e-6, cached: 0.01e-6, write5m: null, write1h: null },
};

/** The tokens of one model turn: the whole prompt, the answer, the thinking, the cached part, and what was written to the cache for five minutes and for an hour. */
type Turn = [input: number, output: number, thinking?: number, cached?: number, write5m?: number, write1h?: number];

/**
 * One call of ./llm.ts as the lists of a client show it: the same id, time,
 * model, tokens and cost, and here also what the call belongs to (its file,
 * its client message, its planner run), which places its row in the conversation.
 */
function llmCall(
  n: number,
  owner: { id: string; name: string },
  agentInstanceId: string,
  createdAt: string,
  purpose: string,
  model: Model,
  durationMs: number,
  turns: Turn[],
  more: Partial<LlmCallSummary> = {},
): LlmCallSummary {
  const price = MODELS[model];
  const sum = (at: number) => turns.reduce((total, turn) => total + (turn[at] ?? 0), 0);
  const [inputTokens, outputTokens, thinkingTokens, cachedTokens, cacheWrite5mTokens, cacheWrite1hTokens] = [sum(0), sum(1), sum(2), sum(3), sum(4), sum(5)];
  const cacheWriteTokens = cacheWrite5mTokens + cacheWrite1hTokens;
  const cost =
    (inputTokens - cachedTokens - cacheWriteTokens) * price.input +
    (outputTokens + thinkingTokens) * price.output +
    cachedTokens * price.cached +
    cacheWrite5mTokens * (price.write5m ?? 0) +
    cacheWrite1hTokens * (price.write1h ?? 0);
  return {
    id: callId(n),
    createdAt,
    userId: ACCOUNTANT_ID.dana,
    agentInstanceId,
    clientId: owner.id,
    clientName: owner.name,
    clientFileId: null,
    clientFileName: null,
    planRunId: null,
    messageId: null,
    planTurn: null,
    purpose,
    provider: price.provider,
    model,
    status: 'ok',
    error: null,
    attempts: 1,
    durationMs,
    inputTokens,
    outputTokens,
    thinkingTokens,
    cachedTokens,
    cacheWriteTokens,
    cacheWrite5mTokens,
    cacheWrite1hTokens,
    inputPricePerToken: price.input,
    outputPricePerToken: price.output,
    thinkingPricePerToken: price.output,
    cachedPricePerToken: price.cached,
    cacheWritePricePerToken: price.write5m,
    cacheWrite5mPricePerToken: price.write5m,
    cacheWrite1hPricePerToken: price.write1h,
    cacheTtl: price.write5m === null ? null : '5m',
    cost: Math.round(cost * 1e6) / 1e6,
    appVersion: 'a1b2c3d',
    fallbackFromModel: null,
    fallbackFromProvider: null,
    fallbackReason: null,
    // Dana holds an Anthropic key of her own (./accountants.ts).
    dedicatedKeyHint: price.provider === 'anthropic' ? 'A1b2' : null,
    discarded: false,
    ...more,
  };
}

/** The planner runs of the sample: one per planner call. */
const RUN = { uri: runId(1), shira: runId(2), alon: runId(3), maya: runId(4) };
const URI_FILE = { bank: itemId(11) };

/** The calls of each client, the newest first, as the call log lists them. */
const CALLS: Record<string, LlmCallSummary[]> = {
  [CLIENT_ID.uri]: [
    llmCall(1, URI, AGENT_ID.danaCapital, minutesAgo(95), 'injection_detection_llm', 'gemini-3.5-flash-lite', 640, [[412, 18]], { messageId: URI_MESSAGE.last }),
    llmCall(3, URI, AGENT_ID.danaCapital, daysAgo(2, 9, 13), 'message_judge', 'gpt-5.4-mini', 2100, [[6_240, 132, 0, 4_800]], { planRunId: RUN.uri, planTurn: 2 }),
    llmCall(4, URI, AGENT_ID.danaCapital, daysAgo(2, 9, 12), 'file_content_extraction', 'gemini-3.5-flash', 4300, [[3_180, 210, 380]], { clientFileId: URI_FILE.bank, clientFileName: URI_BANK_FILE }),
    llmCall(5, URI, AGENT_ID.danaCapital, daysAgo(2, 9, 11), 'planner', 'claude-sonnet-5', 14_800, [[9_000, 180, 260, 6_200, 1_400], [9_600, 240, 310, 7_600, 600]], { planRunId: RUN.uri }),
    llmCall(6, URI, AGENT_ID.danaCapital, daysAgo(2, 9, 10), 'file_classification', 'gemini-3.5-flash', 3100, [[2_760, 84, 240]], { clientFileId: URI_FILE.bank, clientFileName: URI_BANK_FILE }),
    llmCall(7, URI, AGENT_ID.danaCapital, daysAgo(2, 9, 9), 'file_splitting', 'gemini-3.5-flash', 2600, [[2_540, 46, 120]], { clientFileId: URI_FILE.bank, clientFileName: URI_BANK_FILE }),
  ],
  [CLIENT_ID.shira]: [llmCall(8, SHIRA, AGENT_ID.danaCapital, daysAgo(3, 16, 20), 'planner', 'claude-sonnet-5', 8_900, [[8_700, 210, 340, 6_900, 500]], { planRunId: RUN.shira })],
  [CLIENT_ID.alon]: [
    llmCall(9, ALON, AGENT_ID.danaCapital, daysAgo(5, 11, 40), 'planner', 'claude-sonnet-5', 7_400, [[8_300, 190, 280, 0, 0, 5_300]], { planRunId: RUN.alon }),
    llmCall(10, ALON, AGENT_ID.danaCapital, daysAgo(8, 10, 5), 'questionnaire_schema_mapping', 'gemini-3.5-flash', 30_000, [], {
      status: 'error',
      error: 'Sample error: the provider did not answer in time.',
      attempts: 3,
      cost: null,
    }),
  ],
  [CLIENT_ID.maya]: [
    // The main model did not answer, so the call went to the backup model on another provider.
    llmCall(2, MAYA, AGENT_ID.danaAnnual, daysAgo(1, 11, 41), 'planner', 'gemini-3.5-flash', 5200, [[11_840, 96, 420]], {
      planRunId: RUN.maya,
      fallbackFromModel: 'claude-sonnet-5',
      fallbackFromProvider: 'anthropic',
      fallbackReason: 'status 529',
      attempts: 2,
    }),
  ],
};

// ---------------------------------------------------------------------------
// The code steps of each client: the trace of the conversation
// ---------------------------------------------------------------------------

/** The names of three tools of the planner, as both agent types offer them; each is also the name of its step. */
const TOOL = {
  attach: 'attach_received_file_to_required_document',
  send: 'send_free_text_whatsapp_message_to_client',
  wait: 'end_run_without_sending_a_message',
} as const;

/** One audit row of a client. The actions and the detail fields are the ones the code writes (src/); the values are invented. */
function codeStep(n: number, occurredAt: string, action: string, detail: Record<string, unknown>, more: Partial<AdminConversationStep> = {}): AdminConversationStep {
  return {
    id: stepId(n),
    occurredAt,
    actorType: 'system',
    action,
    targetType: null,
    targetId: null,
    severity: 'info',
    suspectedInjection: false,
    detail,
    discarded: false,
    planRunId: null,
    llmCallId: null,
    refusedCheck: null,
    ...more,
  };
}

const passedCheck = (key: string, note: string | null = null) => ({ key, passed: true, note, observed: null, expected: null });

/** The two checks of a client message: the pattern check, and the code check of the answer of the screen call. */
function screenSteps(first: number, at: string, message: string, chars: number, withScan: boolean): AdminConversationStep[] {
  const target = { targetType: 'email', targetId: message };
  const steps = [codeStep(first, later(at, 2), 'injection_detection_regex', { source: 'inbound_message', result: true, kind: null, evidence: null, chars, checks: [passedCheck('system_impersonation'), passedCheck('ignore_instructions'), passedCheck('ignore_instructions_he'), passedCheck('state_command_he')] }, target)];
  if (withScan)
    steps.push(
      codeStep(first + 1, later(at, 6), 'validate_injection_scan', { source: 'inbound_message', result: true, suspected: false, reason: 'the message holds no instruction', evidence: null, verbatimChecked: false }, target),
    );
  return steps;
}

/** The steps of a planner run that sent one message, or ended waiting, in one turn. */
function oneTurnRun(first: number, at: string, owner: { name: string }, run: string, ending: { tool: string; draft?: string; reasoning: string }): AdminConversationStep[] {
  const sends = ending.tool === TOOL.send;
  const inRun = { planRunId: run };
  return [
    codeStep(first, later(at, -4), 'validate_tool_calls', { clientName: owner.name, turn: 1, result: true, checks: [passedCheck('tool_calls')] }, inRun),
    codeStep(
      first + 1,
      later(at, -2),
      ending.tool,
      sends
        ? { clientName: owner.name, tool: ending.tool, turn: 1, draftId: ending.draft, channel: 'whatsapp', kind: 'freeform', requested: 'asap', rolled: false, reason: 'scheduled (asap)' }
        : { clientName: owner.name, tool: ending.tool, turn: 1, applied: true, reason: 'waiting: no message, nothing scheduled' },
      { ...inRun, actorType: 'agent' },
    ),
    codeStep(
      first + 2,
      later(at, 1),
      'conclude',
      {
        clientName: owner.name,
        tool: 'conclude',
        ended_by: sends ? 'message' : 'wait',
        turns: 1,
        decision: sends ? 'follow_up' : 'wait',
        reasoning: ending.reasoning,
        reason: sends ? 'message scheduled for asap · 1 turn' : 'waiting: no message, nothing scheduled · 1 turn',
      },
      inRun,
    ),
  ];
}

/** A message that went out on WhatsApp. */
const sentStep = (n: number, at: string, owner: { name: string }, message: string, to: string): AdminConversationStep =>
  codeStep(n, at, 'wa.text_sent', { clientName: owner.name, to }, { actorType: 'agent', targetType: 'wa_message', targetId: message });

/**
 * The steps of Uri: the turn in which his bank file arrived (the checks of the
 * file, a planner run of two turns that attached the file and wrote the next
 * message, the check of the file's content, the send), and the screen of his
 * last message.
 */
function uriSteps(): AdminConversationStep[] {
  const fileAt = daysAgo(2, 9, 8);
  const file = { targetType: 'document_file', targetId: URI_FILE.bank };
  const bankItem = { targetType: 'client_document', targetId: itemId(1) };
  const inRun = { planRunId: RUN.uri };
  const reply = messageId(9);
  return [
    ...screenSteps(1, fileAt, URI_MESSAGE.bankFile, 26, false),
    codeStep(3, daysAgo(2, 9, 9), 'validate_file_split', { clientName: URI.name, filename: URI_BANK_FILE, result: true, reason: 'one document: nothing to cut', pages: 2, documents: 1, cut: false }, file),
    codeStep(4, daysAgo(2, 9, 10), 'validate_classification', { clientName: URI.name, filename: URI_BANK_FILE, result: true, reason: null, rejectedId: null, matched: itemId(1), type: 'bank_balance', kind: 'אישור יתרות בנק' }, file),
    codeStep(5, later(daysAgo(2, 9, 11), -9), 'validate_tool_calls', { clientName: URI.name, turn: 1, result: true, checks: [passedCheck('tool_calls')] }, inRun),
    codeStep(6, later(daysAgo(2, 9, 11), -8), TOOL.attach, { clientName: URI.name, tool: TOOL.attach, turn: 1, fileId: URI_FILE.bank, documentId: itemId(1), name: 'אישור יתרה, בנק לדוגמה', outcome: 'tied', reason: 'tied: the file was checked and approved for this document' }, { ...inRun, ...bankItem, actorType: 'agent' }),
    codeStep(
      7,
      later(daysAgo(2, 9, 12), 1),
      'verify_extraction',
      {
        clientName: URI.name,
        name: 'אישור יתרה, בנק לדוגמה',
        fileId: URI_FILE.bank,
        attempt: 1,
        result: true,
        issuer: 'בנק לדוגמה',
        subject_matched: true,
        parties: [{ name: URI.name, role: 'holder', masked_id: '*****0018', resolved: 'client' }],
        checks: [passedCheck('extraction_legible'), passedCheck('expected_type'), passedCheck('subject'), passedCheck('id_matches_client'), passedCheck('as_of_date', `${SAMPLE_TAX_YEAR}-12-31`)],
        reasons: [],
      },
      bankItem,
    ),
    codeStep(8, later(daysAgo(2, 9, 12), 2), 'document.verified', { clientName: URI.name, name: 'אישור יתרה, בנק לדוגמה', fileId: URI_FILE.bank, issuer: 'בנק לדוגמה' }, bankItem),
    codeStep(9, later(daysAgo(2, 9, 12), 20), 'validate_tool_calls', { clientName: URI.name, turn: 2, result: true, checks: [passedCheck('tool_calls')] }, inRun),
    codeStep(10, later(daysAgo(2, 9, 12), 22), TOOL.send, { clientName: URI.name, tool: TOOL.send, turn: 2, draftId: reply, channel: 'whatsapp', kind: 'freeform', requested: 'asap', rolled: false, chars: 118, reason: 'scheduled (asap)' }, { ...inRun, actorType: 'agent' }),
    codeStep(11, later(daysAgo(2, 9, 13), 1), 'validate_message_judge', { clientName: URI.name, turn: 2, tool: TOOL.send, result: true, reason: 'every judgment passed', mode: 'blocking', outcome: 'scheduled', failed: [] }, inRun),
    codeStep(12, later(daysAgo(2, 9, 13), 3), 'conclude', { clientName: URI.name, tool: 'conclude', ended_by: 'message', turns: 2, decision: 'follow_up', reasoning: 'קובץ אחד אושר, ופריט אחד ברשימה עדיין פתוח.', draftId: reply, reason: 'message scheduled for asap · 2 turns' }, inRun),
    sentStep(13, daysAgo(2, 9, 14), URI, reply, '+972500000021'),
    ...screenSteps(14, minutesAgo(95), URI_MESSAGE.last, 47, true),
  ];
}

const STEPS: Record<string, AdminConversationStep[]> = {
  [CLIENT_ID.uri]: uriSteps(),
  [CLIENT_ID.shira]: [
    ...screenSteps(101, daysAgo(3, 16, 18), messageId(117), 35, false),
    ...oneTurnRun(103, daysAgo(3, 16, 20), SHIRA, RUN.shira, { tool: TOOL.send, draft: messageId(118), reasoning: 'כל המסמכים התקבלו, ונשארה שאלה אחת לפני הסיום.' }),
    sentStep(106, daysAgo(3, 16, 21), SHIRA, messageId(118), '+972500000022'),
  ],
  [CLIENT_ID.alon]: [
    ...screenSteps(201, daysAgo(5, 11, 38), messageId(203), 30, false),
    ...oneTurnRun(203, daysAgo(5, 11, 40), ALON, RUN.alon, { tool: TOOL.send, draft: messageId(204), reasoning: 'השאלון הושלם, ועדיין לא התקבל אף מסמך.' }),
    sentStep(206, daysAgo(5, 11, 41), ALON, messageId(204), '+972500000023'),
  ],
  [CLIENT_ID.maya]: [
    ...screenSteps(1101, daysAgo(1, 11, 40), messageId(1110), 28, false),
    ...oneTurnRun(1103, daysAgo(1, 11, 41), MAYA, RUN.maya, { tool: TOOL.wait, reasoning: 'הלקוחה כתבה שתשלח את טופס 106 בשבוע הבא.' }),
  ],
};

/** The agent of each fictional client: its id, its type and its name in the account. */
const AGENT_OF: Record<string, { type: string; name: string }> = {
  [AGENT_ID.danaCapital]: { type: 'declaration_of_capital', name: 'הצהרת הון' },
  [AGENT_ID.danaAnnual]: { type: 'annual_report_assistant', name: 'דוח שנתי' },
};

/** The conversation of one client as the admin reads it: the messages (the one that waits included), every LLM call and every code step. */
function traceOf(clientId: string): AdminConversation | undefined {
  for (const [agentInstanceId, lists] of Object.entries(SAMPLE_CLIENTS)) {
    const found = [...lists.live, ...lists.deleted].find((entry) => entry.id === clientId);
    if (!found) continue;
    const page = pageOf(clientId);
    const messages: AdminConversationMessage[] = page.messages.map((message) => ({
      id: message.id,
      direction: message.direction,
      status: message.status,
      channel: message.channel,
      subject: message.subject,
      body: message.body,
      isTemplate: message.wa_content_sid != null,
      reasoning: message.reasoning,
      reviewStatus: null,
      heldAt: null,
      sentAt: message.sent_at,
      createdAt: message.created_at,
      discarded: false,
      planRunId: null,
    }));
    const next = page.nextScheduled;
    if (next)
      messages.push({
        // The draft has an id of its own: the number of its client.
        id: idOf('0000000a', Number(clientId.slice(-4))),
        direction: 'outbound',
        status: next.heldAt ? 'held' : 'draft',
        channel: next.channel,
        subject: '',
        body: next.body ?? '',
        isTemplate: false,
        reasoning: next.reasoning,
        reviewStatus: next.reviewPending ? 'pending' : null,
        heldAt: next.heldAt,
        sentAt: null,
        createdAt: next.heldAt ?? minutesAgo(90),
        discarded: false,
        planRunId: null,
      });
    const last = page.messages[page.messages.length - 1];
    return {
      client: {
        id: found.id,
        name: found.name,
        emailAddress: found.email_address,
        waPhone: found.wa_phone,
        goalStatus: found.goal_status,
        paused: found.paused,
        adminPaused: false,
        createdAt: found.created_at,
        lastMessageAt: last?.sent_at ?? null,
        cost: found.cost ?? 0,
      },
      agentInstanceId,
      agentType: AGENT_OF[agentInstanceId]?.type ?? null,
      instanceName: AGENT_OF[agentInstanceId]?.name ?? null,
      accountantEmail: DANA.email,
      accountantName: DANA.name,
      messages,
      calls: CALLS[clientId] ?? [],
      steps: STEPS[clientId] ?? [],
    };
  }
  return undefined;
}

/** The received file a code step is about, for the document side of the step's dialog; undefined for a step about no file. */
function stepFileOf(id: string): { file: StepFile } | undefined {
  for (const [clientId, steps] of Object.entries(STEPS)) {
    const step = steps.find((entry) => entry.id === id);
    if (!step) continue;
    const fileId = step.targetType === 'document_file' ? step.targetId : step.targetType === 'client_document' ? step.detail['fileId'] : null;
    const file = pageOf(clientId).files.find((entry) => entry.id === fileId);
    return file ? { file: { id: file.id, filename: file.filename, label: file.label, parentFileId: null, contentType: file.content_type } } : undefined;
  }
  return undefined;
}

export const CLIENT_FIXTURES: Fixture[] = [
  {
    path: '/agents/:agentId/clients/:clientId',
    reply: ({ params }): Awaited<ReturnType<WorkspaceApi['getClient']>> | undefined => {
      const found = sampleClient(params.agentId!, params.clientId!);
      if (!found) return undefined;
      const page = pageOf(found.id);
      return { client: found, nextScheduled: page.nextScheduled, planWaitUntil: page.planWaitUntil, documents: page.documents, teamQuestions: page.teamQuestions };
    },
  },
  {
    path: '/agents/:agentId/clients/:clientId/messages',
    reply: ({ params }): { messages: Message[] } | undefined => (sampleClient(params.agentId!, params.clientId!) ? { messages: pageOf(params.clientId!).messages } : undefined),
  },
  {
    path: '/agents/:agentId/clients/:clientId/files',
    reply: ({ params }): { files: ClientFile[] } | undefined => (sampleClient(params.agentId!, params.clientId!) ? { files: pageOf(params.clientId!).files } : undefined),
  },
  // The answers tab: only the annual report agent asks its questions in the conversation.
  {
    path: '/agents/:agentId/clients/:clientId/answers',
    reply: ({ params }): { answers: ClientAnswer[]; questionnaire: QuestionnaireState } | undefined =>
      params.agentId === AGENT_ID.danaAnnual && params.clientId === CLIENT_ID.maya ? { answers: mayaAnswers(), questionnaire: MAYA_QUESTIONNAIRE } : undefined,
  },
  // The trace of the conversation (the LLM calls and the code steps between the messages), read on every load of the conversation tab.
  { path: '/admin/clients/:clientId/conversation', reply: ({ params }): AdminConversation | undefined => traceOf(params.clientId!) },
  // The two cost tabs.
  {
    path: '/admin/clients/:clientId/llm-calls',
    reply: ({ params }): { calls: LlmCallSummary[] } | undefined => (traceOf(params.clientId!) ? { calls: CALLS[params.clientId!] ?? [] } : undefined),
  },
  // The document side of the dialog of a code step about a file.
  { path: '/admin/audit-events/:stepId/file', reply: ({ params }) => stepFileOf(params.stepId!) },
];
