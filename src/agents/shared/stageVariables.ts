import type { LlmCallPurpose } from '../../llm/modelCatalog.js';
import { catalogSeedRows } from '../declarationOfCapital/catalog.js';
import { DOCUMENTS_SECTION, TYPE_REQUIREMENTS_SECTION, plannerInputSectionsFor } from '../declarationOfCapital/prompt.js';
import { catalogLines } from '../declarationOfCapital/promptValues/catalogLines.js';
import { classificationDocumentLines } from '../declarationOfCapital/promptValues/classificationDocumentLines.js';
import { documentTypesBlock } from '../declarationOfCapital/promptValues/documentTypesBlock.js';
import { employerBoundTypeKeys } from '../declarationOfCapital/promptValues/employerBoundTypeKeys.js';
import { expectedDescription } from '../declarationOfCapital/promptValues/expectedDescription.js';
import { institutionBoundTypeKeys } from '../declarationOfCapital/promptValues/institutionBoundTypeKeys.js';
import { paperContext } from '../declarationOfCapital/promptValues/paperContext.js';
import type { CollectorProfile } from './collectorProfileTypes.js';
import { loadValueSource } from './promptFile.js';
import { makeFenceToken } from './promptValues/makeFenceToken.js';
import { DEFAULT_SCREEN_TYPED_CONTENT } from './screenTypedContent.js';
import { judgmentQuestionLines } from './promptValues/judgmentQuestionLines.js';
import { MESSAGE_JUDGMENTS } from './messageJudgments.js';

/**
 * Where the value of every `{{name}}` variable of a stage's instructions comes
 * from (openspec `admin-agent-type-page`, "A stage variable shows where its
 * value comes from" and "The screen has a functions tab"): a value the request
 * builder passes as it is, or a value a function builds. The functions are the
 * ones the request builders call, one per file of a `promptValues` folder; the
 * admin's agent type screen shows that file as the code of the function, and
 * runs the function on example input to show a value.
 *
 * The planner is not here yet: its input sections are built by many functions.
 */

/** One thing a value function reads. The catalog texts are the ones the documents tab shows. */
export type ReadSource =
  | 'catalog.itemName'
  | 'catalog.description'
  | 'catalog.hint'
  | 'catalog.paperName'
  | 'catalog.paperHint'
  | 'catalog.marks'
  | 'list.items'
  | 'agentType.settings'
  | 'judge.judgments'
  | 'nothing';

/** The Hebrew of a read source, as the functions tab lists it. */
export const READ_SOURCE_LABELS: Readonly<Record<ReadSource, string>> = {
  'catalog.itemName': 'שם הפריט של כל סוג מסמך, מהקטלוג',
  'catalog.description': 'התיאור של כל סוג מסמך, מהקטלוג',
  'catalog.hint': 'ההנחיה לזיהוי הקובץ של כל סוג מסמך, מהקטלוג',
  'catalog.paperName': 'שמות הניירות של סוג מסמך שיש לו ניירות, מהקטלוג',
  'catalog.paperHint': 'ההנחיה לזיהוי של כל נייר, מהקטלוג',
  'catalog.marks': 'הסימונים של כל סוג מסמך בקטלוג (למשל: שייך לגוף מסוים, נפתח לכל מעסיק, תלוי בתאריך, פריט יחיד)',
  'list.items': 'הפריטים ברשימת המסמכים של הלקוח',
  'agentType.settings': 'ההגדרות של סוג הסוכן (כלל התאריך שלו)',
  'judge.judgments': 'רשימת השיפוטים של שופט ההודעות: המפתח והשאלה של כל שיפוט',
  nothing: 'שום דבר: הערך אקראי',
};

/** The catalog texts of a document type that the documents tab shows, as read sources. */
export const CATALOG_TEXT_SOURCES = ['catalog.itemName', 'catalog.description', 'catalog.hint', 'catalog.paperName', 'catalog.paperHint'] as const;
export type CatalogTextSource = (typeof CATALOG_TEXT_SOURCES)[number];

/** What an example is built from: the profile of the agent type, the example tax year, and for the file check one document type. */
export interface ExampleContext {
  profile: CollectorProfile;
  taxYear: number;
  /** The document type the shown instructions are for (the file check); absent or `generic` = a list item with no catalog type. */
  typeKey?: string | null;
}

