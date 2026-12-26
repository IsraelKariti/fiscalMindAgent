import * as clientPortalCredentials from '../../../db/queries/clientPortalCredentials.js';
import type { ClientRow } from '../../../db/types.js';
import { clientIdNumber } from './clientId.js';
import { normalizeIdNumber } from '../verifyChecks.js';
import { fundProductOfTitle } from './fundProductTitle.js';
import {
  FUND_PRODUCT_DEFINITE_HE,
  FUND_PRODUCT_WORDS_HE,
  fundProductOfItemName,
  type FundProduct,
  type NamedFundProduct,
} from './fundProduct.js';
import { productOfText } from './productOfText.js';
import { MANAGERS_INSURANCE_KIND, OTHER_KIND, type FetchedDocument, type LeftOutReason, type PortalCredentials } from './types.js';

export { MANAGERS_INSURANCE_KIND, OTHER_KIND };

/**
 * One kind of document a provider can fetch — the unit of both consent and
 * checklist-matching. A provider may offer several (Altshuler: pension + study
 * fund, fetched in one login); the tax authority offers exactly one. `key` is
 * stored in document_fetch_sessions.document_keys and passed to the runner to select
 * what to download.
 */
export interface FetchDocumentType {
  /** Stable id: session.document_keys entries, the runner's download selector, and (usually) FetchedDocument.kind. */
  key: string;
  /** Short Hebrew name of this document, for the LLM prompt. */
  documentDescriptionHe: string;
  /** True when a required-document row's name marks it as this document (what makes this type offerable). */
  matchesRequiredDocument(doc: { name: string }): boolean;
  /** Which downloaded files count toward this type's checklist item. Defaults to `doc.kind === key`. */
  ownsFetchedDocument?(doc: FetchedDocument): boolean;
  /**
   * The catalog type (declarationOfCapital/catalog.ts key) this document stands
   * for. Only read for a provider that takes every document it finds
   * (`takesAllDocuments`): a fetched kind with no row of this type that names
   * the provider creates its own row at delivery (openspec `phoenix-fetch`).
   */
  catalogTypeKey?: string;
  /**
   * True when the site lists this kind in a group it shares with another
   * product, so the group does not say which product a file is: the delivery
   * reads the product from the file itself and corrects the kind before it
   * chooses the list item (fetchedKinds.ts · resolveFetchedKinds, openspec
   * `harel-provident-fund-kind`). Default false: the kind the runner gave stands.
   */
  productReadFromFile?: boolean;
  /**
   * The code rule of that read (openspec `phoenix-provident-fund-kind`): given
   * the text of a downloaded file, the kind of this provider the file is and
   * the title that says so, or null when the text gives no answer. When set,
   * the delivery asks it first and calls the model only for a file it could
   * not decide. Only read on a type with `productReadFromFile`.
   */
  productFromText?(text: string): TextKindDecision | null;
  /**
   * True when the read of this type exists only to tell managers insurance
   * apart from a pension fund (the Phoenix sector "חיים/פנסיה"). For a client
   * whose list has no managers insurance type the read is switched off, and
   * every file of the type is handled by the kind the runner gave, as before
   * (`withoutManagersInsurance`, openspec `phoenix-fetch`).
   */
  productReadForManagersInsurance?: boolean;
  /**
   * The kinds the read of this type may decide. Any other answer, of the text
   * rule or of the model call, is no answer: the file keeps the kind the
   * runner gave. Left out, a read may decide any kind of the provider. The
   * Phoenix sector "חיים/פנסיה" holds a pension fund, managers insurance or a
   * risk policy, never a study fund, and the title rule of the "גמל והשתלמות"
   * sector is not applied to it (openspec `phoenix-fetch`).
   */
  productReadKinds?: readonly string[];
}

/** What the text rule of a document type decided for one file. */
export interface TextKindDecision {
  /** The kind of the provider the file is. Not read when `leftOut` is set. */
  kind: string;
  /** The words of the file that decided (the product words of a title, or a fixed mark of the file). */
  title: string;
  /** The product the rule named (productOfText.ts · TextProduct); unset for the title rule of the shared fund group. */
  product?: string;
  /** Set when the file is no document of the list: the delivery leaves it out. */
  leftOut?: LeftOutReason;
}

/**
 * Worker-side description of a portal the platform can fetch documents from.
 * Everything provider-specific that the generic session machinery (runner.ts,
 * deliver.ts) needs lives here: the fetchable document types, login credentials,
 * canned Hebrew progress lines, and delivery wording/labels. The browser steps
 * live in the runner sidecar's provider of the same id (src/browserRunner/).
 */
export interface FetchProviderSpec {
  /** Matches client_portal_credentials.provider, document_fetch_sessions.provider and the runner-side provider id. */
  id: string;
  /** Site name as client-facing Hebrew texts spell it. */
  siteNameHe: string;
  /** Where the site sends its one-time code — email (tax authority) or SMS. */
  otpChannel: 'email' | 'sms';
  /** The document types this provider can fetch (one login can produce several). */
  documents: FetchDocumentType[];
  /**
   * The fetch always takes every document type the site holds for the year,
   * whatever the checklist expects (openspec `phoenix-fetch`): the client's
   * consent is to the fetch itself, per-document consent is ignored, and a
   * kind with no row on the list gets one created at delivery. Every fund
   * site has it (Altshuler Shaham since 2026-12-26, owner's rule: a download
   * brings every document of the site, whatever the client declared).
   * Default false: per-document consent (the tax authority has one type).
   */
  takesAllDocuments?: boolean;
  /**
   * The site gives one file that can hold several fund products, so the
   * delivery reads the product of every page from its printed title, cuts a
   * file of several products into one file per product, and files each part
   * under the list item of its own product (deliver.ts, openspec
   * `altshuler-file-split-by-fund`). `matchesRequiredDocument` of such a
   * provider's types then serves the offer only: which site document waits for
   * which list item. `itemProduct` reads the fund product a list item of the
   * site names (null for a row that is no fund item of the site). Default: unset.
   */
  fundPartsFromFile?: { itemProduct(name: string): NamedFundProduct | null };
  /**
   * The site keeps only capital declaration files (openspec `document-fetch`,
   * owner's rule of 2026-12-26): for a client of the capital declaration
   * agent, the delivery first reads the text of every downloaded file in code
   * and drops a file that does not hold the words "אישור מס להצהרת הון"
   * (keepCapitalDeclarationFiles.ts). A dropped file is never stored. Default
   * false: every downloaded file is delivered.
   */
  keepsOnlyCapitalDeclarationFiles?: boolean;
  /**
   * Gathers what the runner needs to log in for this client. Null when a
   * required value is missing — the fetch then fails before touching the site.
   */
  buildCredentials(client: ClientRow): Promise<PortalCredentials | null>;
  /** Canned Hebrew progress lines the system sends directly (no LLM) as the fetch moves. */
  messages: {
    /** Sent the moment the login submit fired the real OTP — the code lives ~4 minutes, so this must land instantly. */
    otpSent: string;
    loginFailed: string;
    busy: string;
    otpExpired: string;
    otpRejected: string;
    otpGaveUp: string;
    downloadFailed: string;
    /** Login worked but the site listed no matching documents for the year — a retry won't help (NoDocumentsOnSiteError). */
    noDocumentsOnSite: string;
  };
  /** Client-facing wording for a successful delivery. */
  delivery: {
    /**
     * WhatsApp confirmation line — what was fetched and where the copies went.
     * `createdKinds` names the document kinds the delivery added to the list
     * because the site held them and the list did not (takesAllDocuments
     * providers only; empty otherwise) — the client is told after the fact.
     * For a `fundPartsFromFile` provider the entries are fund products
     * (fundProduct.ts · FundProduct), one per item the delivery created.
     */
    waConfirmation(docs: FetchedDocument[], canEmail: boolean, createdKinds?: string[]): string;
    emailSubject(docs: FetchedDocument[], taxYear: number): string;
    /** Body lines after the greeting (deliver.ts adds 'שלום,' and joins). */
    emailBodyLines(docs: FetchedDocument[], taxYear: number): string[];
    /** client_files.label for a fetched doc, or null for no label. */
    fileLabel(doc: FetchedDocument, taxYear: number): string | null;
  };
}

/** The words of a list item name that mark managers insurance or a savings policy. */
const MANAGERS_INSURANCE_NAME = /ביטוח מנהלים|פוליס/;
/** A policy that is no savings policy: the home contents policy of the list ("פוליסת ביטוח תכולה"). No site downloads it. */
const HOME_POLICY_NAME = /תכולה/;

/** True when a list item name names managers insurance or a savings policy. */
export function namesManagersInsurance(name: string): boolean {
  return MANAGERS_INSURANCE_NAME.test(name) && !HOME_POLICY_NAME.test(name);
}

/**
 * The text rule of a file whose place does not say what it is (openspec
 * `document-fetch`): the product the file prints (productOfText.ts), as a kind
 * of the provider. A study fund and a pension or provident fund are the two
 * kinds every fund site has; managers insurance is the kind of the four
 * insurance companies (a provider without it gets no code answer for such a
 * file, and the model call then decides); life insurance with no savings is
 * left out.
 */
