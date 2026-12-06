import type { CatalogDocumentType } from '../declarationOfCapital/catalog.js';

/**
 * PLACEHOLDER catalog of the annual report agent (openspec
 * `annual-report-agent`): the document types a client's annual tax report may
 * need. The office's real list replaces this content in a later change.
 *
 * Every key carries the prefix `ar_`: type keys are unique across all agent
 * types, because the engine looks a type up by key alone
 * (declarationOfCapital/catalog.ts · getCatalogType). Keys are persisted on
 * rows (client_documents.type_key) — frozen once shipped.
 *
 * The names of the Form 106 and the two fund types use the words the website
 * download rules look for (documentFetch/providers.ts ·
 * matchesRequiredDocument: "106"; "פנסיה" / "גמל"; "השתלמות"), so a list item
 * of these types can be downloaded once it names its company.
 *
 * No type has papers, and none has an extraction module: every annual report
 * document is verified with the generic checks (documentTypes/generic.ts).
 */
export const ANNUAL_REPORT_DOCUMENT_CATALOG: readonly CatalogDocumentType[] = [
  {
    key: 'ar_form_106',
    shortNameHe: 'טופס 106',
    nameHe: 'טופס 106 לשנת {{tax_year}}',
    descriptionHe:
      'טופס 106 (ריכוז שנתי של השכר והניכויים) לשנת המס {{tax_year}} — טופס נפרד מכל מעסיק שהלקוח עבד אצלו במהלך השנה, גם לתקופה קצרה. המעסיק מוסר את הטופס עד סוף מרץ של השנה שאחריה; אפשר גם להוריד אותו מהאזור האישי באתר רשות המסים.',
    analysisHintHe:
      'טופס 106: כותרת "טופס 106" / "ריכוז שנתי של משכורת וניכויים", שנת המס, שם המעסיק ומספר תיק הניכויים שלו, שם העובד ומספר הזהות, וטבלת סכומים שנתית (שכר, מס הכנסה, ביטוח לאומי, הפקדות לקופות). אינו טופס 106: תלוש שכר חודשי, אישור העסקה, או טופס 161.',
    discoveryQuestionHe: 'אצל אילו מעסיקים עבדת כשכיר/ה במהלך שנת המס?',
    multiInstance: true,
    dateDependent: true,
  },
  {
    key: 'ar_rental_contract',
    shortNameHe: 'חוזה שכירות',
    nameHe: 'חוזה שכירות — הכנסות משכר דירה בשנת {{tax_year}}',
    descriptionHe:
      'לכל נכס שהושכר במהלך שנת המס {{tax_year}} (למגורים או מסחרי) — חוזה השכירות שהיה בתוקף בשנה זו, שמופיעים בו דמי השכירות והתקופה.',
    discoveryQuestionHe: 'האם היו לך בשנת המס הכנסות משכר דירה, ומכמה נכסים?',
    multiInstance: true,
    dateDependent: false,
  },
  {
    key: 'ar_form_867',
    shortNameHe: 'טופס 867',
    nameHe: 'טופס 867 לשנת {{tax_year}}',
    descriptionHe:
      'טופס 867 (אישור שנתי על ניכוי מס במקור מריבית, דיבידנד ורווחי הון) לשנת המס {{tax_year}} — מכל בנק או בית השקעות שבו מתנהל תיק ניירות ערך או פיקדון. מופק באזור האישי באתר הבנק, תחת "אישורים למס הכנסה".',
    analysisHintHe:
      'טופס 867: כותרת "טופס 867" / "אישור על ניכוי מס במקור" לשנת המס, שם הבנק או בית ההשקעות, שם בעל החשבון ומספר הזהות, וסכומי ריבית, דיבידנד, רווח או הפסד הון והמס שנוכה. אינו טופס 867: תדפיס תיק השקעות, אישור יתרות או דוח פעילות שנתי.',
    discoveryQuestionHe: 'באילו בנקים או בתי השקעות היה לך בשנת המס תיק ניירות ערך או פיקדון נושא ריבית?',
    multiInstance: true,
    dateDependent: true,
  },
  {
    key: 'ar_pension_provident',
    institutionBound: true,
    employerBound: true,
    shortNameHe: 'קרן פנסיה / קופת גמל',
    nameHe: 'דוח שנתי ואישור מס — קרן פנסיה / קופת גמל לשנת {{tax_year}}',
    descriptionHe:
      'האישור השנתי למס הכנסה על ההפקדות לקרן פנסיה או לקופת גמל בשנת המס {{tax_year}} — לכל קופה בנפרד. מופק מהאזור האישי באתר החברה המנהלת, ולרוב מצורף לדוח השנתי של הקופה.',
    analysisHintHe:
      'דוח שנתי של קרן פנסיה או קופת גמל, או אישור מס שנתי על הפקדות: שם החברה המנהלת ושם הקופה, שם העמית ומספר הזהות, שנת המס וסכומי ההפקדות בשנה. אינו קביל: דוח רבעוני, או דוח של שנה אחרת.',
    discoveryQuestionHe: 'לאילו קרנות פנסיה וקופות גמל הפקדת בשנת המס, ובאילו חברות הן מנוהלות?',
    multiInstance: true,
    dateDependent: true,
  },
  {
    key: 'ar_study_fund',
    institutionBound: true,
    employerBound: true,
    shortNameHe: 'קרן השתלמות',
    nameHe: 'דוח שנתי ואישור מס — קרן השתלמות לשנת {{tax_year}}',
    descriptionHe:
      'האישור השנתי למס הכנסה על ההפקדות לקרן השתלמות בשנת המס {{tax_year}} — לכל קרן בנפרד. מופק מהאזור האישי באתר החברה המנהלת, ולרוב מצורף לדוח השנתי של הקרן.',
    analysisHintHe:
      'דוח שנתי של קרן השתלמות, או אישור מס שנתי על הפקדות לקרן השתלמות: שם החברה המנהלת ושם הקרן, שם העמית ומספר הזהות, שנת המס וסכומי ההפקדות בשנה. אינו קביל: דוח רבעוני, או דוח של שנה אחרת.',
    discoveryQuestionHe: 'האם הפקדת בשנת המס לקרן השתלמות, ובאיזו חברה היא מנוהלת?',
    multiInstance: true,
    dateDependent: true,
  },
  {
    key: 'ar_donation_receipts',
    shortNameHe: 'קבלות על תרומות',
    nameHe: 'קבלות על תרומות בשנת {{tax_year}}',
    descriptionHe:
      'קבלות על תרומות שניתנו בשנת המס {{tax_year}} למוסדות המוכרים לפי סעיף 46 לפקודת מס הכנסה — בקבלה מופיעים שם המוסד, הסכום, התאריך ואישור סעיף 46.',
    discoveryQuestionHe: 'האם תרמת בשנת המס למוסדות מוכרים, ויש בידך קבלות?',
    multiInstance: true,
    dateDependent: false,
  },
  {
    key: 'ar_other',
    shortNameHe: 'מסמך נוסף לדוח השנתי',
    nameHe: 'מסמכים נוספים לדוח השנתי',
    descriptionHe:
      'כל מסמך נוסף שנדרש לדוח השנתי לשנת {{tax_year}} ואינו מכוסה בסעיפים האחרים (למשל טופס 161 בעזיבת עבודה, אישורי ביטוח לאומי על תגמולים, אישור על סיום תואר, תעודת שחרור). הסעיף קיים כדי ששום מסמך לא יישאר מחוץ לרשימה.',
    discoveryQuestionHe: 'האם יש מסמך נוסף שנוגע לדוח השנתי ולא נשאלת עליו?',
    multiInstance: true,
    dateDependent: false,
  },
] as const;