/** One function that builds the value of a stage variable. */
export interface ValueFunction {
  /** The name of the function, which is also the name of its file and the key of its card on the functions tab. */
  name: string;
  /** The path of the file in the repository. */
  file: string;
  /** One Hebrew line: what the function does. */
  noteHe: string;
  reads: readonly ReadSource[];
  /** The value is new on every request. */
  random?: true;
  /** The value depends on the document type of the list item (the file check). */
  perDocumentType?: true;
  /** The text of the file, as it is written. */
  code: string;
  /** The value the function returns for the example input; null = empty for this input. */
  example(ctx: ExampleContext): string | null;
}

/** One variable of a stage's instructions. */
export interface StageVariableSource {
  name: string;
  /** One Hebrew line: where the value comes from. */
  originHe: string;
  /** The function that builds the value; absent = the request builder passes the value as it is. */
  fn?: ValueFunction;
  /** An example of the value; null = empty for this input. */
  example(ctx: ExampleContext): string | null;
}

const CAPITAL_VALUES = 'src/agents/declarationOfCapital/promptValues';
const SHARED_VALUES = 'src/agents/shared/promptValues';

/** The source of a function of the capital engine's promptValues folder. */
function engineSource(name: string): { file: string; code: string } {
  return { file: `${CAPITAL_VALUES}/${name}.ts`, code: loadValueSource(new URL(`../declarationOfCapital/promptValues/${name}.ts`, import.meta.url)) };
}

/** The source of a function of the shared promptValues folder. */
function sharedSource(name: string): { file: string; code: string } {
  return { file: `${SHARED_VALUES}/${name}.ts`, code: loadValueSource(new URL(`./promptValues/${name}.ts`, import.meta.url)) };
}

/** An empty value is shown as "empty", not as an empty block. */
const orNull = (value: string): string | null => (value === '' ? null : value);

/** The first document list of a new client of the agent type: one item per document type of its catalog. */
function exampleList(ctx: ExampleContext): { id: string; name: string; description: string; type_key: string }[] {
  return catalogSeedRows(ctx.taxYear, ctx.profile.catalog).map((row, i) => ({ id: `example-${i + 1}`, name: row.name, description: row.description, type_key: row.typeKey }));
}

/** The list item of the example for the document type of the context; undefined for a list item with no catalog type. */
function exampleItem(ctx: ExampleContext): { name: string; description: string; type_key: string } | undefined {
  return ctx.typeKey ? exampleList(ctx).find((row) => row.type_key === ctx.typeKey) : undefined;
}

/** The name of the example list item that has no catalog type. */
export const EXAMPLE_FREE_ITEM_NAME = 'מסמך נוסף שהמשרד ביקש (דוגמה)';

const MAKE_FENCE_TOKEN: ValueFunction = {
  name: 'makeFenceToken',
  ...sharedSource('makeFenceToken'),
  noteHe: 'יוצרת קוד אקראי חדש לכל קריאה. הקוד מסמן איפה מתחיל ואיפה נגמר טקסט שהגיע מהלקוח.',
  reads: ['nothing'],
  random: true,
  example: () => makeFenceToken(),
};

const JUDGMENT_QUESTION_LINES: ValueFunction = {
  name: 'judgmentQuestionLines',
  ...sharedSource('judgmentQuestionLines'),
  noteHe: 'בונה שורה אחת לכל שיפוט של שופט ההודעות: המפתח שהשופט עונה תחתיו והשאלה המדויקת.',
  reads: ['judge.judgments'],
  example: () => orNull(judgmentQuestionLines(MESSAGE_JUDGMENTS)),
};

const CATALOG_LINES: ValueFunction = {
  name: 'catalogLines',
  ...engineSource('catalogLines'),
  noteHe: 'בונה שורה אחת לכל סוג מסמך שעדיין פתוח ברשימה של הלקוח: המפתח, שם הפריט, התיאור והניירות של הסוג.',
  reads: ['list.items', 'catalog.itemName', 'catalog.description', 'catalog.paperName', 'catalog.marks'],
  example: (ctx) =>
    orNull(
      catalogLines(
        exampleList(ctx).map((row) => ({ id: row.id, typeKey: row.type_key, multiInstance: ctx.profile.catalog.find((t) => t.key === row.type_key)?.multiInstance ?? false })),
        ctx.taxYear,
      ),
    ),
};

const CLASSIFICATION_DOCUMENT_LINES: ValueFunction = {
  name: 'classificationDocumentLines',
  ...engineSource('classificationDocumentLines'),
  noteHe: 'בונה שורה אחת לכל פריט ברשימה של הלקוח: המזהה, השם והתיאור של הפריט, ואחריהם הכללים של סוג המסמך שלו מהקטלוג.',
  reads: ['list.items', 'catalog.description', 'catalog.hint', 'catalog.paperName', 'catalog.paperHint', 'catalog.marks', 'agentType.settings'],
  example: (ctx) => orNull(classificationDocumentLines(exampleList(ctx), ctx.taxYear, ctx.profile.dateRuleHe)),
};