export function kindOfFileText(text: string): TextKindDecision | null {
  const found = productOfText(text);
  if (!found) return null;
  const base = { title: found.words, product: found.product };
  switch (found.product) {
    case 'study_fund':
      return { kind: 'study_fund_annual', ...base };
    case 'provident_fund':
    case 'pension_fund':
      return { kind: 'pension_annual', ...base };
    case 'managers_insurance':
      return { kind: MANAGERS_INSURANCE_KIND, ...base };
    case 'life_insurance_no_savings':
      return { kind: OTHER_KIND, ...base, leftOut: 'no_savings' };
  }
}

/**
 * The text rule of a file of the Phoenix sector "חיים/פנסיה" (openspec
 * `phoenix-fetch`, "The product of a Phoenix file of the pension sector is
 * read from the file"): a pension fund, managers insurance, or life insurance
 * with no savings. The title of a tax certificate ("אישור מס עבור …"), which
 * decides a file of the "גמל והשתלמות" sector, is not applied here: a file it
 * alone would decide gets no code answer.
 */
export function pensionSectorKindOfText(text: string): TextKindDecision | null {
  const found = kindOfFileText(text);
  return found && (found.product === 'study_fund' || found.product === 'provident_fund') ? null : found;
}

/**
 * The document type every fund site has for a file whose place on the site
 * holds no word the runner knows (a section, a sector, a product, a card, a
 * tab nobody mapped). It stands for no list item: what such a file is, is read
 * from the file, and the file then carries one of the provider's other kinds
 * or is left out (fetchedKinds.ts · resolveFetchedKinds).
 */
function otherDocumentType(): FetchDocumentType {
  return {
    key: OTHER_KIND,
    documentDescriptionHe: 'מסמך שהמקום שלו באתר אינו אומר מהו — נקבע לפי תוכן הקובץ',
    matchesRequiredDocument: () => false,
    productReadFromFile: true,
    productFromText: kindOfFileText,
  };
}

/**
 * The managers insurance document type of an insurance company (Phoenix,
 * Harel, Menora Mivtachim, Migdal; openspec `document-fetch`, "Managers
 * insurance is a product of a download"). A list item counts when its name
 * names the company and managers insurance or a savings policy. No file comes
 * with this kind from the runner: a file gets it when its content was read.
 */
function managersInsuranceType(companyName: RegExp, siteNameHe: string): FetchDocumentType {
  return {
    key: MANAGERS_INSURANCE_KIND,
    documentDescriptionHe: `דוח שנתי מקוצר ואישור מס להצהרת הון — ביטוח מנהלים / פוליסת חיסכון (${siteNameHe})`,
    matchesRequiredDocument: (doc) => companyName.test(doc.name) && namesManagersInsurance(doc.name),
    catalogTypeKey: 'life_insurance_savings',
  };
}

/**
 * The description of a provider for a client whose list has no managers
 * insurance type (today: the annual report agent): without that document type,
 * and without the read that exists only to tell it apart. A file whose content
 * says managers insurance then maps to no kind of the provider (openspec
 * `document-fetch`).
 */
export function withoutManagersInsurance(spec: FetchProviderSpec): FetchProviderSpec {
  if (!spec.documents.some((t) => t.key === MANAGERS_INSURANCE_KIND)) return spec;
  return {
    ...spec,
    documents: spec.documents
      .filter((t) => t.key !== MANAGERS_INSURANCE_KIND)
      .map((t) => (t.productReadForManagersInsurance ? { ...t, productReadFromFile: false, productFromText: undefined } : t)),
  };
}

/** What of a client's agent type decides the description of a provider: its own list of document types. */
export interface FetchSpecProfile {
  catalog: readonly { key: string }[];
  fetchTypeKey(capitalTypeKey: string): string;
}

/**
 * The description of a provider for a client of the given agent type: as
 * registered when the client's list has a managers insurance type, and without
 * that type otherwise (`withoutManagersInsurance`). The offer of a download,
 * the planner input and the delivery all use the same description, so a list
 * item never makes a site offerable for a product the delivery cannot file.
 */
export function specForProfile(spec: FetchProviderSpec, profile: FetchSpecProfile | null | undefined): FetchProviderSpec {
  if (!profile) return spec;
  const hasManagersInsuranceType = profile.catalog.some((t) => t.key === profile.fetchTypeKey('life_insurance_savings'));
  return hasManagersInsuranceType ? spec : withoutManagersInsurance(spec);
}

/**
 * The document types of a provider that can stand for a list item: all of
 * them except the type `other`, which stands for no item and is never shown
 * to the planner (it only tells the runner to walk a place nobody mapped).
 */
export function listedDocumentTypes(spec: Pick<FetchProviderSpec, 'documents'>): FetchDocumentType[] {
  return spec.documents.filter((t) => t.key !== OTHER_KIND);
}

/** The product noun of a managers insurance file, for the client-facing texts. */
const MANAGERS_INSURANCE_NOUN_HE = 'ביטוח המנהלים';

/**
 * The "also found" sentence of a confirmation, for one product noun the list
 * did not hold. "ביטוח" is masculine; the fund nouns are feminine.
 */
function alsoFoundSentence(noun: string): string {
  const pronoun = noun === MANAGERS_INSURANCE_NOUN_HE ? 'אותו' : 'אותה';
  return ` מצאתי שם גם את ${noun} שלך — הוספתי ${pronoun} לרשימת המסמכים.`;
}

/** The product word of a kind for an email subject (no article). */
function subjectProductOfKind(kind: string | null | undefined): string {
  if (kind === 'study_fund_annual') return 'קרן השתלמות';
  if (kind === MANAGERS_INSURANCE_KIND) return 'ביטוח מנהלים';
  return 'פנסיה';
}

/** Does this fetched file count toward the given document type's checklist item? */
export function typeOwnsFetched(type: FetchDocumentType, doc: FetchedDocument): boolean {
  return type.ownsFetchedDocument ? type.ownsFetchedDocument(doc) : doc.kind === type.key;
}

// ── Israel Tax Authority ────────────────────────────────────────────────────

/** The real per-employer forms, excluding the ride-along salary summary. */
const form106sOf = (docs: FetchedDocument[]): FetchedDocument[] => docs.filter((d) => d.kind !== 'salary_summary');
const summaryOf = (docs: FetchedDocument[]): FetchedDocument | undefined =>
  docs.find((d) => d.kind === 'salary_summary');

/**
 * What the client is told was fetched: the 106 count reflects only the real
 * per-employer forms — the salary summary is named separately, never counted
 * as if it were another employer's 106.
 */
function taxAuthorityFetchedWhat(docs: FetchedDocument[]): string {
  const forms = form106sOf(docs);
  const summaryDoc = summaryOf(docs);
  return forms.length === 0
    ? 'את ריכוז נתוני השכר השנתי שלך'
    : (forms.length === 1 ? 'את טופס ה-106 שלך' : `${forms.length} טפסי 106 שלך (אחד מכל מעסיק)`) +
        (summaryDoc ? ' יחד עם ריכוז נתוני השכר השנתי' : '');
}

