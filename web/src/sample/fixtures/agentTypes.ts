// Fictional data of the agent types tab and of the page of one agent type, with
// its ten tabs (openspec `visual-permissions`, task 4.3). Both agent types are
// answered. The keys (stages, checks, tools, sections, document types,
// functions, judgments, forms) are the real keys of the code, because the
// screens look their labels up by key and link one card to another by key.
// Every instruction, description, question and code text is a short sample
// text: no real prompt and no real file of the code is copied here. The lists
// are short on purpose: a handful of cards per tab.
import type {
  AgentTypeCheck,
  AgentTypeCheckGroup,
  AgentTypeChecks,
  AgentTypeDetails,
  AgentTypeDocumentType,
  AgentTypeDocuments,
  AgentTypeFunction,
  AgentTypeFunctions,
  AgentTypeJudge,
  AgentTypeModelsState,
  AgentTypeSection,
  AgentTypeStage,
  AgentTypeStages,
  AgentTypeTool,
  AgentTypeTools,
  AgentTypeVariable,
  LlmCallPurpose,
  QuestionForm,
} from '../../api';
import type { Fixture } from '../sampleTransport';
import { SAMPLE_TAX_YEAR } from './people';

const CAPITAL = 'declaration_of_capital';
const ANNUAL = 'annual_report_assistant';

const SAMPLE_HE = 'טקסט לדוגמה בלבד. ההנחיות האמיתיות אינן מוצגות בדוגמה של האפליקציה.';
const SAMPLE_EN = 'Sample text only. The real text is not shown in the sample of the app.';

// ---------------------------------------------------------------------------
// The models: one table, read by the models tab, the stages tab and the judge tab.
// ---------------------------------------------------------------------------

const DEFAULT_MODEL = 'gemini-3.5-flash';
const MODEL_OPTIONS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-pro', 'gpt-5.4', 'gpt-5.4-mini', 'claude-sonnet-5', 'claude-haiku-5-5'];

const providerOf = (model: string): string => (model.startsWith('gpt-') ? 'openai' : model.startsWith('claude-') ? 'anthropic' : 'gemini');

/** The stages each agent type runs, in the order of the stage list. */
const STAGES_OF: Record<string, LlmCallPurpose[]> = {
  [CAPITAL]: ['injection_detection_llm', 'questionnaire_schema_mapping', 'planner', 'message_judge', 'page_orientation', 'file_splitting', 'file_classification', 'file_content_extraction'],
  [ANNUAL]: ['injection_detection_llm', 'planner', 'message_judge', 'page_orientation', 'file_splitting', 'file_classification', 'file_content_extraction'],
};

/** The picks of an admin: a stage that is not listed follows the platform-wide model and has no backup. */
const PICKS: Record<string, Partial<Record<LlmCallPurpose, { model: string | null; backup: string | null }>>> = {
  [CAPITAL]: {
    planner: { model: 'claude-sonnet-5', backup: 'gpt-5.4' },
    message_judge: { model: 'claude-haiku-5-5', backup: null },
    // A model of the provider that the sample holds (see ./shell.ts), so the chip of a held provider is shown.
    file_splitting: { model: 'gpt-5.4-mini', backup: 'gemini-3.5-flash-lite' },
    file_content_extraction: { model: null, backup: 'gpt-5.4-mini' },
  },
  [ANNUAL]: {
    planner: { model: 'claude-sonnet-5', backup: 'gemini-2.5-pro' },
    file_content_extraction: { model: null, backup: 'claude-haiku-5-5' },
  },
};

/** The cache lifetime of each agent type: the cache marks of its prompt tab are of this kind. */
const cacheTtlOf = (agentType: string): '5m' | '1h' => (agentType === CAPITAL ? '5m' : '1h');

const pickOf = (agentType: string, purpose: LlmCallPurpose) => PICKS[agentType]?.[purpose] ?? { model: null, backup: null };

const modelsOf = (agentType: string): AgentTypeModelsState => ({
  agentType,
  defaultModel: DEFAULT_MODEL,
  stages: (STAGES_OF[agentType] ?? []).map((purpose) => ({ purpose, ...pickOf(agentType, purpose) })),
  options: MODEL_OPTIONS,
  cacheTtl: cacheTtlOf(agentType),
  anthropicAvailable: true,
});

// ---------------------------------------------------------------------------
// The system instructions: the sections of each agent type, by their real ids.
// ---------------------------------------------------------------------------

/** One section of the template: its title in bold, then a sample line. A section that holds the tax year shows the variable. */
const section = (id: string, title: string, withTaxYear = false): AgentTypeSection => ({
  id,
  title,
  text: `${title ? `**${title}**\n\n` : ''}${SAMPLE_HE}${withTaxYear ? ' שנת המס: {{tax_year}}.' : ''}`,
});

const TEMPLATE_SECTIONS: Record<string, AgentTypeSection[]> = {
  [CAPITAL]: [
    section('opening', ''),
    section('hard_limits', 'גבולות גזרה קשיחים'),
    section('goal', 'מטרה', true),
    section('professional_background', 'רקע מקצועי', true),
    section('document_list', 'רשימת המסמכים והסטטוסים שלה'),
    section('action_1_clarify', 'פעולה 1: בירור', true),
    section('action_1b_update_list', 'פעולה 1ב: עדכון הרשימה לאחר בירור'),
    section('action_2_statuses', 'פעולה 2: עדכון סטטוסים'),
    section('action_2b_ask_team', 'פעולה 2ב: שאלה לצוות'),
    section('action_3_end_run', 'פעולה 3: סיום הריצה'),
    section('message_wording', 'ניסוח ההודעה', true),
  ],
  [ANNUAL]: [
    section('opening', '', true),
    section('hard_limits', 'גבולות גזרה קשיחים'),
    section('goal', 'מטרה', true),
    section('professional_background', 'רקע מקצועי'),
    section('intake_questions', 'השאלון הקבוע'),
    section('action_1_clarify', 'פעולה 1: בירור', true),
    section('action_2_statuses', 'פעולה 2: קבצים ומסמכים שהתקבלו'),
    section('action_2b_ask_team', 'פעולה 2ב: שאלה לצוות'),
    section('action_2c_reminders', 'פעולה 2ג: תזכורות'),
    section('action_3_end_run', 'פעולה 3: סיום הריצה'),
    section('message_wording', 'ניסוח ההודעה', true),
  ],
};

/** The section ids of the three blocks that follow the template; the annual report agent has texts of its own for two of them. */
const BLOCK_SECTION_IDS: Record<string, { scheduling_contract: string; input_safety: string; calendar: string }> = {
  [CAPITAL]: { scheduling_contract: 'scheduling_contract', input_safety: 'input_safety', calendar: 'calendar' },
  [ANNUAL]: { scheduling_contract: 'reply_contract', input_safety: 'input_safety', calendar: 'reminder_calendar' },
};

const SEPARATOR = '\n\n';

function systemBlocksOf(agentType: string): AgentTypeDetails['systemBlocks'] {
  const template = TEMPLATE_SECTIONS[agentType] ?? [];
  const ids = BLOCK_SECTION_IDS[agentType]!;
  const oneSection = (key: 'scheduling_contract' | 'input_safety' | 'calendar', cacheMark: '5m' | '1h' | null) => {
    const only = section(ids[key], '');
    return { key, text: only.text, cacheMark, sections: [only] };
  };
  return [
    { key: 'template', text: template.map((s) => s.text).join(SEPARATOR), cacheMark: null, sections: template },
    oneSection('scheduling_contract', null),
    oneSection('input_safety', null),
    // The last block of the system instructions: the provider stores everything up to here.
    oneSection('calendar', cacheTtlOf(agentType)),
  ];
}

// ---------------------------------------------------------------------------
// The variables of the fixed texts, and the blocks of the input.
// ---------------------------------------------------------------------------