const DOCUMENT_TYPES_BLOCK: ValueFunction = {
  name: 'documentTypesBlock',
  ...engineSource('documentTypesBlock'),
  noteHe: 'בונה את הרשימה הסגורה של סוגי המסמכים של סוג הסוכן: המפתח ושם הפריט של כל סוג, והניירות שלו.',
  reads: ['catalog.itemName', 'catalog.paperName'],
  example: (ctx) => orNull(documentTypesBlock(ctx.profile.catalog, ctx.taxYear)),
};

const INSTITUTION_BOUND_TYPE_KEYS: ValueFunction = {
  name: 'institutionBoundTypeKeys',
  ...engineSource('institutionBoundTypeKeys'),
  noteHe: 'בונה את רשימת המפתחות של סוגי המסמכים ששייכים תמיד לגוף מסוים (בנק, קופה, חברת ביטוח).',
  reads: ['catalog.marks'],
  example: (ctx) => orNull(institutionBoundTypeKeys(ctx.profile.catalog)),
};

const EMPLOYER_BOUND_TYPE_KEYS: ValueFunction = {
  name: 'employerBoundTypeKeys',
  ...engineSource('employerBoundTypeKeys'),
  noteHe: 'בונה את רשימת המפתחות של סוגי המסמכים שנפתחים לכל מעסיק בנפרד.',
  reads: ['catalog.marks'],
  example: (ctx) => orNull(employerBoundTypeKeys(ctx.profile.catalog)),
};

const EXPECTED_DESCRIPTION: ValueFunction = {
  name: 'expectedDescription',
  ...engineSource('expectedDescription'),
  noteHe: 'מחזירה את התיאור של הפריט ברשימה שהקובץ נבדק מולו, או טקסט קבוע כשלפריט אין תיאור.',
  reads: ['list.items'],
  perDocumentType: true,
  example: (ctx) => orNull(expectedDescription({ description: exampleItem(ctx)?.description ?? null })),
};

const PAPER_CONTEXT: ValueFunction = {
  name: 'paperContext',
  ...engineSource('paperContext'),
  noteHe: 'בונה את השורות על הנייר שהפריט מייצג: שם הנייר וההנחיה לזיהוי שלו. לפריט בלי נייר הערך ריק.',
  reads: ['list.items', 'catalog.paperName', 'catalog.paperHint'],
  perDocumentType: true,
  // The example item of a type with papers stands for the first paper of the type.
  example: (ctx) => orNull(paperContext(ctx.profile.catalog.find((t) => t.key === ctx.typeKey)?.papers?.[0]?.key ?? null)),
};

const BUILT_HE = 'פונקציה בקוד בונה את הערך בכל קריאה.';

/** A variable a function builds. */
const built = (name: string, fn: ValueFunction): StageVariableSource => ({ name, originHe: BUILT_HE, fn, example: fn.example });

const TAX_YEAR: StageVariableSource = {
  name: 'tax_year',
  originHe: 'הקוד מעביר את הערך כמו שהוא: שנת המס שהלקוח נבדק לגביה.',
  example: (ctx) => String(ctx.taxYear),
};

/**
 * The variables of the instructions of every stage but the planner. A variable
 * of a shown text with no entry here stops describeAgentTypeStagesStatic.
 */
export const STAGE_VARIABLES: Readonly<Partial<Record<LlmCallPurpose, readonly StageVariableSource[]>>> = {
  injection_detection_llm: [
    {
      name: 'typed_content',
      originHe: 'הקוד מעביר את הערך כמו שהוא: איזה תוכן שהלקוח הקליד נבדק בסוג הסוכן הזה. לסוג סוכן בלי שאלון הערך הוא הודעת צ\'אט בלבד.',
      example: (ctx) => ctx.profile.screenTypedContentHe ?? DEFAULT_SCREEN_TYPED_CONTENT,
    },
    built('token', MAKE_FENCE_TOKEN),
  ],
  message_judge: [built('token', MAKE_FENCE_TOKEN), built('judgments', JUDGMENT_QUESTION_LINES)],
  questionnaire_schema_mapping: [TAX_YEAR, built('catalog', CATALOG_LINES), built('token', MAKE_FENCE_TOKEN)],
  page_orientation: [
    {
      name: 'page_count',
      originHe: 'הקוד מעביר את הערך כמו שהוא: מספר העמודים שהקוד קרא מקובץ ה-PDF.',
      example: () => '5',
    },
  ],
  file_splitting: [
    {
      name: 'page_count',
      originHe: 'הקוד מעביר את הערך כמו שהוא: מספר העמודים שהקוד קרא מקובץ ה-PDF.',
      example: () => '7',
    },
  ],
  file_classification: [
    built('documents', CLASSIFICATION_DOCUMENT_LINES),
    built('document_types', DOCUMENT_TYPES_BLOCK),
    built('holdings_types', INSTITUTION_BOUND_TYPE_KEYS),
    built('employer_types', EMPLOYER_BOUND_TYPE_KEYS),
    TAX_YEAR,
  ],
  file_content_extraction: [
    {
      name: 'expected_name',
      originHe: 'הקוד מעביר את הערך כמו שהוא: השם של הפריט ברשימת המסמכים של הלקוח שהקובץ נבדק מולו.',
      example: (ctx) => exampleItem(ctx)?.name ?? EXAMPLE_FREE_ITEM_NAME,
    },
    built('expected_description', EXPECTED_DESCRIPTION),
    built('paper_context', PAPER_CONTEXT),
    TAX_YEAR,
  ],
};