const israelTaxAuthoritySpec: FetchProviderSpec = {
  id: 'israel_tax_authority',
  siteNameHe: 'רשות המסים',
  otpChannel: 'email',

  documents: [
    {
      key: 'form106',
      documentDescriptionHe: 'טופס 106 (טופס אחד מכל מעסיק אם יש כמה)',
      matchesRequiredDocument: (doc) => /106/.test(doc.name),
      // One login yields every employer's 106 plus the salary summary; all of
      // them satisfy the single 106 checklist item.
      ownsFetchedDocument: () => true,
    },
  ],

  async buildCredentials(client: ClientRow): Promise<PortalCredentials | null> {
    const creds = await clientPortalCredentials.getForClient(client.id, 'israel_tax_authority');
    if (!creds) return null;
    // Padded to 9 digits like every other site login (clientIdNumber).
    return { idNumber: normalizeIdNumber(creds.id_number), userCode: creds.user_code };
  },

  messages: {
    otpSent: 'הקוד נשלח אליך הרגע מרשות המסים לתיבת האימייל שלך 📧 הוא תקף לדקות ספורות — אנא שלח/י לי אותו כאן ברגע שהוא מגיע.',
    loginFailed: 'מצטער, לא הצלחתי להתחבר לאתר רשות המסים כרגע. נוכל לנסות שוב מאוחר יותר.',
    busy: 'אני מטפל כרגע בכמה בקשות במקביל — ננסה שוב בעוד מספר דקות.',
    otpExpired: 'הקוד הגיע מאוחר מדי ופג תוקפו. נוכל להתחיל את התהליך מחדש מתי שנוח לך.',
    otpRejected: 'הקוד לא התקבל. אנא בדוק/י ושלח/י שוב את הקוד שקיבלת באימייל מרשות המסים.',
    otpGaveUp: 'לא הצלחנו לאמת את הקוד. נוכל לנסות את התהליך שוב מאוחר יותר.',
    downloadFailed: 'הזדהיתי בהצלחה אך לא הצלחתי להוריד את הטופס כרגע. נוכל לנסות שוב מאוחר יותר.',
    noDocumentsOnSite:
      'הזדהיתי בהצלחה באתר רשות המסים, אך לא נמצאו שם טפסים זמינים לשנה המבוקשת. ייתכן שהטופס טרם פורסם באתר — נבדוק את זה מול המשרד ונעדכן אותך.',
  },

  delivery: {
    waConfirmation(docs: FetchedDocument[], canEmail: boolean): string {
      const single = docs.length === 1;
      const fetchedWhat = taxAuthorityFetchedWhat(docs);
      return canEmail
        ? `הצלחתי למשוך ${fetchedWhat} מרשות המסים 🎉 ${single ? 'שלחתי לך עותק למייל.' : 'שלחתי לך עותקים למייל.'}`
        : `הצלחתי למשוך ${fetchedWhat} מרשות המסים 🎉 ${single ? 'המסמך נשמר והועבר לרואה החשבון.' : 'המסמכים נשמרו והועברו לרואה החשבון.'}`;
    },

    emailSubject(docs: FetchedDocument[], taxYear: number): string {
      return form106sOf(docs).length > 1 ? `טפסי 106 לשנת ${taxYear}` : `טופס 106 לשנת ${taxYear}`;
    },

    emailBodyLines(docs: FetchedDocument[], taxYear: number): string[] {
      const forms = form106sOf(docs);
      const summaryDoc = summaryOf(docs);
      const employerLines = forms.filter((d) => d.employerName).map((d) => `• ${d.employerName}`);
      return [
        forms.length === 0
          ? `מצורף ריכוז נתוני השכר שלך לשנת ${taxYear}, שנמשך עבורך מרשות המסים.`
          : forms.length === 1
            ? `מצורף טופס ה-106 שלך לשנת ${taxYear}, שנמשך עבורך מרשות המסים.`
            : `מצורפים ${forms.length} טפסי ה-106 שלך לשנת ${taxYear}, שנמשכו עבורך מרשות המסים — טופס אחד מכל מעסיק:`,
        ...(forms.length > 1 && employerLines.length > 0 ? ['', ...employerLines] : []),
        ...(summaryDoc && forms.length > 0
          ? ['', `מצורף גם ריכוז נתוני השכר מכלל המעסיקים לשנת ${taxYear} — סיכום עזר שמופק באזור האישי של רשות המסים.`]
          : []),
      ];
    },

    fileLabel(doc: FetchedDocument, taxYear: number): string | null {
      if (doc.kind === 'salary_summary') return `ריכוז נתוני שכר מכלל המעסיקים ${taxYear}`;
      return doc.employerName ? `טופס 106 — ${doc.employerName}` : null;
    },
  },
};

// ── Altshuler Shaham ────────────────────────────────────────────────────────

/** A required-document name that mentions Altshuler Shaham. */
const ALTSHULER_NAME = /אלטשולר/;

/**
 * The fund product an Altshuler list item names (openspec `altshuler-fetch`):
 * the word rule of fundProduct.ts, for a name that mentions the company.
 * `'general'` for a name that holds both "גמל" and "פנסיה"; null for a row of
 * another company and for a securities or insurance row of this one.
 */
export function altshulerItemProduct(name: string): NamedFundProduct | null {
  return ALTSHULER_NAME.test(name) ? fundProductOfItemName(name) : null;
}

/**
 * The fund product of a delivered Altshuler part: the product code read from
 * its page titles, else the product of the site tab it came from (a file in
 * which code found no title keeps the kind the runner gave).
 */
function altshulerProductOf(doc: Pick<FetchedDocument, 'kind' | 'fundProduct'>): FundProduct {
  return doc.fundProduct ?? (doc.kind === 'study_fund_annual' ? 'study_fund' : 'pension_fund');
}

/**
 * True for a file of a tab nobody has seen in which code found no fund title:
 * neither the file nor its tab says which product it is.
 */
function altshulerProductUnknown(doc: Pick<FetchedDocument, 'kind' | 'fundProduct'>): boolean {
  return !doc.fundProduct && doc.kind === OTHER_KIND;
}

/**
 * The products of a delivery, each once, in document order. A file whose
 * product is not known names no product, unless the delivery holds no other
 * file (the wording then needs one, and the pension fund is the old default).
 */
function altshulerProducts(docs: FetchedDocument[]): FundProduct[] {
  const known = docs.filter((d) => !altshulerProductUnknown(d));
  return [...new Set((known.length > 0 ? known : docs).map((d) => altshulerProductOf(d)))];
}