function variablesOf(agentType: string): AgentTypeVariable[] {
  const taxYearPlaces = (TEMPLATE_SECTIONS[agentType] ?? []).filter((s) => s.text.includes('{{tax_year}}')).map((s) => s.id);
  return [
    { name: 'tax_year', meaning: 'שנת המס שהסוכן אוסף בשבילה מסמכים.', changes: 'כשרואה החשבון משנה את שנת המס של הסוכן.', group: 'system', places: taxYearPlaces },
    { name: 'due_date', meaning: 'התאריך שעד אליו הלקוח מתבקש לשלוח את המסמכים.', changes: 'פעם אחת, כשהאיסוף מתחיל.', group: 'input', places: ['collection_deadline'] },
    {
      name: 'due_distance',
      meaning: 'כמה זמן נשאר עד תאריך היעד, במילים.',
      changes: 'פעם ביום.',
      group: 'input',
      values: ['The due date is ahead (sample text).', 'The due date is today (sample text).', 'The due date has passed (sample text).'],
      places: ['collection_deadline'],
    },
    { name: 'client_name', meaning: 'שם הלקוח כפי שהמשרד רשם אותו.', changes: 'כשהמשרד מתקן את השם.', group: 'input', places: ['client_identity', 'run_context'] },
    {
      name: 'marital_status',
      meaning: 'המצב המשפחתי של הלקוח כפי שידוע למשרד.',
      changes: 'כשהלקוח עונה על השאלה.',
      group: 'input',
      values: ['single (sample text)', 'married (sample text)', 'not known yet (sample text)'],
      places: ['client_identity'],
    },
    { name: 'unresolved_count', meaning: 'כמה פריטים ברשימת המסמכים עדיין פתוחים.', changes: 'בכל שינוי ברשימת המסמכים.', group: 'input', places: ['intake_status'] },
    { name: 'accountant_name', meaning: 'שם המשרד של רואה החשבון.', changes: 'כשרואה החשבון משנה את שם המשרד.', group: 'input', places: ['run_context'] },
    { name: 'now_local', meaning: 'התאריך והשעה עכשיו, בשעון של רואה החשבון.', changes: 'בכל ריצה.', group: 'input', places: ['run_context'] },
  ];
}

type InputBlock = AgentTypeDetails['inputBlocks'][number];

const inputBlock = (name: string, group: InputBlock['group'], holds: string, presentWhen: string, more: Partial<InputBlock> = {}): InputBlock => ({
  name,
  group,
  holds,
  presentWhen,
  cacheMark: null,
  ...more,
});

const ALWAYS = 'תמיד.';

function inputBlocksOf(agentType: string): InputBlock[] {
  const capital = agentType === CAPITAL;
  const cacheMark = cacheTtlOf(agentType);
  const blocks: (InputBlock | false)[] = [
    capital && inputBlock('SUBMITTED QUESTIONNAIRE', 'fixed', 'התשובות שהלקוח מילא בשאלון המקוון.', 'אחרי שהלקוח שלח את השאלון.'),
    inputBlock('DOCUMENT TYPE REQUIREMENTS', 'fixed', 'מה נדרש בכל סוג מסמך של סוג הסוכן.', ALWAYS, { list: 'documentTypes' }),
    inputBlock('COLLECTION DEADLINE', 'daily', 'תאריך היעד של האיסוף וכמה זמן נשאר עד אליו.', ALWAYS, {
      id: 'collection_deadline',
      text: 'Sample text only. Due date: {{due_date}}. {{due_distance}}',
    }),
    inputBlock('MESSAGE THREAD - EARLIER MESSAGES (chronological)', 'earlier', 'ההודעות שכבר נענו, מהישנה לחדשה.', 'כשיש הודעות קודמות בשיחה.', { cacheMark, oneBlockPer: 'message' }),
    inputBlock('CLIENT IDENTITY', 'stable', 'מי הלקוח: השם והמצב המשפחתי שידועים למשרד.', ALWAYS, {
      id: 'client_identity',
      text: 'Sample text only. Client: {{client_name}}. Marital status: {{marital_status}}.',
    }),
    !capital && inputBlock('INTAKE QUESTIONS AND ANSWERS', 'stable', 'שאלות השאלון והתשובות שהלקוח כבר נתן.', ALWAYS, { list: 'questions' }),
    inputBlock('REQUIRED DOCUMENTS', 'stable', 'רשימת המסמכים של הלקוח והסטטוס של כל פריט.', ALWAYS),
    inputBlock('INTAKE STATUS', 'stable', 'כמה פריטים ברשימה עדיין פתוחים.', ALWAYS, {
      id: 'intake_status',
      text: 'Sample text only. Open items: {{unresolved_count}}.',
    }),
    inputBlock('QUESTIONS TO THE TEAM', 'stable', 'השאלות שהסוכן שאל את הצוות והתשובות שקיבל.', 'כשנשאלה לפחות שאלה אחת.', { cacheMark }),
    inputBlock('FILE CONTENT VERIFICATION RESULTS', 'volatile', 'התוצאות של בדיקת הקבצים שהלקוח שלח.', 'כשיש תוצאה שעוד לא דווחה ללקוח.'),
    !capital && inputBlock('FUTURE REMINDER', 'volatile', 'התזכורת העתידית שממתינה, אם יש כזו.', 'כשיש תזכורת שממתינה.'),
    inputBlock('RUN CONTEXT', 'volatile', 'פרטי הריצה: המשרד, הלקוח והשעה עכשיו.', ALWAYS, {
      id: 'run_context',
      text: 'Sample text only. Office: {{accountant_name}}. Client: {{client_name}}. Now: {{now_local}}.',
    }),
    inputBlock('MESSAGE THREAD - NEW MESSAGES (waiting for your answer)', 'new', 'ההודעות החדשות של הלקוח, שמחכות לתשובה.', 'כשהלקוח כתב מאז הריצה הקודמת.', { cacheMark }),
  ];
  return blocks.filter((block): block is InputBlock => block !== false);
}

// ---------------------------------------------------------------------------
// The document types: a few types of the catalog of each agent type.
// ---------------------------------------------------------------------------

type Field = AgentTypeDocumentType['fields'][number];
const field = (key: string, label: string, kind: Field['kind'], required: boolean, min?: number): Field => ({ key, label, kind, required, ...(min === undefined ? {} : { min }) });

const SAMPLE_DESCRIPTION = 'תיאור לדוגמה: מה המשרד מבקש במסמך הזה.';
const SAMPLE_HINT = 'הנחיה לדוגמה: איך מזהים קובץ מהסוג הזה.';
const samplePrompt = (name: string) =>
  `**בדיקת קובץ: ${name}**\n\n${SAMPLE_HE}\n\nהפריט ברשימה: {{expected_name}}\n\nהתיאור שלו: {{expected_description}}\n\n{{paper_context}}\n\nשנת המס: {{tax_year}}.`;