/** The source of one variable of a stage; undefined when the registry has no entry for it. */
export function stageVariableSource(purpose: LlmCallPurpose, name: string): StageVariableSource | undefined {
  return STAGE_VARIABLES[purpose]?.find((variable) => variable.name === name);
}

/** One reader of a catalog text, as the documents tab names it. */
export type CatalogTextReader =
  /** A stage that gets the text from the catalog: `via` is the variable (`{{catalog}}`) or the input section that carries it. */
  | { kind: 'stage'; purpose: LlmCallPurpose; via: string }
  /** A code step that copies the text into a list item, with no model. */
  | { kind: 'code'; label: string };

/** The readers of the catalog texts that are not a variable of the five stages: the planner's input sections and the code steps. */
interface OtherReader {
  reads: readonly CatalogTextSource[];
  /** Whether a client of this agent type can meet the reader at all. */
  appliesTo(profile: CollectorProfile): boolean;
  reader: CatalogTextReader;
}

const plannerHasSection = (profile: CollectorProfile, section: string): boolean => plannerInputSectionsFor(profile).some((s) => s.name === section);

export const OTHER_CATALOG_READERS: readonly OtherReader[] = [
  {
    reads: ['catalog.description'],
    appliesTo: (profile) => plannerHasSection(profile, TYPE_REQUIREMENTS_SECTION),
    reader: { kind: 'stage', purpose: 'planner', via: TYPE_REQUIREMENTS_SECTION },
  },
  {
    reads: ['catalog.paperName'],
    appliesTo: (profile) => plannerHasSection(profile, DOCUMENTS_SECTION),
    reader: { kind: 'stage', purpose: 'planner', via: DOCUMENTS_SECTION },
  },
  {
    reads: ['catalog.itemName', 'catalog.description'],
    appliesTo: () => true,
    reader: { kind: 'code', label: 'הקוד שיוצר את רשימת המסמכים הראשונה של לקוח חדש' },
  },
  {
    reads: ['catalog.itemName', 'catalog.description'],
    appliesTo: (profile) => profile.features.documentFetch,
    reader: { kind: 'code', label: 'הקוד שיוצר פריט למסמך שהורד מאתר' },
  },
];

/**
 * Everything that reads each catalog text for one agent type (openspec
 * `admin-agent-type-page`, "A catalog text names who reads it"): the variables
 * of the stages the agent type runs whose function reads the text, in stage
 * order, then the planner's sections and the code steps. Read from the same
 * `reads` lists the functions tab shows.
 */
export function catalogTextReaders(profile: CollectorProfile, stages: readonly LlmCallPurpose[]): Record<CatalogTextSource, CatalogTextReader[]> {
  const readers = Object.fromEntries(CATALOG_TEXT_SOURCES.map((source) => [source, [] as CatalogTextReader[]])) as Record<CatalogTextSource, CatalogTextReader[]>;
  for (const purpose of stages) {
    for (const variable of STAGE_VARIABLES[purpose] ?? []) {
      for (const source of CATALOG_TEXT_SOURCES) {
        if (variable.fn?.reads.includes(source)) readers[source].push({ kind: 'stage', purpose, via: `{{${variable.name}}}` });
      }
    }
  }
  for (const other of OTHER_CATALOG_READERS) {
    if (!other.appliesTo(profile)) continue;
    if (other.reader.kind === 'stage' && !stages.includes(other.reader.purpose)) continue;
    for (const source of other.reads) readers[source].push(other.reader);
  }
  return readers;
}