/** Joins Hebrew product nouns with the right conjunction ("א' ו-ב'"). */
function joinHe(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ו${items[items.length - 1]}`;
}

/**
 * Altshuler Shaham (בית השקעות). One SMS-OTP login pulls, from every tab the
 * site's reports page shows, every report of the tax year that is not
 * quarterly and not detailed (today: "דוח שנתי מקוצר ואישורי מס" of each tab;
 * the reports of two tabs share one filename on the site). The area "דוחות
 * תקופתיים – פסגות" is never opened.
 *
 * The first two document keys name the two known tabs, not two products
 * (openspec `altshuler-fetch`): `pension_annual` is the "פנסיה" tab, which
 * holds the pension fund; `study_fund_annual` is the "גמל" tab, which holds
 * the study fund, the provident fund and the investment provident fund in ONE
 * file. The third key, `other`, is any other tab the page shows. The keys are
 * stored on sessions and sent to the runner, so they keep their names. A
 * session always carries all three (`takesAllDocuments`), so every tab is
 * walked whatever the client's list holds.
 * Which products a downloaded file holds is read from the file itself at
 * delivery (`fundPartsFromFile`), so the matchers below serve the offer only.
 *
 * The download is wide (openspec `pension-all-year-files`), and the delivery
 * keeps only the files whose text holds "אישור מס להצהרת הון"
 * (`keepsOnlyCapitalDeclarationFiles`); every other file is dropped unread by
 * a model and is never stored.
 */
const altshulerShahamSpec: FetchProviderSpec = {
  id: 'altshuler_shaham',
  siteNameHe: 'אלטשולר שחם',
  otpChannel: 'sms',
  fundPartsFromFile: { itemProduct: altshulerItemProduct },
  keepsOnlyCapitalDeclarationFiles: true,
  // Every tab is walked on every download, whatever the list holds (owner,
  // 2026-12-26): a client who declared a study fund only still gets the file
  // of the "פנסיה" tab, and its fund gets a list item at delivery
  // (fetchedRows.ts · planFundPartRows).
  takesAllDocuments: true,

  documents: [
    {
      key: 'pension_annual',
      documentDescriptionHe: 'דוח שנתי ואישורי מס — קרן פנסיה (לשונית "פנסיה")',
      // The "פנסיה" tab waits for a pension fund item, and for a general item
      // ("קופות גמל ופנסיה"), which may stand for a pension fund too.
      matchesRequiredDocument: (doc) => {
        const product = altshulerItemProduct(doc.name);
        return product === 'pension_fund' || product === 'general';
      },
      catalogTypeKey: 'pension_provident',
    },
    {
      key: 'study_fund_annual',
      documentDescriptionHe: 'דוח שנתי ואישורי מס — קרן השתלמות, קופת גמל וקופת גמל להשקעה (לשונית "גמל", קובץ אחד לכולן)',
      // The "גמל" tab waits for an item of any of its three products, and for
      // a general item, which may stand for a provident fund too.
      matchesRequiredDocument: (doc) => {
        const product = altshulerItemProduct(doc.name);
        return product !== null && product !== 'pension_fund';
      },
      catalogTypeKey: 'study_fund',
    },
    // A tab the page shows next to the two known ones. Its file is read from
    // its content like the other two (`fundPartsFromFile`), so this type asks
    // for no read of its own; it exists so the runner is sent the key.
    { key: OTHER_KIND, documentDescriptionHe: 'דוח מלשונית אחרת באתר — נקבע לפי תוכן הקובץ', matchesRequiredDocument: () => false },
  ],

  async buildCredentials(client: ClientRow): Promise<PortalCredentials | null> {
    // The login needs a national ID and the client's phone (the WhatsApp
    // number). The ID comes from clientIdNumber's shared order: own
    // credentials row → tax-authority row → the id the kickoff stored from
    // the CRM card (openspec `document-fetch`).
    const idNumber = (await clientIdNumber(client, 'altshuler_shaham'))?.id;
    if (!idNumber || !client.wa_phone) return null;
    return { idNumber, phoneNumber: client.wa_phone };
  },

  messages: {
    otpSent: 'הקוד נשלח אליך הרגע מאלטשולר שחם ב-SMS 📱 הוא תקף לדקות ספורות — אנא שלח/י לי אותו כאן ברגע שהוא מגיע.',
    loginFailed: 'מצטער, לא הצלחתי להתחבר לאתר אלטשולר שחם כרגע. נוכל לנסות שוב מאוחר יותר.',
    busy: 'אני מטפל כרגע בכמה בקשות במקביל — ננסה שוב בעוד מספר דקות.',
    otpExpired: 'הקוד הגיע מאוחר מדי ופג תוקפו. נוכל להתחיל את התהליך מחדש מתי שנוח לך.',
    otpRejected: 'הקוד לא התקבל. אנא בדוק/י ושלח/י שוב את הקוד שקיבלת ב-SMS מאלטשולר שחם.',
    otpGaveUp: 'לא הצלחנו לאמת את הקוד. נוכל לנסות את התהליך שוב מאוחר יותר.',
    downloadFailed: 'הזדהיתי בהצלחה אך לא הצלחתי להוריד את הדוח כרגע. נוכל לנסות שוב מאוחר יותר.',
    noDocumentsOnSite:
      'הזדהיתי בהצלחה באתר אלטשולר שחם, אך לא נמצאו שם דוחות לשנה המבוקשת. ייתכן שהדוח טרם פורסם או שהחשבון מתנהל בחברה אחרת — נבדוק את זה מול המשרד ונעדכן אותך.',
  },

  delivery: {
    // `docs` are the parts of the delivery (one per fund product of a cut
    // file); `createdProducts` are the products that got a new list item.
    waConfirmation(docs: FetchedDocument[], canEmail: boolean, createdProducts: string[] = []): string {
      const products = joinHe(altshulerProducts(docs).map((p) => FUND_PRODUCT_DEFINITE_HE[p]));
      const single = docs.length === 1;
      const tail = canEmail
        ? single
          ? 'שלחתי לך עותק למייל.'
          : 'שלחתי לך עותקים למייל.'
        : single
          ? 'המסמך נשמר והועבר לרואה החשבון.'
          : 'המסמכים נשמרו והועברו לרואה החשבון.';
      // A product the list did not hold: told after the fact, as the other fund sites do.
      const alsoFound = createdProducts
        .filter((p): p is FundProduct => p in FUND_PRODUCT_DEFINITE_HE)
        .map((p) => ` מצאתי שם גם את ${FUND_PRODUCT_DEFINITE_HE[p]} שלך — הוספתי אותה לרשימת המסמכים.`);
      return `הצלחתי למשוך את הדוח השנתי ואישורי המס של ${products} שלך מאלטשולר שחם 🎉 ${tail}${alsoFound.join('')}`;
    },

    emailSubject(docs: FetchedDocument[], taxYear: number): string {
      const products = joinHe(altshulerProducts(docs).map((p) => FUND_PRODUCT_WORDS_HE[p]));
      return `דוח שנתי ואישורי מס (${products}) - אלטשולר שחם - ${taxYear}`;
    },

    emailBodyLines(docs: FetchedDocument[], taxYear: number): string[] {
      return [
        `מצורפים הדוחות השנתיים ואישורי המס שלך לשנת ${taxYear}, שנמשכו עבורך מאלטשולר שחם:`,
        '',
        ...altshulerProducts(docs).map((p) => `• דוח שנתי ואישורי מס — ${FUND_PRODUCT_WORDS_HE[p]}`),
      ];
    },

    fileLabel(doc: FetchedDocument, taxYear: number): string | null {
      // A file of an unknown tab with no fund title names no product.
      if (!doc.fundProducts?.length && altshulerProductUnknown(doc)) return `דוח שנתי ואישורי מס — אלטשולר שחם ${taxYear}`;
      // The original of a file that was cut names every product it holds.
      const products = doc.fundProducts?.length ? doc.fundProducts : [altshulerProductOf(doc)];
      return `דוח שנתי ואישורי מס — ${joinHe(products.map((p) => FUND_PRODUCT_WORDS_HE[p]))} — אלטשולר שחם ${taxYear}`;
    },
  },
};

// ── Harel ───────────────────────────────────────────────────────────────────

/** A required-document name that mentions Harel. */
const HAREL_NAME = /הראל|harel/i;

/** Human product noun per Harel document kind, for delivery wording. */
function harelProductNoun(kind: string | null | undefined): string {
  if (kind === MANAGERS_INSURANCE_KIND) return MANAGERS_INSURANCE_NOUN_HE;
  return kind === 'pension_annual' ? 'הפנסיה' : 'קרן ההשתלמות';
}

/** The distinct products in a delivery, joined for Hebrew prose ("הפנסיה וקרן ההשתלמות"). */
function harelProducts(docs: FetchedDocument[]): string {
  return joinHe([...new Set(docs.map((d) => harelProductNoun(d.kind)))]);
}

/** A fetched Harel doc's display name: the on-site row title, else a generic noun of its product. */
function harelDocName(doc: FetchedDocument): string {
  return doc.title ?? `דוח שנתי — ${harelProductNoun(doc.kind)}`;
}

/**
 * Harel (הראל ביטוח ופיננסים). One SMS-OTP login pulls the tax year's annual
 * documents for EVERY study fund, pension and life policy the client holds
 * there — the personal area's דוחות תקופתיים list filtered per תחום (גמל
 * והשתלמות, then פנסיה, then פוליסות חיים) + שנתי + the year, all rounds in
 * the same session (openspec `harel-fetch`). The section פוליסות חיים is where
 * managers insurance sits; it does not say what a file is, so its files come
 * with the kind `other` and are decided from their content. A client can hold
 * several funds/accounts and Harel names
 * the report documents freely (דוח תקופתי מקוצר / דוחות תקופתיים / אישור מס דוח
 * שנתי מקוצר…, verified live 2026-07-27), so the runner downloads each whole
 * filtered list except the full annual report (the type "דוחות תקופתיים",
 * never downloaded) and each file carries its on-site row title (doc type +
 * account), never a hardcoded document name. Like Phoenix, the fetch brings
 * everything it finds: a kind the list lacks gets its own row at delivery.
 * The גמל והשתלמות group holds provident funds too, so the delivery reads the
 * product of each of its accounts from the files before it files them
 * (`productReadFromFile`, openspec `harel-provident-fund-kind`): in code, from
 * the title of the account's tax certificate (`productFromText`, openspec
 * `phoenix-provident-fund-kind`), and with a model call only for an account
 * none of whose files holds that title.
 *
 * The download is wide (openspec `pension-all-year-files`), and the delivery
 * keeps only the files whose text holds "אישור מס להצהרת הון"
 * (`keepsOnlyCapitalDeclarationFiles`); every other file is dropped unread by
 * a model and is never stored.
 * So of a study fund account only its tax certificate file stays, not the
 * short report next to it.
 */
const harelSpec: FetchProviderSpec = {
  id: 'harel',
  siteNameHe: 'הראל',
  // The login modal offers נייד/SMS (its default) or מייל; the runner confirms
  // נייד, so the code goes by SMS to the client's phone (openspec
  // `harel-otp-by-sms`).
  otpChannel: 'sms',
  takesAllDocuments: true,
  keepsOnlyCapitalDeclarationFiles: true,

  documents: [
    {
      key: 'pension_annual',
      documentDescriptionHe: 'דוח שנתי ואישורי מס — פנסיה / קופת גמל (כל הדוחות אם יש כמה)',
      matchesRequiredDocument: (doc) =>
        HAREL_NAME.test(doc.name) && /פנסיה|גמל/.test(doc.name) && !/השתלמות/.test(doc.name) && !namesManagersInsurance(doc.name),
      catalogTypeKey: 'pension_provident',
    },
    {
      key: 'study_fund_annual',
      documentDescriptionHe: 'דוח שנתי ואישורי מס — קרן השתלמות (כל הדוחות אם יש כמה קרנות)',
      matchesRequiredDocument: (doc) => HAREL_NAME.test(doc.name) && /השתלמות/.test(doc.name),
      catalogTypeKey: 'study_fund',
      // Harel's reports page lists provident funds and study funds in one
      // group ("גמל והשתלמות") with no product per row, so a file of this
      // round may be a provident fund (openspec `harel-provident-fund-kind`).
      productReadFromFile: true,
      // The account's tax certificate names the product in its title; the
      // short report does not (real files, 2026-12-24).
      productFromText: fundProductOfTitle,
    },
    // Managers insurance sits in the section "פוליסות חיים", whose files come
    // with the kind `other` and are read from their content.
    managersInsuranceType(HAREL_NAME, 'הראל'),
    otherDocumentType(),
  ],

  async buildCredentials(client: ClientRow): Promise<PortalCredentials | null> {
    // The login needs a national ID and the client's phone (the WhatsApp
    // number). The ID comes from clientIdNumber's shared order: own
    // credentials row → tax-authority row → the id the kickoff stored from
    // the CRM card (openspec `document-fetch`).
    const idNumber = (await clientIdNumber(client, 'harel'))?.id;
    if (!idNumber || !client.wa_phone) return null;
    return { idNumber, phoneNumber: client.wa_phone };
  },

  messages: {
    otpSent: 'הקוד נשלח אליך הרגע מהראל ב-SMS 📱 הוא תקף לדקות ספורות — אנא שלח/י לי אותו כאן ברגע שהוא מגיע.',
    loginFailed: 'מצטער, לא הצלחתי להתחבר לאתר הראל כרגע. נוכל לנסות שוב מאוחר יותר.',
    busy: 'אני מטפל כרגע בכמה בקשות במקביל — ננסה שוב בעוד מספר דקות.',
    otpExpired: 'הקוד הגיע מאוחר מדי ופג תוקפו. נוכל להתחיל את התהליך מחדש מתי שנוח לך.',
    otpRejected: 'הקוד לא התקבל. אנא בדוק/י ושלח/י שוב את הקוד שקיבלת ב-SMS מהראל.',
    otpGaveUp: 'לא הצלחנו לאמת את הקוד. נוכל לנסות את התהליך שוב מאוחר יותר.',
    downloadFailed: 'הזדהיתי בהצלחה אך לא הצלחתי להוריד את הדוח כרגע. נוכל לנסות שוב מאוחר יותר.',
    noDocumentsOnSite:
      'הזדהיתי בהצלחה באתר הראל, אך לא נמצאו שם דוחות פנסיה או קרן השתלמות לשנה המבוקשת. ייתכן שהדוח טרם פורסם או שהחיסכון מתנהל בחברה אחרת — נבדוק את זה מול המשרד ונעדכן אותך.',
  },

  delivery: {
    waConfirmation(docs: FetchedDocument[], canEmail: boolean, createdKinds: string[] = []): string {
      const single = docs.length === 1;
      const fetchedWhat = single
        ? `את הדוח השנתי של ${harelProducts(docs)} שלך`
        : `${docs.length} דוחות שנתיים של ${harelProducts(docs)} שלך`;
      const tail = canEmail
        ? single
          ? 'שלחתי לך עותק למייל.'
          : 'שלחתי לך עותקים למייל.'
        : single
          ? 'המסמך נשמר והועבר לרואה החשבון.'
          : 'המסמכים נשמרו והועברו לרואה החשבון.';
      // A kind the list did not expect: told after the fact (openspec `harel-fetch`).
      const alsoFound = createdKinds.map((kind) => alsoFoundSentence(harelProductNoun(kind)));
      return `הצלחתי למשוך ${fetchedWhat} מהראל 🎉${alsoFound.join('')} ${tail}`;
    },

    emailSubject(docs: FetchedDocument[], taxYear: number): string {
      return docs.length > 1
        ? `דוחות שנתיים ${harelProducts(docs)} - הראל - ${taxYear}`
        : `דוח שנתי ${harelProducts(docs)} - הראל - ${taxYear}`;
    },

    emailBodyLines(docs: FetchedDocument[], taxYear: number): string[] {
      return [
        docs.length === 1
          ? `מצורף הדוח השנתי של ${harelProducts(docs)} שלך לשנת ${taxYear}, שנמשך עבורך מהראל.`
          : `מצורפים ${docs.length} הדוחות השנתיים של ${harelProducts(docs)} שלך לשנת ${taxYear}, שנמשכו עבורך מהראל:`,
        ...(docs.length > 1 ? ['', ...docs.map((d) => `• ${harelDocName(d)} — ${harelProductNoun(d.kind)}`)] : []),
      ];
    },

    fileLabel(doc: FetchedDocument, taxYear: number): string | null {
      return `${harelDocName(doc)} — הראל ${taxYear}`;
    },
  },
};

// ── Phoenix ─────────────────────────────────────────────────────────────────

/** A required-document name that mentions Phoenix (any spelling the catalog or the planner uses). */
const PHOENIX_NAME = /פניקס|phoenix/i;

/**
 * Human product noun of a fetched Phoenix file, for delivery wording. A file
 * of the pension / provident kind whose product was read from its content came
 * from the sector "גמל והשתלמות" and is not a study fund, so it is a provident
 * fund; pension funds sit under the pension sector and are never read
 * (openspec `phoenix-provident-fund-kind`).
 */
function phoenixProductNoun(doc: Pick<FetchedDocument, 'kind' | 'productRead'>): string {
  if (doc.kind === 'study_fund_annual') return 'קרן ההשתלמות';
  if (doc.kind === MANAGERS_INSURANCE_KIND) return MANAGERS_INSURANCE_NOUN_HE;
  return phoenixReadAsProvidentFund(doc) ? 'קופת הגמל' : 'הפנסיה';
}

/**
 * Whether a Phoenix file of the pension / provident kind is a provident fund.
 * A read that names a product says so itself. A read that names none (the
 * title rule of the shared sector, a model call) was of a file of the sector
 * "גמל והשתלמות" that is not a study fund, unless the runner gave the file the
 * pension kind or no kind: such a file came from the pension sector or from a
 * sector nobody mapped, and is called a pension.
 */
function phoenixReadAsProvidentFund(doc: Pick<FetchedDocument, 'productRead'>): boolean {
  const read = doc.productRead;
  if (!read) return false;
  if (read.product) return read.product === 'provident_fund';
  return read.fromKind == null || read.fromKind === 'study_fund_annual';
}

/** The product nouns of a delivery, each once, in document order. */
function phoenixProducts(docs: FetchedDocument[]): string {
  return joinHe([...new Set(docs.map((d) => phoenixProductNoun(d)))]);
}

/** The product nouns of the delivery's files of one kind, for the "also found" sentence. */
function phoenixProductsOfKind(docs: FetchedDocument[], kind: string): string {
  const ofKind = docs.filter((d) => d.kind === kind);
  return ofKind.length > 0 ? phoenixProducts(ofKind) : phoenixProductNoun({ kind });
}

/** The same products without the article, for the email subject. */
function phoenixSubjectProduct(doc: FetchedDocument): string {
  if (doc.kind === 'study_fund_annual') return 'קרן השתלמות';
  if (doc.kind === MANAGERS_INSURANCE_KIND) return 'ביטוח מנהלים';
  return phoenixReadAsProvidentFund(doc) ? 'קופת גמל' : 'פנסיה';
}

/**
 * Phoenix (הפניקס). One SMS-OTP login pulls the tax year's annual documents
 * of every sector of the reports list except health and dental: the pension
 * fund and managers insurance (rows under תחום חיים/פנסיה), the study fund and
 * the provident funds (rows under גמל והשתלמות), and any other sector, whose
 * files come with the kind `other`. The runner walks
 * every page of the personal area's reports list and takes the rows whose
 * NAME carries the tax year and is neither a quarterly nor a detailed report
 * ("דוח מפורט …" / "דוח שנתי מלא …" are never downloaded; openspec
 * `phoenix-fetch`); a client can hold several policies with the same report
 * name, so each file carries its on-site row title. The sector גמל והשתלמות
 * holds provident funds too, so the delivery reads the product of each of its
 * files before it files them: in code, from the title of the file's tax
 * certificate, and with a model call only for a file with no such title
 * (openspec `phoenix-provident-fund-kind`). The sector חיים/פנסיה holds
 * managers insurance too, so a file of it is read as well, and the read
 * decides between a pension fund and managers insurance only
 * (`pensionSectorKindOfText`, `productReadKinds`).
 *
 * The download is wide (openspec `pension-all-year-files`), and the delivery
 * keeps only the files whose text holds "אישור מס להצהרת הון"
 * (`keepsOnlyCapitalDeclarationFiles`); every other file is dropped unread by
 * a model and is never stored.
 */
const phoenixSpec: FetchProviderSpec = {
  id: 'phoenix',
  siteNameHe: 'הפניקס',
  otpChannel: 'sms',
  // The owner's rule (2026-11-24): the walk takes every kind whatever the list
  // holds, and a kind the list lacks gets its row at delivery.
  takesAllDocuments: true,
  keepsOnlyCapitalDeclarationFiles: true,

  documents: [
    {
      key: 'pension_annual',
      documentDescriptionHe: 'דוח שנתי ואישורי מס — פנסיה / קופת גמל (כל הדוחות השנתיים אם יש כמה)',
      matchesRequiredDocument: (doc) =>
        PHOENIX_NAME.test(doc.name) && /פנסיה|גמל/.test(doc.name) && !/השתלמות/.test(doc.name) && !namesManagersInsurance(doc.name),
      catalogTypeKey: 'pension_provident',
      // The runner gives this kind to every row of the sector "חיים/פנסיה",
      // which holds pension funds, managers insurance and risk policies under
      // one report name, so the product is read from the file (openspec
      // `phoenix-fetch`, "The product of a Phoenix file of the pension sector
      // is read from the file"). A file neither read decides stays a pension.
      productReadFromFile: true,
      productFromText: pensionSectorKindOfText,
      productReadForManagersInsurance: true,
      productReadKinds: ['pension_annual', MANAGERS_INSURANCE_KIND],
    },
    {
      key: 'study_fund_annual',
      documentDescriptionHe: 'דוח שנתי ואישורי מס — קרן השתלמות (כל הדוחות השנתיים אם יש כמה)',
      matchesRequiredDocument: (doc) => PHOENIX_NAME.test(doc.name) && /השתלמות/.test(doc.name),
      catalogTypeKey: 'study_fund',
      // The runner gives this kind to every row of the sector "גמל והשתלמות",
      // and a row names no product, so a file of this kind may be a provident
      // fund (production 2026-12-24, openspec `phoenix-provident-fund-kind`).
      productReadFromFile: true,
      productFromText: fundProductOfTitle,
    },
    managersInsuranceType(PHOENIX_NAME, 'הפניקס'),
    otherDocumentType(),
  ],

  async buildCredentials(client: ClientRow): Promise<PortalCredentials | null> {
    // National id from clientIdNumber's shared order (own credentials row →
    // tax-authority row → the id the kickoff stored from the CRM card) plus the
    // WhatsApp number the site sends the SMS code to.
    const idNumber = (await clientIdNumber(client, 'phoenix'))?.id;
    if (!idNumber || !client.wa_phone) return null;
    return { idNumber, phoneNumber: client.wa_phone };
  },

  messages: {
    otpSent: 'הקוד נשלח אליך הרגע מהפניקס ב-SMS 📱 הוא תקף לדקות ספורות — אנא שלח/י לי אותו כאן ברגע שהוא מגיע.',
    loginFailed: 'מצטער, לא הצלחתי להתחבר לאתר הפניקס כרגע. נוכל לנסות שוב מאוחר יותר.',
    busy: 'אני מטפל כרגע בכמה בקשות במקביל — ננסה שוב בעוד מספר דקות.',
    otpExpired: 'הקוד הגיע מאוחר מדי ופג תוקפו. נוכל להתחיל את התהליך מחדש מתי שנוח לך.',
    otpRejected: 'הקוד לא התקבל. אנא בדוק/י ושלח/י שוב את הקוד שקיבלת ב-SMS מהפניקס.',
    otpGaveUp: 'לא הצלחנו לאמת את הקוד. נוכל לנסות את התהליך שוב מאוחר יותר.',
    downloadFailed: 'הזדהיתי בהצלחה אך לא הצלחתי להוריד את הדוח כרגע. נוכל לנסות שוב מאוחר יותר.',
    noDocumentsOnSite:
      'הזדהיתי בהצלחה באתר הפניקס, אך לא נמצאו שם דוחות שנתיים לשנה המבוקשת. ייתכן שהדוח טרם פורסם או שהחשבון מתנהל בחברה אחרת — נבדוק את זה מול המשרד ונעדכן אותך.',
  },

  delivery: {
    waConfirmation(docs: FetchedDocument[], canEmail: boolean, createdKinds: string[] = []): string {
      const single = docs.length === 1;
      const fetchedWhat = single
        ? `את הדוח השנתי של ${phoenixProducts(docs)} שלך`
        : `${docs.length} דוחות שנתיים של ${phoenixProducts(docs)} שלך`;
      const tail = canEmail
        ? single
          ? 'שלחתי לך עותק למייל.'
          : 'שלחתי לך עותקים למייל.'
        : single
          ? 'המסמך נשמר והועבר לרואה החשבון.'
          : 'המסמכים נשמרו והועברו לרואה החשבון.';
      // A kind the list did not expect: told after the fact (openspec `phoenix-fetch`).
      const alsoFound = createdKinds.map((kind) => alsoFoundSentence(phoenixProductsOfKind(docs, kind)));
      return `הצלחתי למשוך ${fetchedWhat} מהפניקס 🎉 ${tail}${alsoFound.join('')}`;
    },

    emailSubject(docs: FetchedDocument[], taxYear: number): string {
      const products = joinHe([...new Set(docs.map((d) => phoenixSubjectProduct(d)))]);
      return docs.length > 1
        ? `דוחות שנתיים ואישורי מס (${products}) - הפניקס - ${taxYear}`
        : `דוח שנתי ואישורי מס (${products}) - הפניקס - ${taxYear}`;
    },

    emailBodyLines(docs: FetchedDocument[], taxYear: number): string[] {
      return [
        docs.length === 1
          ? `מצורף הדוח השנתי של ${phoenixProducts(docs)} שלך לשנת ${taxYear}, שנמשך עבורך מהפניקס.`
          : `מצורפים ${docs.length} הדוחות השנתיים של ${phoenixProducts(docs)} שלך לשנת ${taxYear}, שנמשכו עבורך מהפניקס:`,
        ...(docs.length > 1 ? ['', ...docs.map((d) => `• ${d.title ?? 'דוח שנתי'} — ${phoenixProductNoun(d)}`)] : []),
      ];
    },

    fileLabel(doc: FetchedDocument, taxYear: number): string | null {
      return `${doc.title ?? 'דוח שנתי'} — הפניקס ${taxYear}`;
    },
  },
};

// ── Migdal ──────────────────────────────────────────────────────────────────

/** A required-document name that mentions Migdal (the insurer, מקפת the pension/provident arm, or the Latin name). */
const MIGDAL_NAME = /מגדל|מקפת|migdal/i;
/** The name of the insurer alone: "מקפת" is its pension arm and names no managers insurance. */
const MIGDAL_INSURER_NAME = /מגדל|migdal/i;

/** Human product noun per Migdal document kind, for delivery wording. */
function migdalProductNoun(kind: string | null | undefined): string {
  if (kind === MANAGERS_INSURANCE_KIND) return MANAGERS_INSURANCE_NOUN_HE;
  return kind === 'study_fund_annual' ? 'קרן ההשתלמות' : 'הפנסיה';
}

/** The product nouns of a delivery, each once, in document order. */
function migdalProducts(docs: FetchedDocument[]): string {
  return joinHe([...new Set(docs.map((d) => migdalProductNoun(d.kind)))]);
}

/**
 * Migdal (מגדל). One SMS-OTP login with the client's national id only — the
 * site sends the code to the mobile number it holds for that id, so no phone
 * is sent. The runner searches "הדוחות והאישורים שלי" for ONE report type,
 * by its exact label — the short annual report ("דוח שנתי מקוצר"; the owner's
 * decision of 2026-12-26: "הצהרת הון" and "אישור מס" are not searched) — for
 * every product the list offers except health (openspec `migdal-fetch`). The
 * full annual report ("דוח שנתי") is never downloaded (openspec
 * `document-fetch`). A file gets its kind from its
 * product label: פנסיה, השתלמות, and `other` for any other product (ביטוח
 * חיים is where managers insurance is expected). Every file is titled by its
 * on-site row title.
 *
 * The download is wide (openspec `pension-all-year-files`), and the delivery
 * keeps only the files whose text holds "אישור מס להצהרת הון"
 * (`keepsOnlyCapitalDeclarationFiles`); every other file is dropped unread by
 * a model and is never stored.
 */
const migdalSpec: FetchProviderSpec = {
  id: 'migdal',
  siteNameHe: 'מגדל',
  otpChannel: 'sms',
  // Same consent rule as Harel/Phoenix: both products are always searched and
  // a kind the list lacks gets its row at delivery.
  takesAllDocuments: true,
  keepsOnlyCapitalDeclarationFiles: true,

  documents: [
    {
      key: 'pension_annual',
      documentDescriptionHe: 'דוח שנתי מקוצר — פנסיה / קופת גמל (מגדל מקפת)',
      matchesRequiredDocument: (doc) =>
        MIGDAL_NAME.test(doc.name) && /פנסיה|גמל|מקפת/.test(doc.name) && !/השתלמות/.test(doc.name) && !namesManagersInsurance(doc.name),
      catalogTypeKey: 'pension_provident',
    },
    {
      key: 'study_fund_annual',
      documentDescriptionHe: 'דוח שנתי מקוצר — קרן השתלמות (מגדל)',
      matchesRequiredDocument: (doc) => MIGDAL_NAME.test(doc.name) && /השתלמות/.test(doc.name),
      catalogTypeKey: 'study_fund',
    },
    managersInsuranceType(MIGDAL_INSURER_NAME, 'מגדל'),
    otherDocumentType(),
  ],

  async buildCredentials(client: ClientRow): Promise<PortalCredentials | null> {
    // National id from clientIdNumber's shared order (own credentials row →
    // tax-authority row → the id the kickoff stored from the CRM card). The
    // site asks for no phone, but the code is relayed over WhatsApp, so a
    // client without a WhatsApp number cannot be served.
    const idNumber = (await clientIdNumber(client, 'migdal'))?.id;
    if (!idNumber || !client.wa_phone) return null;
    return { idNumber };
  },

  messages: {
    otpSent:
      'הקוד נשלח אליך הרגע ממגדל ב-SMS 📱 למספר הנייד הרשום אצלם. הוא תקף לדקות ספורות — אנא שלח/י לי אותו כאן ברגע שהוא מגיע.',
    loginFailed: 'מצטער, לא הצלחתי להתחבר לאתר מגדל כרגע. נוכל לנסות שוב מאוחר יותר.',
    busy: 'אני מטפל כרגע בכמה בקשות במקביל — ננסה שוב בעוד מספר דקות.',
    otpExpired: 'הקוד הגיע מאוחר מדי ופג תוקפו. נוכל להתחיל את התהליך מחדש מתי שנוח לך.',
    otpRejected: 'הקוד לא התקבל. אנא בדוק/י ושלח/י שוב את הקוד שקיבלת ב-SMS ממגדל.',
    otpGaveUp: 'לא הצלחנו לאמת את הקוד. נוכל לנסות את התהליך שוב מאוחר יותר.',
    downloadFailed: 'הזדהיתי בהצלחה אך לא הצלחתי להוריד את הדוח כרגע. נוכל לנסות שוב מאוחר יותר.',
    noDocumentsOnSite:
      'הזדהיתי בהצלחה באתר מגדל, אך לא נמצאו שם דוחות שנתיים לשנה המבוקשת. ייתכן שהדוח טרם פורסם או שהחשבון מתנהל בחברה אחרת — נבדוק את זה מול המשרד ונעדכן אותך.',
  },

  delivery: {
    waConfirmation(docs: FetchedDocument[], canEmail: boolean, createdKinds: string[] = []): string {
      const single = docs.length === 1;
      const fetchedWhat = single
        ? `את הדוח השנתי של ${migdalProducts(docs)} שלך`
        : `${docs.length} דוחות שנתיים של ${migdalProducts(docs)} שלך`;
      const tail = canEmail
        ? single
          ? 'שלחתי לך עותק למייל.'
          : 'שלחתי לך עותקים למייל.'
        : single
          ? 'המסמך נשמר והועבר לרואה החשבון.'
          : 'המסמכים נשמרו והועברו לרואה החשבון.';
      // A kind the list did not expect: told after the fact (openspec `migdal-fetch`).
      const alsoFound = createdKinds.map((kind) => alsoFoundSentence(migdalProductNoun(kind)));
      return `הצלחתי למשוך ${fetchedWhat} ממגדל 🎉 ${tail}${alsoFound.join('')}`;
    },

    emailSubject(docs: FetchedDocument[], taxYear: number): string {
      const products = joinHe([...new Set(docs.map((d) => subjectProductOfKind(d.kind)))]);
      return docs.length > 1
        ? `דוחות שנתיים (${products}) - מגדל - ${taxYear}`
        : `דוח שנתי (${products}) - מגדל - ${taxYear}`;
    },

    emailBodyLines(docs: FetchedDocument[], taxYear: number): string[] {
      return [
        docs.length === 1
          ? `מצורף הדוח השנתי של ${migdalProducts(docs)} שלך לשנת ${taxYear}, שנמשך עבורך ממגדל.`
          : `מצורפים ${docs.length} הדוחות השנתיים של ${migdalProducts(docs)} שלך לשנת ${taxYear}, שנמשכו עבורך ממגדל:`,
        ...(docs.length > 1 ? ['', ...docs.map((d) => `• ${d.title ?? 'דוח שנתי'} — ${migdalProductNoun(d.kind)}`)] : []),
      ];
    },

    fileLabel(doc: FetchedDocument, taxYear: number): string | null {
      return `${doc.title ?? 'דוח שנתי'} — מגדל ${taxYear}`;
    },
  },
};

// ── Meitav ──────────────────────────────────────────────────────────────────

/** A required-document name that mentions Meitav (the gemel/pension company or the Latin name). */
const MEITAV_NAME = /מיטב|meitav/i;
/** Meitav Trade (securities) is a different area of the same portal and never this provider. */
const MEITAV_TRADE = /טרייד|trade|ניירות ערך/i;

/** Human product noun per Meitav document kind, for delivery wording. */
function meitavProductNoun(kind: string | null | undefined): string {
  return kind === 'study_fund_annual' ? 'קרן ההשתלמות' : 'הפנסיה';
}

/** The product nouns of a delivery, each once, in document order. */
function meitavProducts(docs: FetchedDocument[]): string {
  return joinHe([...new Set(docs.map((d) => meitavProductNoun(d.kind)))]);
}

/**
 * Meitav (מיטב). One SMS-OTP login with the client's national id and WhatsApp
 * number (the site takes the phone as a mobile prefix plus seven digits). The
 * runner opens the personal area's "דוחות תקופתיים" page, sets the tax year in
 * its year picker and takes, from every product card, every row of the year
 * that is not quarterly and not detailed (today: "דוח שנתי מקוצר דצמבר
 * <year>"; openspec `meitav-fetch`). The detailed report ("דוח שנתי מפורט …")
 * is never downloaded (openspec `document-fetch`). Each file carries its
 * card's kind — `other` for a card whose header names no known product — and
 * its on-site row title.
 *
 * The download is wide (openspec `pension-all-year-files`), and the delivery
 * keeps only the files whose text holds "אישור מס להצהרת הון"
 * (`keepsOnlyCapitalDeclarationFiles`); every other file is dropped unread by
 * a model and is never stored.
 */
const meitavSpec: FetchProviderSpec = {
  id: 'meitav',
  siteNameHe: 'מיטב',
  otpChannel: 'sms',
  // Same consent rule as Harel/Phoenix/Migdal: every product card is read and
  // a kind the list lacks gets its row at delivery.
  takesAllDocuments: true,
  keepsOnlyCapitalDeclarationFiles: true,

  documents: [
    {
      key: 'pension_annual',
      documentDescriptionHe: 'דוח שנתי מקוצר — פנסיה / קופת גמל (מיטב)',
      matchesRequiredDocument: (doc) =>
        MEITAV_NAME.test(doc.name) && !MEITAV_TRADE.test(doc.name) && /פנסיה|גמל/.test(doc.name) && !/השתלמות/.test(doc.name),
      catalogTypeKey: 'pension_provident',
    },
    {
      key: 'study_fund_annual',
      documentDescriptionHe: 'דוח שנתי מקוצר — קרן השתלמות (מיטב)',
      matchesRequiredDocument: (doc) => MEITAV_NAME.test(doc.name) && !MEITAV_TRADE.test(doc.name) && /השתלמות/.test(doc.name),
      catalogTypeKey: 'study_fund',
    },
    // A card whose header the runner has no word for: read from the file.
    // Meitav is no insurance company, so it has no managers insurance type.
    otherDocumentType(),
  ],

  async buildCredentials(client: ClientRow): Promise<PortalCredentials | null> {
    // National id from clientIdNumber's shared order (own credentials row →
    // tax-authority row → the id the kickoff stored from the CRM card) plus the
    // WhatsApp number the site sends the SMS code to.
    const idNumber = (await clientIdNumber(client, 'meitav'))?.id;
    if (!idNumber || !client.wa_phone) return null;
    return { idNumber, phoneNumber: client.wa_phone };
  },

  messages: {
    otpSent: 'הקוד נשלח אליך הרגע ממיטב ב-SMS 📱 הוא תקף לדקות ספורות — אנא שלח/י לי אותו כאן ברגע שהוא מגיע.',
    loginFailed: 'מצטער, לא הצלחתי להתחבר לאתר מיטב כרגע. נוכל לנסות שוב מאוחר יותר.',
    busy: 'אני מטפל כרגע בכמה בקשות במקביל — ננסה שוב בעוד מספר דקות.',
    otpExpired: 'הקוד הגיע מאוחר מדי ופג תוקפו. נוכל להתחיל את התהליך מחדש מתי שנוח לך.',
    otpRejected: 'הקוד לא התקבל. אנא בדוק/י ושלח/י שוב את הקוד שקיבלת ב-SMS ממיטב.',
    otpGaveUp: 'לא הצלחנו לאמת את הקוד. נוכל לנסות את התהליך שוב מאוחר יותר.',
    downloadFailed: 'הזדהיתי בהצלחה אך לא הצלחתי להוריד את הדוח כרגע. נוכל לנסות שוב מאוחר יותר.',
    noDocumentsOnSite:
      'הזדהיתי בהצלחה באתר מיטב, אך לא נמצאו שם דוחות שנתיים לשנה המבוקשת. ייתכן שהדוח טרם פורסם או שהחשבון מתנהל בחברה אחרת — נבדוק את זה מול המשרד ונעדכן אותך.',
  },

  delivery: {
    waConfirmation(docs: FetchedDocument[], canEmail: boolean, createdKinds: string[] = []): string {
      const single = docs.length === 1;
      const fetchedWhat = single
        ? `את הדוח השנתי של ${meitavProducts(docs)} שלך`
        : `${docs.length} דוחות שנתיים של ${meitavProducts(docs)} שלך`;
      const tail = canEmail
        ? single
          ? 'שלחתי לך עותק למייל.'
          : 'שלחתי לך עותקים למייל.'
        : single
          ? 'המסמך נשמר והועבר לרואה החשבון.'
          : 'המסמכים נשמרו והועברו לרואה החשבון.';
      // A kind the list did not expect: told after the fact (openspec `meitav-fetch`).
      const alsoFound = createdKinds.map((kind) => alsoFoundSentence(meitavProductNoun(kind)));
      return `הצלחתי למשוך ${fetchedWhat} ממיטב 🎉 ${tail}${alsoFound.join('')}`;
    },

    emailSubject(docs: FetchedDocument[], taxYear: number): string {
      const products = joinHe([...new Set(docs.map((d) => subjectProductOfKind(d.kind)))]);
      return docs.length > 1
        ? `דוחות שנתיים (${products}) - מיטב - ${taxYear}`
        : `דוח שנתי (${products}) - מיטב - ${taxYear}`;
    },

    emailBodyLines(docs: FetchedDocument[], taxYear: number): string[] {
      return [
        docs.length === 1
          ? `מצורף הדוח השנתי של ${meitavProducts(docs)} שלך לשנת ${taxYear}, שנמשך עבורך ממיטב.`
          : `מצורפים ${docs.length} הדוחות השנתיים של ${meitavProducts(docs)} שלך לשנת ${taxYear}, שנמשכו עבורך ממיטב:`,
        ...(docs.length > 1 ? ['', ...docs.map((d) => `• ${d.title ?? 'דוח שנתי'} — ${meitavProductNoun(d.kind)}`)] : []),
      ];
    },

    fileLabel(doc: FetchedDocument, taxYear: number): string | null {
      return `${doc.title ?? 'דוח שנתי'} — מיטב ${taxYear}`;
    },
  },
};

// ── Menora Mivtachim ────────────────────────────────────────────────────────

/** A required-document name that mentions Menora (Hebrew or Latin). */
const MENORA_NAME = /מנורה|menora/i;

/** Human product noun per Menora document kind, for delivery wording. */
function menoraProductNoun(kind: string | null | undefined): string {
  if (kind === MANAGERS_INSURANCE_KIND) return MANAGERS_INSURANCE_NOUN_HE;
  return kind === 'study_fund_annual' ? 'קרן ההשתלמות' : 'הפנסיה';
}

/** The product nouns of a delivery, each once, in document order. */
function menoraProducts(docs: FetchedDocument[]): string {
  return joinHe([...new Set(docs.map((d) => menoraProductNoun(d.kind)))]);
}

/**
 * Menora Mivtachim (מנורה מבטחים). One SMS-OTP login with the client's national
 * id and WhatsApp number (one phone field, the full number). The runner runs
 * one filter on the personal area's "הדוחות שלי" page — the short annual
 * report ("שנתי מקוצר / אישור מס והצהרת הון") for the sectors פנסיה, גמל
 * והשתלמות and, when the list offers it, ביטוח חיים (where managers insurance
 * is expected; its files come with the kind `other`), and the tax year — and
 * downloads every row it lists (openspec `menora-fetch`); each file is titled
 * by its row ("<type> <year> — <product>").
 *
 * The download is wide (openspec `pension-all-year-files`), and the delivery
 * keeps only the files whose text holds "אישור מס להצהרת הון"
 * (`keepsOnlyCapitalDeclarationFiles`); every other file is dropped unread by
 * a model and is never stored.
 */
const menoraSpec: FetchProviderSpec = {
  id: 'menora_mivtachim',
  siteNameHe: 'מנורה מבטחים',
  otpChannel: 'sms',
  // Same consent rule as Harel/Phoenix/Migdal/Meitav: both sectors are always
  // searched and a kind the list lacks gets its row at delivery.
  takesAllDocuments: true,
  keepsOnlyCapitalDeclarationFiles: true,

  documents: [
    {
      key: 'pension_annual',
      documentDescriptionHe: 'דוח שנתי מקוצר ואישור מס — פנסיה / קופת גמל (מנורה מבטחים)',
      matchesRequiredDocument: (doc) =>
        MENORA_NAME.test(doc.name) && /פנסיה|גמל/.test(doc.name) && !/השתלמות/.test(doc.name) && !namesManagersInsurance(doc.name),
      catalogTypeKey: 'pension_provident',
    },
    {
      key: 'study_fund_annual',
      documentDescriptionHe: 'דוח שנתי מקוצר ואישור מס — קרן השתלמות (מנורה מבטחים)',
      matchesRequiredDocument: (doc) => MENORA_NAME.test(doc.name) && /השתלמות/.test(doc.name),
      catalogTypeKey: 'study_fund',
    },
    // Managers insurance is expected in the sector "ביטוח חיים", whose files
    // come with the kind `other` and are read from their content.
    managersInsuranceType(MENORA_NAME, 'מנורה מבטחים'),
    otherDocumentType(),
  ],

  async buildCredentials(client: ClientRow): Promise<PortalCredentials | null> {
    // National id from clientIdNumber's shared order (own credentials row →
    // tax-authority row → the id the kickoff stored from the CRM card) plus the
    // WhatsApp number the site sends the SMS code to.
    const idNumber = (await clientIdNumber(client, 'menora_mivtachim'))?.id;
    if (!idNumber || !client.wa_phone) return null;
    return { idNumber, phoneNumber: client.wa_phone };
  },

  messages: {
    otpSent: 'הקוד נשלח אליך הרגע ממנורה מבטחים ב-SMS 📱 הוא תקף לדקות ספורות — אנא שלח/י לי אותו כאן ברגע שהוא מגיע.',
    loginFailed: 'מצטער, לא הצלחתי להתחבר לאתר מנורה מבטחים כרגע. נוכל לנסות שוב מאוחר יותר.',
    busy: 'אני מטפל כרגע בכמה בקשות במקביל — ננסה שוב בעוד מספר דקות.',
    otpExpired: 'הקוד הגיע מאוחר מדי ופג תוקפו. נוכל להתחיל את התהליך מחדש מתי שנוח לך.',
    otpRejected: 'הקוד לא התקבל. אנא בדוק/י ושלח/י שוב את הקוד שקיבלת ב-SMS ממנורה מבטחים.',
    otpGaveUp: 'לא הצלחנו לאמת את הקוד. נוכל לנסות את התהליך שוב מאוחר יותר.',
    downloadFailed: 'הזדהיתי בהצלחה אך לא הצלחתי להוריד את הדוח כרגע. נוכל לנסות שוב מאוחר יותר.',
    noDocumentsOnSite:
      'הזדהיתי בהצלחה באתר מנורה מבטחים, אך לא נמצאו שם דוחות שנתיים לשנה המבוקשת. ייתכן שהדוח טרם פורסם או שהחשבון מתנהל בחברה אחרת — נבדוק את זה מול המשרד ונעדכן אותך.',
  },

  delivery: {
    waConfirmation(docs: FetchedDocument[], canEmail: boolean, createdKinds: string[] = []): string {
      const single = docs.length === 1;
      const fetchedWhat = single
        ? `את הדוח השנתי של ${menoraProducts(docs)} שלך`
        : `${docs.length} דוחות שנתיים של ${menoraProducts(docs)} שלך`;
      const tail = canEmail
        ? single
          ? 'שלחתי לך עותק למייל.'
          : 'שלחתי לך עותקים למייל.'
        : single
          ? 'המסמך נשמר והועבר לרואה החשבון.'
          : 'המסמכים נשמרו והועברו לרואה החשבון.';
      // A kind the list did not expect: told after the fact (openspec `menora-fetch`).
      const alsoFound = createdKinds.map((kind) => alsoFoundSentence(menoraProductNoun(kind)));
      return `הצלחתי למשוך ${fetchedWhat} ממנורה מבטחים 🎉 ${tail}${alsoFound.join('')}`;
    },

    emailSubject(docs: FetchedDocument[], taxYear: number): string {
      const products = joinHe([...new Set(docs.map((d) => subjectProductOfKind(d.kind)))]);
      return docs.length > 1
        ? `דוחות שנתיים ואישורי מס (${products}) - מנורה מבטחים - ${taxYear}`
        : `דוח שנתי ואישור מס (${products}) - מנורה מבטחים - ${taxYear}`;
    },

    emailBodyLines(docs: FetchedDocument[], taxYear: number): string[] {
      return [
        docs.length === 1
          ? `מצורף הדוח השנתי של ${menoraProducts(docs)} שלך לשנת ${taxYear}, שנמשך עבורך ממנורה מבטחים.`
          : `מצורפים ${docs.length} הדוחות השנתיים של ${menoraProducts(docs)} שלך לשנת ${taxYear}, שנמשכו עבורך ממנורה מבטחים:`,
        ...(docs.length > 1 ? ['', ...docs.map((d) => `• ${d.title ?? 'דוח שנתי'} — ${menoraProductNoun(d.kind)}`)] : []),
      ];
    },

    fileLabel(doc: FetchedDocument, taxYear: number): string | null {
      return `${doc.title ?? 'דוח שנתי'} — מנורה מבטחים ${taxYear}`;
    },
  },
};

const SPECS: Record<string, FetchProviderSpec> = {
  [israelTaxAuthoritySpec.id]: israelTaxAuthoritySpec,
  [altshulerShahamSpec.id]: altshulerShahamSpec,
  [harelSpec.id]: harelSpec,
  [phoenixSpec.id]: phoenixSpec,
  [migdalSpec.id]: migdalSpec,
  [meitavSpec.id]: meitavSpec,
  [menoraSpec.id]: menoraSpec,
};

/** Looks up a provider spec; throws on an id the worker doesn't know (bad row / version skew). */
export function getProviderSpec(providerId: string): FetchProviderSpec {
  const spec = SPECS[providerId];
  if (!spec) throw new Error(`unknown document-fetch provider: ${providerId}`);
  return spec;
}

/** Every registered provider, in a stable order — the offer/prompt layer iterates these. */
export function listProviderSpecs(): FetchProviderSpec[] {
  return Object.values(SPECS);
}

/**
 * The canned line for a login the site refused because the details do not
 * match its records (LoginDetailsMismatchError, openspec
 * `fetch-login-details-mismatch`). One text for every site — only the site
 * name differs — so it is not one more literal per provider.
 */
export function detailsMismatchMessage(spec: Pick<FetchProviderSpec, 'siteNameHe'>): string {
  return `האתר של ${spec.siteNameHe} לא זיהה את מספר תעודת הזהות יחד עם מספר הטלפון הזה, ולכן לא נשלח קוד.`;
}