const CAPITAL_TYPES: AgentTypeDocumentType[] = [
  {
    key: 'bank_balance',
    name: 'חשבון בנק',
    itemName: 'אישור יתרות בנק ליום 31.12.{{tax_year}}',
    description: SAMPLE_DESCRIPTION,
    hint: SAMPLE_HINT,
    papers: [],
    prompt: samplePrompt('חשבון בנק'),
    fields: [field('account_number', 'מספר חשבון', 'text', true), field('current_account_balance', 'יתרת עו"ש ליום 31.12', 'number', false), field('deposits_balance', 'יתרת פיקדונות וחסכונות', 'number', false, 0)],
    fixedCopy: { description: true, hint: true },
  },
  {
    key: 'pension_provident',
    name: 'קופת גמל / פנסיה',
    itemName: 'אישור יתרות קופות גמל ופנסיה ליום 31.12.{{tax_year}}',
    description: SAMPLE_DESCRIPTION,
    hint: SAMPLE_HINT,
    papers: [],
    prompt: samplePrompt('קופת גמל / פנסיה'),
    fields: [field('fund_name', 'שם הקופה/הקרן', 'text', true), field('account_number', 'מספר חשבון', 'text', false), field('closing_balance', 'יתרה ליום 31.12', 'number', false, 0)],
    fixedCopy: { description: false, hint: true },
  },
  {
    key: 'real_estate',
    name: 'נכס נדל"ן',
    itemName: 'מסמכי נכס נדל"ן',
    description: SAMPLE_DESCRIPTION,
    papers: [
      { key: 'purchase_contract', name: 'חוזה רכישה', hint: 'הנחיה לדוגמה: איך מזהים חוזה רכישה.' },
      { key: 'tabu_extract', name: 'נסח טאבו', hint: 'הנחיה לדוגמה: איך מזהים נסח טאבו.' },
      { key: 'purchase_tax_assessment', name: 'שומת מס רכישה' },
    ],
    prompt: samplePrompt('נכס נדל"ן'),
    fields: [field('property_address', 'כתובת הנכס', 'text', false), field('purchase_price', 'עלות רכישה', 'number', false, 0), field('purchase_year', 'שנת הרכישה', 'year', false)],
    fixedCopy: { description: false, hint: false },
  },
  {
    key: 'mortgage_balance',
    name: 'משכנתא',
    itemName: 'אישור יתרת משכנתא ליום 31.12.{{tax_year}}',
    description: SAMPLE_DESCRIPTION,
    hint: SAMPLE_HINT,
    papers: [],
    prompt: samplePrompt('משכנתא'),
    fields: [field('loan_number', 'מספר הלוואה/תיק', 'text', false), field('principal_balance', 'יתרת המשכנתא ליום 31.12', 'number', true, 0)],
    fixedCopy: { description: true, hint: false },
  },
  {
    key: 'vehicle',
    name: 'כלי רכב',
    itemName: 'מסמכי כלי רכב',
    description: SAMPLE_DESCRIPTION,
    papers: [
      { key: 'vehicle_license', name: 'רישיון רכב', hint: 'הנחיה לדוגמה: איך מזהים רישיון רכב.' },
      { key: 'vehicle_purchase_document', name: 'מסמך רכישה / קבלה' },
    ],
    prompt: samplePrompt('כלי רכב'),
    fields: [field('license_plate', 'מספר רישוי', 'text', false), field('production_year', 'שנת ייצור', 'year', false), field('purchase_cost', 'עלות הרכישה', 'number', false, 0)],
    fixedCopy: { description: false, hint: false },
  },
];

/** A type of the annual report: no instructions and no fields of its own, so its file check uses the shared instructions. */
const annualType = (key: string, name: string, itemName: string): AgentTypeDocumentType => ({
  key,
  name,
  itemName,
  description: SAMPLE_DESCRIPTION,
  hint: SAMPLE_HINT,
  papers: [],
  prompt: null,
  fields: [],
  fixedCopy: { description: false, hint: false },
});

const ANNUAL_TYPES: AgentTypeDocumentType[] = [
  annualType('ar_form_106', 'טופס 106', 'טופס 106 לשנת {{tax_year}}'),
  annualType('ar_pension_106', 'טופס 106 ממשלם קצבה', 'טופס 106 ממשלם קצבה לשנת {{tax_year}}'),
  annualType('ar_rental_contract', 'חוזה שכירות', 'חוזה שכירות לשנת {{tax_year}}'),
  annualType('ar_form_867', 'טופס 867', 'טופס 867 לשנת {{tax_year}}'),
  annualType('ar_donation_receipts', 'קבלות על תרומות', 'קבלות על תרומות בשנת {{tax_year}}'),
];

const TYPES_OF: Record<string, AgentTypeDocumentType[]> = { [CAPITAL]: CAPITAL_TYPES, [ANNUAL]: ANNUAL_TYPES };

const SHARED_PROMPT = `**בדיקת קובץ: הנחיות משותפות**\n\n${SAMPLE_HE}\n\nהפריט ברשימה: {{expected_name}}\n\nהתיאור שלו: {{expected_description}}\n\n{{paper_context}}`;

// ---------------------------------------------------------------------------
// The stages: the Hebrew name of each, what it does and when it runs.
// ---------------------------------------------------------------------------

const STAGE_INFO: Record<LlmCallPurpose, { name: string; note: string; runsWhen: string; gate: string; temperature: number }> = {
  injection_detection_llm: {
    name: 'בדיקת אבטחה לטקסט ולקבצים',
    note: 'בודק אם טקסט או קובץ של הלקוח מנסה לתת הוראות למערכת.',
    runsWhen: 'על כל הודעה של לקוח ועל כל קובץ שהתקבל.',
    gate: 'validate_injection_scan',
    temperature: 0,
  },
  questionnaire_schema_mapping: {
    name: 'מיפוי השאלון לרשימת המסמכים',
    note: 'קורא את תשובות השאלון וקובע אילו סוגי מסמכים נדרשים.',
    runsWhen: 'פעם אחת, כשהשאלון של הלקוח מתקבל.',
    gate: 'validate_form_resolutions',
    temperature: 0,
  },
  planner: {
    name: 'מתכנן השיחה',
    note: 'מחליט מה הצעד הבא מול הלקוח וכותב את ההודעה.',
    runsWhen: 'בכל פעם שצריך להחליט על הצעד הבא מול הלקוח.',
    gate: 'validate_message',
    temperature: 0.3,
  },
  message_judge: {
    name: 'שופט ההודעות',
    note: 'מודל שני שקורא הודעה שהמתכנן כתב, לפני שהיא מתוזמנת.',
    runsWhen: 'פעם אחת על כל הודעה שהמתכנן כותב ללקוח.',
    gate: 'validate_message_judge',
    temperature: 0,
  },
  page_orientation: {
    name: 'זיהוי כיוון העמודים הסרוקים',
    note: 'קובע אילו עמודים בקובץ PDF סרוק מונחים על הצד או הפוכים.',
    runsWhen: 'על כל קובץ PDF סרוק, לפני פיצול הקובץ.',
    gate: 'validate_page_orientation',
    temperature: 0,
  },
  file_splitting: {
    name: 'פיצול קובץ לכמה מסמכים',
    note: 'קובע כמה מסמכים נפרדים יש בקובץ PDF אחד.',
    runsWhen: 'על כל קובץ PDF עם שני עמודים או יותר.',
    gate: 'validate_file_split',
    temperature: 0.1,
  },
  file_classification: {
    name: 'זיהוי סוג הקובץ',
    note: 'קורא קובץ שהתקבל וקובע איזה מסמך זה.',
    runsWhen: 'על כל קובץ שהתקבל, אחרי בדיקת האבטחה.',
    gate: 'validate_classification',
    temperature: 0.1,
  },
  file_content_extraction: {
    name: 'בדיקת תוכן הקובץ',
    note: 'קורא מהקובץ את הנתונים של סוג המסמך.',
    runsWhen: 'אחרי שקובץ נקשר לפריט ברשימה.',
    gate: 'verify_extraction',
    temperature: 0,
  },
};

type StageVariable = AgentTypeStage['variables'][number];
type StageText = AgentTypeStage['texts'][number];

const BY_FUNCTION = 'פונקציה בקוד בונה את הערך בכל קריאה.';
const AS_IS = 'הקוד מעביר את הערך כמו שהוא.';
const builtBy = (name: string, meaning: string, fn: string, random?: boolean): StageVariable => ({ name, meaning, origin: BY_FUNCTION, fn, ...(random ? { random } : {}) });
const passed = (name: string, meaning: string): StageVariable => ({ name, meaning, origin: AS_IS });

const FILE_QUERY: StageText['query'] = [
  { kind: 'binary', body: 'the file bytes (PDF / image)' },
  { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' },
];

const SAMPLE_TOKEN = 'a1b2c3d4';
const stagePrompt = (title: string, variables: string[]) => `**${title}**\n\n${SAMPLE_HE}${variables.map((name) => `\n\n{{${name}}}`).join('')}`;

/** A small answer form: every field is described by a sample line. */
const schemaOf = (properties: Record<string, string>, required: string[]): Record<string, unknown> => ({
  type: 'object',
  properties: Object.fromEntries(Object.entries(properties).map(([name, type]) => [name, type === 'array' ? { type, items: { type: 'string' }, description: 'Sample description.' } : { type, description: 'Sample description.' }])),
  required,
});

const EXTRACTION_BASE = { is_expected_type: 'boolean', actual_kind: 'string', issuer: 'string', as_of_date: 'string', legible: 'boolean' };
const JSON_KIND: Record<Field['kind'], string> = { text: 'string', number: 'number', date: 'string', year: 'integer' };

/** The first example item of an agent type: what the example values are built for. */
const exampleItem = (agentType: string) => (TYPES_OF[agentType] ?? [])[0]!;
const itemNameIn = (type: AgentTypeDocumentType) => type.itemName.replace('{{tax_year}}', String(SAMPLE_TAX_YEAR));

function stageOf(agentType: string, purpose: LlmCallPurpose): AgentTypeStage {
  const info = STAGE_INFO[purpose];
  const pick = pickOf(agentType, purpose);
  const model = pick.model ?? DEFAULT_MODEL;
  const types = TYPES_OF[agentType] ?? [];
  const base = {
    purpose,
    ...info,
    model,
    provider: providerOf(model),
    backupModel: pick.backup,
    backupProvider: pick.backup ? providerOf(pick.backup) : null,
    exampleTaxYear: SAMPLE_TAX_YEAR,
  };
  const typeKeys = types.map((type) => type.key).join(', ');
  const itemLines = types.map((type, i) => `[id: example-${i + 1}] ${itemNameIn(type)}`).join('\n');

  switch (purpose) {
    case 'injection_detection_llm':
      return {
        ...base,
        texts: [
          {
            id: 'text',
            title: 'לטקסט: תשובות השאלון או הודעה של הלקוח',
            systemPrompt: stagePrompt('בדיקת אבטחה לטקסט', []),
            query: [{ kind: 'text', body: '--- TEXT UNDER REVIEW [{{token}}] ---\n<the text>\n--- END [{{token}}] ---' }],
            examples: { token: SAMPLE_TOKEN },
          },
          { id: 'file', title: 'לקובץ: PDF או תמונה', systemPrompt: stagePrompt('בדיקת אבטחה לקובץ', []), query: FILE_QUERY, examples: {} },
        ],
        variables: [builtBy('token', 'קוד אקראי שמסמן איפה מתחיל ואיפה נגמר הטקסט של הלקוח.', 'makeFenceToken', true)],
        schema: schemaOf({ suspected_injection: 'boolean', evidence: 'string' }, ['suspected_injection']),
      };
    case 'questionnaire_schema_mapping':
      return {
        ...base,
        texts: [
          {
            id: 'default',
            systemPrompt: stagePrompt('מיפוי השאלון', ['tax_year', 'catalog']),
            query: [{ kind: 'text', body: '--- SUBMITTED ANSWERS [{{token}}] ---\nשאלה: …\nתשובה: …\n--- END [{{token}}] ---' }],
            examples: { tax_year: String(SAMPLE_TAX_YEAR), catalog: types.map((type) => `- ${type.key}: ${itemNameIn(type)}`).join('\n'), token: SAMPLE_TOKEN },
          },
        ],
        variables: [passed('tax_year', 'שנת המס של הלקוח.'), builtBy('catalog', 'שורה אחת לכל סוג מסמך שעדיין פתוח ברשימה של הלקוח.', 'catalogLines'), builtBy('token', 'קוד אקראי שמסמן איפה מתחילות ואיפה נגמרות התשובות.', 'makeFenceToken', true)],
        schema: schemaOf({ verdicts: 'array', evidence: 'array', instances: 'array' }, ['verdicts']),
      };
    case 'planner':
      // The prompt tab already shows the instructions of the planner whole.
      return { ...base, shownOn: 'prompt', texts: [], variables: [] };
    case 'message_judge':
      return {
        ...base,
        texts: [
          {
            id: 'default',
            systemPrompt: stagePrompt('שופט ההודעות', ['judgments']),
            query: [{ kind: 'text', body: '--- PLANNER INPUT [{{token}}] ---\n<the input of the planner>\n--- MESSAGE [{{token}}] ---\n<the message>' }],
            examples: { token: SAMPLE_TOKEN, judgments: JUDGMENTS.map((judgment) => `- ${judgment.key}: ${judgment.question}`).join('\n') },
          },
        ],
        variables: [builtBy('token', 'קוד אקראי שמסמן את חלקי הקלט.', 'makeFenceToken', true), builtBy('judgments', 'שורה אחת לכל שיפוט: המפתח והשאלה.', 'judgmentQuestionLines')],
        schema: schemaOf({ judgments: 'array' }, ['judgments']),
      };
    case 'page_orientation':
      return {
        ...base,
        texts: [
          {
            id: 'default',
            systemPrompt: stagePrompt('זיהוי כיוון העמודים', ['page_count']),
            query: [
              { kind: 'binary', body: 'the file bytes (PDF with no text layer)' },
              { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' },
            ],
            examples: { page_count: '5' },
          },
        ],
        variables: [passed('page_count', 'מספר העמודים שהקוד קרא מהקובץ.')],
        schema: schemaOf({ turned_pages: 'array' }, ['turned_pages']),
      };
    case 'file_splitting':
      return {
        ...base,
        texts: [
          {
            id: 'default',
            systemPrompt: stagePrompt('פיצול קובץ', ['page_count']),
            query: [
              { kind: 'binary', body: 'the file bytes (PDF, 2+ pages)' },
              { kind: 'text', body: 'שם הקובץ כפי שנשלח: <filename>' },
            ],
            examples: { page_count: '6' },
          },
        ],
        variables: [passed('page_count', 'מספר העמודים שהקוד קרא מהקובץ.')],
        schema: schemaOf({ documents: 'array' }, ['documents']),
      };
    case 'file_classification':
      return {
        ...base,
        texts: [
          {
            id: 'default',
            systemPrompt: stagePrompt('זיהוי סוג הקובץ', ['documents', 'tax_year', 'document_types', 'holdings_types', 'employer_types']),
            query: FILE_QUERY,
            examples: { documents: itemLines, tax_year: String(SAMPLE_TAX_YEAR), document_types: typeKeys, holdings_types: `"${types[0]!.key}", "${types[1]!.key}"`, employer_types: `"${types[1]!.key}"` },
          },
        ],
        variables: [
          builtBy('documents', 'שורה אחת לכל פריט ברשימה של הלקוח.', 'classificationDocumentLines'),
          passed('tax_year', 'שנת המס של הלקוח.'),
          builtBy('document_types', 'הרשימה הסגורה של סוגי המסמכים של סוג הסוכן.', 'documentTypesBlock'),
          builtBy('holdings_types', 'המפתחות של סוגי המסמכים ששייכים תמיד לגוף מסוים.', 'institutionBoundTypeKeys'),
          builtBy('employer_types', 'המפתחות של סוגי המסמכים שנפתחים לכל מעסיק בנפרד.', 'employerBoundTypeKeys'),
        ],
        schema: schemaOf({ document_kind: 'string', summary: 'string', tax_year: 'integer', issuer_name: 'string', matched_document_id: 'string', legible: 'boolean', document_type: 'string' }, ['document_kind', 'summary', 'legible']),
      };
    case 'file_content_extraction': {
      // One text per document type, then the shared instructions; the card shows one at a time.
      const capital = agentType === CAPITAL;
      const textOf = (type: AgentTypeDocumentType): StageText => ({
        id: type.key,
        title: type.name,
        systemPrompt: type.prompt ?? SHARED_PROMPT,
        query: FILE_QUERY,
        examples: {
          expected_name: itemNameIn(type),
          expected_description: type.description,
          paper_context: type.papers[0] ? `הנייר המצופה: ${type.papers[0].name}` : null,
          ...(capital ? { tax_year: String(SAMPLE_TAX_YEAR) } : {}),
        },
        schema: schemaOf({ ...EXTRACTION_BASE, ...Object.fromEntries(type.fields.map((f) => [f.key, JSON_KIND[f.kind]])) }, ['is_expected_type', 'legible', ...type.fields.filter((f) => f.required).map((f) => f.key)]),
        ...(type.prompt === null ? { usesShared: true } : {}),
      });
      const shared: StageText = {
        id: 'generic',
        systemPrompt: SHARED_PROMPT,
        query: FILE_QUERY,
        examples: { expected_name: 'מסמך נוסף', expected_description: '(ללא תיאור)', paper_context: null },
        schema: schemaOf(EXTRACTION_BASE, ['is_expected_type', 'legible']),
      };
      return {
        ...base,
        textChoice: 'documentType',
        texts: [...types.map(textOf), shared],
        variables: [
          passed('expected_name', 'השם של הפריט ברשימה שהקובץ נבדק מולו.'),
          builtBy('expected_description', 'התיאור של אותו פריט ברשימה.', 'expectedDescription'),
          builtBy('paper_context', 'הנייר שהפריט מייצג, כשלסוג המסמך יש ניירות.', 'paperContext'),
          ...(capital ? [passed('tax_year', 'שנת המס של הלקוח.')] : []),
        ],
      };
    }
  }
}

const stagesOf = (agentType: string): AgentTypeStages => ({ agentType, stages: (STAGES_OF[agentType] ?? []).map((purpose) => stageOf(agentType, purpose)) });

// ---------------------------------------------------------------------------
// The judge: the three judgments, the same for both agent types.
// ---------------------------------------------------------------------------

const JUDGMENTS: AgentTypeJudge['judgments'] = [
  { key: 'grounded', name: 'נשען על הקלט', checks: 'כל עובדה שההודעה מציינת נמצאת בקלט.', question: 'Sample question only: is every fact of the message found in the input?' },
  { key: 'asks_open_only', name: 'מבקש רק מה שפתוח', checks: 'כל מה שההודעה מבקשת מהלקוח עדיין פתוח.', question: 'Sample question only: does the message ask only for what is still open?' },
  { key: 'reports_file_results', name: 'דיווח על תוצאות קבצים', checks: 'ההודעה מדווחת על כל תוצאת קובץ חדשה.', question: 'Sample question only: does the message report every new file result?' },
];

function judgeOf(agentType: string): AgentTypeJudge {
  const pick = pickOf(agentType, 'message_judge');
  return {
    agentType,
    // One agent type per mode, so both looks of the picker are in the sample.
    mode: agentType === CAPITAL ? 'record_only' : 'blocking',
    modes: ['off', 'record_only', 'blocking'],
    model: pick.model ?? DEFAULT_MODEL,
    backupModel: pick.backup,
    maxRefusalsPerRun: 2,
    judgments: JUDGMENTS,
  };
}

// ---------------------------------------------------------------------------
// The tools of the planner: a few of each agent type, by the names it offers them under.
// ---------------------------------------------------------------------------

interface SampleTool {
  name: string;
  sharedName: string | null;
  /** Hebrew: one line on what the tool does. */
  does: string;
  terminal: boolean;
  /** The parameters by name; the first `required` of them must be sent. */
  parameters: string[];
  required: number;
  /** The sections of the instructions that name the tool. */
  places: string[];
}

const tool = (name: string, sharedName: string | null, does: string, terminal: boolean, parameters: string[], required: number, places: string[]): SampleTool => ({ name, sharedName, does, terminal, parameters, required, places });

const SAMPLE_TOOLS: Record<string, SampleTool[]> = {
  [CAPITAL]: [
    tool('send_free_text_whatsapp_message_to_client', 'send_whatsapp_text', 'מתזמן הודעת וואטסאפ אחת בטקסט חופשי ללקוח, ומסיים את הריצה.', true, ['text', 'send_at', 'reasoning'], 2, ['action_2b_ask_team', 'action_3_end_run', 'message_wording']),
    tool('finish_collection_because_everything_is_settled', 'goal_complete', 'מסיים את הריצה כשכל המסמכים ברשימה סגורים.', true, ['reasoning'], 1, ['action_2b_ask_team', 'action_3_end_run']),
    tool('end_run_without_sending_a_message', 'wait', 'מסיים את הריצה בלי לשלוח הודעה.', true, ['reason'], 1, ['action_2b_ask_team', 'action_3_end_run']),
    tool('ask_office_team_a_question', 'ask_team', 'שואל את איש הצוות במשרד שאלה אחת.', false, ['question', 'why', 'evidence_message_id'], 2, ['hard_limits', 'action_2b_ask_team']),
    tool('attach_received_file_to_required_document', 'tie_file', 'קושר קובץ שהתקבל למסמך נדרש ברשימה.', false, ['file_id', 'document_id', 'evidence_message_id', 'evidence_quote'], 2, ['action_2_statuses', 'action_2b_ask_team', 'message_wording']),
    tool('decide_if_document_type_is_required', 'set_required', 'קובע לפי דברי הלקוח אם סוג מסמך נדרש או לא נדרש.', false, ['document_id', 'resolution', 'evidence_message_id', 'evidence_quote'], 2, ['action_1_clarify', 'action_2_statuses']),
    tool('set_managing_company_of_document', 'set_company', 'רושם את החברה שמנהלת קופה, חשבון או פוליסה.', false, ['document_id', 'company', 'evidence_message_id', 'evidence_quote'], 2, ['action_1b_update_list']),
  ],
  [ANNUAL]: [
    tool('send_free_text_whatsapp_message_to_client', 'send_whatsapp_text', 'שולח הודעת וואטסאפ אחת בטקסט חופשי ללקוח, ומסיים את הריצה.', true, ['text', 'reasoning'], 1, ['action_2b_ask_team', 'action_3_end_run', 'message_wording']),
    tool('ask_next_questionnaire_question', null, 'שולח תשובה קצרה ואחריה את השאלה הבאה של השאלון, ומסיים את הריצה.', true, ['reply_before_question', 'reasoning'], 1, ['intake_questions', 'action_3_end_run']),
    tool('finish_collection_because_everything_is_settled', 'goal_complete', 'מסיים את הריצה כשהאיסוף הושלם.', true, ['reasoning'], 1, ['action_2b_ask_team', 'action_3_end_run']),
    tool('end_run_without_sending_a_message', 'wait', 'מסיים את הריצה בלי לשלוח הודעה.', true, ['reason'], 1, ['action_2b_ask_team', 'action_3_end_run']),
    tool('ask_office_team_a_question', 'ask_team', 'שואל את איש הצוות במשרד שאלה אחת.', false, ['question', 'why', 'evidence_message_id'], 2, ['hard_limits', 'professional_background', 'intake_questions', 'action_2b_ask_team']),
    tool('create_future_reminder', null, 'יוצר תזכורת עתידית אחת ללקוח בזמן שנקבע.', false, ['when', 'reason'], 2, ['action_2c_reminders', 'reminder_calendar']),
    tool('attach_received_file_to_required_document', 'tie_file', 'מצרף קובץ שהתקבל למסמך ברשימה.', false, ['file_id', 'document_id', 'evidence_message_id', 'evidence_quote'], 2, ['action_2_statuses', 'action_2b_ask_team', 'message_wording']),
    tool('mark_document_type_as_not_required', 'set_required', 'מסמן שורה פתוחה ברשימה כלא נדרשת, לפי דברי הלקוח.', false, ['document_id', 'evidence_message_id', 'evidence_quote'], 1, ['action_1_clarify']),
    tool('record_client_answer_to_intake_question', 'record_answer', 'שומר את התשובה של הלקוח לשאלה אחת של השאלון.', false, ['question_key', 'option_ids', 'answer', 'quote'], 1, ['intake_questions']),
  ],
};

const toolDescription = (name: string) => `Sample description only. What the tool ${name} does, and when to call it, is written here for the model.`;
const toolParameters = (sample: SampleTool) =>
  schemaOf(Object.fromEntries(sample.parameters.map((name) => [name, name === 'option_ids' ? 'array' : 'string'])), sample.parameters.slice(0, sample.required));

// ---------------------------------------------------------------------------
// The code checks: a few of each stage, by their real ids and files.
// ---------------------------------------------------------------------------

const OUTCOMES: Record<AgentTypeCheck['outcome']['key'], string> = {
  refuse_call: 'הקריאה לכלי נדחית. המודל מקבל את הסיבה ויכול לקרוא שוב.',
  drop: 'החלק הזה של התשובה נזרק, ושאר התשובה נשאר.',
  reject_file: 'הקובץ לא מתקבל.',
  answer_not_used: 'לא משתמשים בתשובה.',
  info_only: 'לידיעה בלבד: הבדיקה אף פעם לא מכשילה.',
};
const READERS: Record<AgentTypeCheck['reader']['key'], string> = {
  model: 'המודל של המתכנן, כתוצאה של הקריאה לכלי.',
  planner_and_client: 'המתכנן, שמסביר ללקוח. הטקסט מוצג גם במסך הלקוח.',
  trace: 'רק מי שקורא את מעקב השיחה.',
};
const HOME_FOLDER = { engine: 'src/agents/declarationOfCapital', annual: 'src/agents/annualReport', shared: 'src/agents/shared' } as const;

const camelCase = (id: string) => id.replace(/_([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());

interface SampleCheck {
  id: string;
  name: string;
  checks: string;
  outcome: AgentTypeCheck['outcome']['key'];
  reader: AgentTypeCheck['reader']['key'];
  /** The key of the conversation trace; undefined = the id of the check. */
  traceKey?: string | null;
  home: keyof typeof HOME_FOLDER;
  /** Planner only: the tools the check applies to. A tool this agent type does not offer is left out. */
  tools?: string[];
}

const SAMPLE_CHECK_LINE = 'שורה לדוגמה: מה הבדיקה הזו בודקת בתשובה של המודל.';
const sampleCheck = (id: string, name: string, outcome: SampleCheck['outcome'], reader: SampleCheck['reader'], home: SampleCheck['home'], more: Partial<SampleCheck> = {}): SampleCheck => ({
  id,
  name,
  checks: SAMPLE_CHECK_LINE,
  outcome,
  reader,
  home,
  ...more,
});

const SEND_TEXT = 'send_free_text_whatsapp_message_to_client';
const ASK_NEXT = 'ask_next_questionnaire_question';
const FINISH = 'finish_collection_because_everything_is_settled';
const END_RUN = 'end_run_without_sending_a_message';
const ASK_TEAM = 'ask_office_team_a_question';
const ATTACH = 'attach_received_file_to_required_document';

/** The checks of the planner, both agent types together; `only` keeps a check for one agent type. */
const PLANNER_CHECKS: (SampleCheck & { only?: string })[] = [
  sampleCheck('tool_is_offered', 'הכלי שנקרא הוא אחד מהכלים שהוצעו', 'refuse_call', 'model', 'engine', { traceKey: 'tool_calls' }),
  sampleCheck('tool_arguments_fit_schema', 'הפרמטרים של הקריאה מתאימים לכלי', 'refuse_call', 'model', 'engine', { traceKey: 'tool_calls' }),
  sampleCheck('ending', 'הריצה הסתיימה בקריאת סיום אחת', 'answer_not_used', 'trace', 'engine'),
  { ...sampleCheck('ending_call_is_alone', 'קריאה שמסיימת את הריצה עומדת לבד בצעד', 'refuse_call', 'model', 'engine', { traceKey: 'business_rules', tools: [SEND_TEXT, ASK_NEXT, FINISH, END_RUN] }), only: ANNUAL },
  sampleCheck('no_section_code_in_text', 'בטקסט שיוצא אין את קוד הסעיפים של הקלט', 'refuse_call', 'model', 'shared', { traceKey: 'business_rules', tools: [SEND_TEXT, ASK_NEXT, ASK_TEAM] }),
  sampleCheck('run_one_ending', 'סיום אחד בכל ריצה', 'refuse_call', 'model', 'engine', { traceKey: 'business_rules', tools: [SEND_TEXT, ASK_NEXT, FINISH, END_RUN] }),
  sampleCheck('ending_goal_documents_settled', 'כל המסמכים סגורים', 'refuse_call', 'model', 'engine', { traceKey: 'business_rules', tools: [FINISH] }),
  sampleCheck('ending_wait_has_reason', 'לסיום בלי הודעה יש סיבה', 'refuse_call', 'model', 'engine', { traceKey: 'business_rules', tools: [END_RUN] }),
  sampleCheck('run_ask_team_before_ending', 'השאלה למשרד באה לפני סיום הריצה', 'refuse_call', 'model', 'engine', { traceKey: 'business_rules', tools: [ASK_TEAM] }),
  { ...sampleCheck('reminder_agent_has_fixed_reminders', 'לסוג הסוכן יש תזכורות קבועות', 'refuse_call', 'model', 'engine', { traceKey: 'business_rules', tools: ['create_future_reminder'] }), only: ANNUAL },
  { ...sampleCheck('annual_document_id_on_list', 'ה-document_id הוא שורה ברשימה של הלקוח', 'refuse_call', 'model', 'annual', { traceKey: 'business_rules', tools: [ATTACH, 'mark_document_type_as_not_required'] }), only: ANNUAL },
  sampleCheck('tie_type_agrees', 'סוג הקובץ מתאים לסוג הפריט', 'drop', 'model', 'engine', { traceKey: null, tools: [ATTACH, 'decide_if_document_type_is_required', 'mark_document_type_as_not_required'] }),
  { ...sampleCheck('set_company_in_quote', 'שם החברה כתוב בציטוט של הלקוח', 'refuse_call', 'model', 'engine', { tools: ['set_managing_company_of_document'] }), only: CAPITAL },
  { ...sampleCheck('answer_agent_has_questions', 'לסוג הסוכן יש שאלות פתיחה', 'refuse_call', 'model', 'engine', { traceKey: 'business_rules', tools: ['record_client_answer_to_intake_question'] }), only: ANNUAL },
];

/** The checks of the other stages: the same for every agent type that runs the stage. */
const STAGE_CHECKS: Partial<Record<LlmCallPurpose, SampleCheck[]>> = {
  injection_detection_llm: [
    sampleCheck('clean_without_evidence', 'פסק "נקי" אינו מלווה בציטוט', 'drop', 'trace', 'shared'),
    sampleCheck('hit_has_evidence', 'זיהוי מלווה בציטוט', 'drop', 'trace', 'shared'),
    sampleCheck('evidence_verbatim', 'הציטוט מופיע מילה במילה בטקסט שנבדק', 'drop', 'trace', 'shared'),
  ],
  questionnaire_schema_mapping: [
    sampleCheck('form_type_is_open_row', 'הקביעה היא על סוג מסמך פתוח של הלקוח', 'drop', 'trace', 'engine', { traceKey: '<type_key>' }),
    sampleCheck('form_not_required_has_evidence', 'קביעת "לא נדרש" מלווה בראיה', 'drop', 'trace', 'engine', { traceKey: '<type_key>' }),
  ],
  message_judge: [
    sampleCheck('judgments_complete', 'השופט ענה על כל שאלה פעם אחת', 'answer_not_used', 'trace', 'shared'),
    sampleCheck('judgment_evidence_given', 'כישלון מלווה בסיבה ובציטוט', 'drop', 'trace', 'shared', { traceKey: '<judgment_key>' }),
    sampleCheck('judgment_evidence_verbatim', 'הציטוט של השופט מופיע מילה במילה', 'drop', 'trace', 'shared', { traceKey: '<judgment_key>' }),
  ],
  page_orientation: [
    sampleCheck('turned_pages_inside_file', 'כל עמוד מסובב נמצא בתוך הקובץ', 'answer_not_used', 'trace', 'engine'),
    sampleCheck('turned_pages_listed_once', 'כל עמוד מסובב מופיע פעם אחת', 'answer_not_used', 'trace', 'engine'),
  ],
  file_splitting: [
    sampleCheck('document_count_within_cap', 'מספר המסמכים שזוהו בקובץ בגבול המותר', 'answer_not_used', 'trace', 'engine'),
    sampleCheck('ranges_inside_file', 'כל טווח עמודים נמצא בתוך הקובץ', 'answer_not_used', 'trace', 'engine'),
  ],
  file_classification: [
    sampleCheck('matched_id_known', 'המזהה שנבחר הוא מהרשימה שהוצגה למודל', 'drop', 'trace', 'engine'),
    sampleCheck('matched_type_agrees', 'סוג השורה שנבחרה תואם לסיווג הקובץ', 'drop', 'trace', 'engine'),
    sampleCheck('matched_paper_agrees', 'הנייר של הקובץ הוא הנייר שהשורה מייצגת', 'drop', 'trace', 'engine'),
  ],
  file_content_extraction: [
    sampleCheck('extraction_legible', 'הקובץ קריא', 'reject_file', 'planner_and_client', 'engine', { traceKey: 'legible' }),
    sampleCheck('expected_type', 'המסמך מהסוג הנדרש', 'reject_file', 'planner_and_client', 'engine'),
    sampleCheck('client_id_on_file', 'ללקוח רשומה תעודת זהות להשוואה', 'info_only', 'trace', 'engine'),
  ],
};

/** The planner checks of one agent type, each with the tools this agent type offers. */
function plannerChecksOf(agentType: string): SampleCheck[] {
  const offered = new Set((SAMPLE_TOOLS[agentType] ?? []).map((sample) => sample.name));
  return PLANNER_CHECKS.filter((check) => !check.only || check.only === agentType).map(({ only: _only, ...check }) => ({ ...check, tools: (check.tools ?? []).filter((name) => offered.has(name)) }));
}

function checkOf(stage: string, sample: SampleCheck): AgentTypeCheck {
  const fn = camelCase(sample.id);
  return {
    id: sample.id,
    name: sample.name,
    checks: sample.checks,
    tools: sample.tools ?? [],
    outcome: { key: sample.outcome, label: OUTCOMES[sample.outcome] },
    reader: { key: sample.reader, label: READERS[sample.reader] },
    traceKey: sample.traceKey === undefined ? sample.id : sample.traceKey,
    fn,
    file: `${HOME_FOLDER[sample.home]}/checks/${stage}/${fn}.ts`,
    code: `// Sample code only. The real file of the check is not shown in the sample of the app.\nexport function ${fn}(answer: SampleAnswer): CheckResult {\n  return answer.holds ? passed() : failed('${sample.id}', 'Sample failure text.');\n}\n`,
  };
}

function checksOf(agentType: string): AgentTypeChecks {
  const planner = plannerChecksOf(agentType);
  const groups = (STAGES_OF[agentType] ?? []).map((stage): AgentTypeCheckGroup => {
    const samples = stage === 'planner' ? planner : (STAGE_CHECKS[stage] ?? []);
    return {
      stage,
      stageName: STAGE_INFO[stage].name,
      gate: STAGE_INFO[stage].gate,
      // The tools a check of the group names, in the order they are offered.
      tools: stage === 'planner' ? (SAMPLE_TOOLS[agentType] ?? []).map((sample) => sample.name).filter((name) => planner.some((check) => check.tools?.includes(name))) : [],
      checks: samples.map((sample) => checkOf(stage, sample)),
    };
  });
  return { agentType, groups };
}

function toolsOf(agentType: string): AgentTypeTools {
  const planner = plannerChecksOf(agentType);
  return {
    agentType,
    tools: (SAMPLE_TOOLS[agentType] ?? []).map(
      (sample): AgentTypeTool => ({
        name: sample.name,
        sharedName: sample.sharedName,
        does: sample.does,
        description: toolDescription(sample.name),
        parameters: toolParameters(sample),
        terminal: sample.terminal,
        checks: planner.filter((check) => check.tools?.includes(sample.name)).map((check) => ({ id: check.id, name: check.name })),
        places: sample.places,
      }),
    ),
  };
}

// ---------------------------------------------------------------------------
// The functions that build the values of the stage variables.
// ---------------------------------------------------------------------------

const READS: Record<string, string> = {
  nothing: 'שום דבר: הערך אקראי',
  'list.items': 'הפריטים ברשימת המסמכים של הלקוח',
  'catalog.itemName': 'שם הפריט של כל סוג מסמך, מהקטלוג',
  'catalog.description': 'התיאור של כל סוג מסמך, מהקטלוג',
  'catalog.hint': 'ההנחיה לזיהוי הקובץ של כל סוג מסמך, מהקטלוג',
  'catalog.paperName': 'שמות הניירות של סוג מסמך שיש לו ניירות, מהקטלוג',
  'catalog.paperHint': 'ההנחיה לזיהוי של כל נייר, מהקטלוג',
  'catalog.marks': 'הסימונים של כל סוג מסמך בקטלוג',
  'judge.judgments': 'רשימת השיפוטים של שופט ההודעות',
};

const ENGINE_VALUES = 'src/agents/declarationOfCapital/promptValues';
const SHARED_VALUES = 'src/agents/shared/promptValues';

function functionsOf(agentType: string): AgentTypeFunctions {
  const stages = stagesOf(agentType).stages;
  const types = TYPES_OF[agentType] ?? [];
  const first = exampleItem(agentType);
  const withPaper = types.find((type) => type.papers.length > 0);
  const fn = (name: string, folder: string, note: string, reads: string[], example: string | null, more: Partial<AgentTypeFunction> = {}): AgentTypeFunction => ({
    name,
    file: `${folder}/${name}.ts`,
    note,
    // Every stage of this agent type that has a variable built by the function.
    usedBy: stages.flatMap((stage) => stage.variables.filter((variable) => variable.fn === name).map((variable) => ({ purpose: stage.purpose, stageName: stage.name, variable: variable.name }))),
    reads: reads.map((key) => ({ key, label: READS[key] ?? key })),
    example,
    code: `// Sample code only. The real file of the function is not shown in the sample of the app.\nexport function ${name}(input: SampleInput): string {\n  return input.lines.join('\\n');\n}\n`,
    ...more,
  });
  const functions = [
    fn('makeFenceToken', SHARED_VALUES, 'יוצרת קוד אקראי חדש לכל קריאה.', ['nothing'], SAMPLE_TOKEN, { random: true }),
    fn('catalogLines', ENGINE_VALUES, 'בונה שורה אחת לכל סוג מסמך שעדיין פתוח ברשימה של הלקוח.', ['list.items', 'catalog.itemName', 'catalog.description'], types.map((type) => `- ${type.key}: ${itemNameIn(type)}`).join('\n')),
    fn('judgmentQuestionLines', SHARED_VALUES, 'בונה שורה אחת לכל שיפוט של שופט ההודעות.', ['judge.judgments'], JUDGMENTS.map((judgment) => `- ${judgment.key}: ${judgment.question}`).join('\n')),
    fn('classificationDocumentLines', ENGINE_VALUES, 'בונה שורה אחת לכל פריט ברשימה של הלקוח.', ['list.items', 'catalog.description', 'catalog.hint'], types.map((type, i) => `[id: example-${i + 1}] ${itemNameIn(type)}`).join('\n')),
    fn('documentTypesBlock', ENGINE_VALUES, 'בונה את הרשימה הסגורה של סוגי המסמכים של סוג הסוכן.', ['catalog.itemName', 'catalog.paperName'], types.map((type) => `${type.key} — ${type.name}`).join('\n')),
    fn('institutionBoundTypeKeys', ENGINE_VALUES, 'בונה את רשימת המפתחות של סוגי המסמכים ששייכים תמיד לגוף מסוים.', ['catalog.marks'], `"${types[0]!.key}", "${types[1]!.key}"`),
    fn('employerBoundTypeKeys', ENGINE_VALUES, 'בונה את רשימת המפתחות של סוגי המסמכים שנפתחים לכל מעסיק בנפרד.', ['catalog.marks'], `"${types[1]!.key}"`),
    fn('expectedDescription', ENGINE_VALUES, 'מחזירה את התיאור של הפריט ברשימה שהקובץ נבדק מולו.', ['list.items'], first.description, { exampleType: { key: first.key, name: first.name } }),
    // No document type of the annual report has papers, so there the function has no example value.
    fn('paperContext', ENGINE_VALUES, 'בונה את השורות על הנייר שהפריט מייצג.', ['list.items', 'catalog.paperName', 'catalog.paperHint'], withPaper ? `הנייר המצופה: ${withPaper.papers[0]!.name}` : null, withPaper ? { exampleType: { key: withPaper.key, name: withPaper.name } } : {}),
  ];
  // Only the functions a stage of this agent type uses.
  return { agentType, exampleTaxYear: SAMPLE_TAX_YEAR, functions: functions.filter((f) => f.usedBy.length > 0) };
}

// ---------------------------------------------------------------------------
// The documents tab.
// ---------------------------------------------------------------------------

function documentsOf(agentType: string): AgentTypeDocuments {
  const capital = agentType === CAPITAL;
  const stage = (purpose: LlmCallPurpose, via: string) => ({ kind: 'stage' as const, purpose, name: STAGE_INFO[purpose].name, via });
  const mapping = capital ? [stage('questionnaire_schema_mapping', '{{catalog}}')] : [];
  const firstList = { kind: 'code' as const, label: 'הקוד שיוצר את רשימת המסמכים הראשונה של לקוח חדש' };
  return {
    agentType,
    variables: [
      { name: 'expected_name', meaning: 'שם הפריט ברשימת המסמכים של הלקוח שהקובץ נבדק מולו.' },
      { name: 'expected_description', meaning: 'התיאור של אותו פריט ברשימה.' },
      { name: 'paper_context', meaning: 'הנייר שהפריט מייצג, כשלסוג המסמך יש ניירות.' },
      { name: 'tax_year', meaning: 'שנת המס של הסוכן של רואה החשבון.' },
    ],
    types: TYPES_OF[agentType] ?? [],
    shared: { key: 'generic', prompt: SHARED_PROMPT },
    readers: {
      itemName: [...mapping, stage('file_classification', '{{document_types}}'), firstList],
      description: [...mapping, stage('file_classification', '{{documents}}'), stage('planner', 'DOCUMENT TYPE REQUIREMENTS'), firstList],
      hint: [stage('file_classification', '{{documents}}')],
      papers: [...mapping, stage('file_classification', '{{documents}}'), stage('file_content_extraction', '{{paper_context}}'), stage('planner', 'REQUIRED DOCUMENTS')],
    },
  };
}

// ---------------------------------------------------------------------------
// The prompt tab and the variables tab: the agent type as its planner sends it.
// ---------------------------------------------------------------------------

/** The opening questions of the annual report agent; the capital declaration agent asks with an online form. */
const ANNUAL_QUESTIONS: AgentTypeDetails['questions'] = [
  { key: 'marital_status', textHe: 'מה היה המצב המשפחתי שלך בסוף שנת המס {{tax_year}}?', decides: [] },
  { key: 'worked_as_employee', textHe: 'האם עבדת כשכיר/ה?', decides: ['ar_form_106'] },
  { key: 'received_pension', textHe: 'האם קיבלת קצבת פנסיה?', decides: ['ar_pension_106'] },
  { key: 'rent_income', textHe: 'האם הייתה לך הכנסה משכר דירה?', decides: ['ar_rental_contract'] },
];

function detailsOf(agentType: string): AgentTypeDetails {
  const capital = agentType === CAPITAL;
  return {
    agentType,
    systemBlocks: systemBlocksOf(agentType),
    systemBlockSeparator: SEPARATOR,
    variables: variablesOf(agentType),
    inputBlocks: inputBlocksOf(agentType),
    tools: (SAMPLE_TOOLS[agentType] ?? []).map((sample) => ({ name: sample.name, description: toolDescription(sample.name), parameters: toolParameters(sample), terminal: sample.terminal })),
    intake: capital ? 'form' : 'questions',
    questions: capital ? [] : ANNUAL_QUESTIONS,
    hasQuestionForms: !capital,
    documentTypes: (TYPES_OF[agentType] ?? []).map((type) => ({ key: type.key, name: type.name })),
  };
}

// ---------------------------------------------------------------------------
// The forms tab: only the annual report agent sends questions as WhatsApp forms.
// ---------------------------------------------------------------------------

/** Two business accounts in use: the platform's own, and the one of an accountant of the sample. */
const PLATFORM_WABA = '100000000000001';
const DANA_WABA = '100000000000002';
const sampleDefinition = (formKey: string) => JSON.stringify({ version: 'sample', form: formKey, note: SAMPLE_EN }, null, 2);

/** One form per state of an account: registered and up to date, registered with old options, not registered. */
const ANNUAL_FORMS: QuestionForm[] = [
  {
    formKey: 'ni_benefits',
    questions: ['האם קיבלת גמלה מביטוח לאומי?', 'האם בן/ת הזוג קיבל/ה גמלה מביטוח לאומי?'],
    options: ['מילואים', 'דמי לידה', 'דמי אבטלה', 'לא קיבלתי'],
    definition: sampleDefinition('ni_benefits'),
    accounts: [
      { wabaId: PLATFORM_WABA, owner: null, flowId: '120000000000011', upToDate: true },
      { wabaId: DANA_WABA, owner: 'דנה לוי, רואת חשבון', flowId: null, upToDate: false },
    ],
  },
  {
    formKey: 'tax_credits',
    questions: ['האם יש לך או לבן/ת הזוג זכאות לאחד מהזיכויים הבאים?'],
    options: ['תרומות', 'הורה יחיד', 'סיום תואר', 'אחר', 'אין זכאות לאף אחד'],
    definition: sampleDefinition('tax_credits'),
    accounts: [
      { wabaId: PLATFORM_WABA, owner: null, flowId: '120000000000012', upToDate: false },
      { wabaId: DANA_WABA, owner: 'דנה לוי, רואת חשבון', flowId: '120000000000022', upToDate: true },
    ],
  },
  {
    formKey: 'grants',
    questions: ['האם קיבלת מענק בשנת המס?'],
    options: ['מענק לדוגמה א', 'מענק לדוגמה ב', 'לא קיבלתי'],
    definition: sampleDefinition('grants'),
    accounts: [
      { wabaId: PLATFORM_WABA, owner: null, flowId: null, upToDate: false },
      { wabaId: DANA_WABA, owner: 'דנה לוי, רואת חשבון', flowId: null, upToDate: false },
    ],
  },
];

// ---------------------------------------------------------------------------

/** An answer for a known agent type only: any other type is "no such thing", as on the server. */
const forType =
  <Answer>(build: (agentType: string) => Answer) =>
  ({ params }: { params: Record<string, string> }): Answer | undefined => {
    const agentType = params.agentType!;
    return agentType in STAGES_OF ? build(agentType) : undefined;
  };

export const AGENT_TYPES_FIXTURES: Fixture[] = [
  { path: '/admin/agent-types/:agentType', reply: forType(detailsOf) },
  { path: '/admin/agent-types/:agentType/documents', reply: forType(documentsOf) },
  { path: '/admin/agent-types/:agentType/stages', reply: forType(stagesOf) },
  { path: '/admin/agent-types/:agentType/functions', reply: forType(functionsOf) },
  { path: '/admin/agent-types/:agentType/checks', reply: forType(checksOf) },
  { path: '/admin/agent-types/:agentType/tools', reply: forType(toolsOf) },
  { path: '/admin/agent-types/:agentType/judge', reply: forType(judgeOf) },
  { path: '/admin/agent-types/:agentType/models', reply: forType(modelsOf) },
  // The capital declaration agent has no WhatsApp forms: the server answers "no such thing", and its screen has no forms tab.
  { path: '/admin/agent-types/:agentType/question-forms', reply: forType((agentType): { forms: QuestionForm[] } | undefined => (agentType === ANNUAL ? { forms: ANNUAL_FORMS } : undefined)) },
];
