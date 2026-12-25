/**
 * Pure rules for the display name of a child file cut out of a multi-document
 * PDF (openspec `file-splitting`): a child that matches a document on the
 * client's list is shown under that document's name; a child that matches
 * nothing is shown under its document type and the company on it. The words
 * come from our own lists only (the client's documents, the catalog, the
 * institutions table) — never from the model's free text or from the file.
 * No imports of llm/db/audit, so the tests run without a database.
 */

import { getCatalogPaper, getCatalogType, isEmployerBound, isInstitutionBound, paperBelongsToType } from './catalog.js';
import { identifyInstitution, institutionLabelHe, institutionsNamedIn } from './institutions.js';
import type { Institution } from './institutionsTable.js';
import { pageRunsText } from './pageRuns.js';

/** Longest display name stored on a file row. */
export const MAX_CHILD_DISPLAY_NAME = 150;

/** Longest employer text a name may carry; a longer one is dropped, never cut. */
export const MAX_EMPLOYER = 60;

/** The separator between the parts of a name ("<item> — <company> — <employer>"). */
const NAME_SEPARATOR = ' — ';

/** Bidi overrides, zero-width chars, BOM and control chars: never part of a name. */
const UNPRINTABLE = new RegExp('[\\u0000-\\u001F\\u007F\\u200B-\\u200F\\u202A-\\u202E\\u2066-\\u2069\\uFEFF]', 'g');

/** Characters no file system accepts in a file name. */
const ILLEGAL_IN_FILENAME = /[\\/:*?"<>|]/g;

function clean(text: string): string {
  return text.replace(UNPRINTABLE, ' ').replace(/\s+/g, ' ').trim();
}

/** The label of a child matched to the list document `documentName`; null when nothing usable is left. */
export function childDisplayName(documentName: string | null | undefined): string | null {
  const name = clean(documentName ?? '');
  if (name === '') return null;
  return name.length > MAX_CHILD_DISPLAY_NAME ? `${name.slice(0, MAX_CHILD_DISPLAY_NAME - 1).trimEnd()}…` : name;
}

/**
 * The name an item of an institution-bound type gets once a file of a known
 * company is tied to it while the item itself names no company the table
 * knows ("ביטוח מנהלים ניב" + a Harel file → "ביטוח מנהלים ניב — הראל"). The
 * same string names the tied child and the item it ends under (openspec
 * `unlisted-files`, per-company split). Any other case returns the item's
 * name unchanged: an item that already names a company, an item of another
 * type, a file whose company is not recognised. An item whose name names
 * several companies (its employer is a bank or an insurer: "קופת גמל הראל —
 * בנק לאומי בע"מ") already names the file's company when it is one of them,
 * so nothing is appended. The company word is the table's Hebrew name — never
 * the issuer as the model wrote it.
 */
export function companySuffixedName(
  itemName: string,
  issuerName: string | null | undefined,
  typeKey: string | null | undefined,
  institutions?: readonly Institution[],
): string {
  if (!isInstitutionBound(typeKey)) return itemName;
  const named = institutionsNamedIn(itemName, institutions);
  if (named.length === 1) return itemName;
  const companyKey = identifyInstitution(issuerName, institutions);
  if (companyKey === null || named.includes(companyKey)) return itemName;
  return `${itemName} — ${institutionLabelHe(companyKey, institutions)}`;
}

/**
 * The one word a name may carry from the file (openspec `unlisted-files`):
 * the employer printed on a fund report, as the classifier copied it, made
 * safe for a name — unprintables out, spaces collapsed, our own separator
 * replaced so it cannot forge a name part, at most MAX_EMPLOYER characters
 * (a cut employer name is worse than none) and at least one letter. Null when
 * nothing usable is left. Every use of the employer (labels, item names, the
 * split, the planner's file line, the evidence) goes through here.
 */
export function cleanEmployer(text: string | null | undefined): string | null {
  const cleaned = clean((text ?? '').replace(/—/g, '-'));
  if (cleaned === '' || cleaned.length > MAX_EMPLOYER) return null;
  if (!/[א-תa-zA-Z]/.test(cleaned)) return null;
  return cleaned;
}

/** Case- and whitespace-insensitive form for comparing two employer texts. */
export function employerKey(employer: string): string {
  return employer.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Whether `name` already carries the employer (the same normalised text somewhere in it). */
export function nameContainsEmployer(name: string, employer: string): boolean {
  return employerKey(name).includes(employerKey(employer));
}

/**
 * The name of an item (or the label of a child) once the employer printed on
 * its file is known: "<name> — <employer>" when the type is employer-bound,
 * the employer survives cleaning and the name does not already carry it;
 * otherwise the name unchanged. Applied after `companySuffixedName`, so the
 * company comes first ("קרן השתלמות ניב — מיטב — פרייסמנס בע"מ").
 */
export function employerSuffixedName(name: string, employerName: string | null | undefined, typeKey: string | null | undefined): string {
  if (!isEmployerBound(typeKey)) return name;
  const employer = cleanEmployer(employerName);
  if (employer === null || nameContainsEmployer(name, employer)) return name;
  return `${name}${NAME_SEPARATOR}${employer}`;
}

/** What the classifier gate left of a child's verdict; all a name may be built from. */
export interface ChildLabelInput {
  /** Name of the list document the child matched; null/undefined when no match survived the gate. */
  matchedDocumentName?: string | null;
  /** The matched list document's catalog type; the company suffix applies to institution-bound types only. */
  matchedDocumentTypeKey?: string | null;
  /** The closed type value of the analysis: a catalog key or 'other'. */
  documentType?: string | null;
  /** The closed paper value of the analysis (openspec `document-papers`); names an unmatched child of a type with papers. */
  documentPaper?: string | null;
  /** The company as the model wrote it. Only looked up in the institutions table, never shown. */
  issuerName?: string | null;
  /** The employer as the model copied it from a fund report; shown only after `cleanEmployer`, for employer-bound types. */
  employerName?: string | null;
  quarantined: boolean;
}

/**
 * The label of a child file: the matched list document's name (plus the
 * file's company when that document names none — `companySuffixedName` —
 * and the employer printed on it — `employerSuffixedName`); with no match,
 * the catalog's short type name plus the table's name of the company on the
 * file when it names exactly one known company, plus the cleaned employer
 * for an employer-bound type. Null for a quarantined child and for the
 * catch-all 'other' type — those keep the page-range file name.
 */
export function childLabel(input: ChildLabelInput, institutions?: readonly Institution[]): string | null {
  if (input.quarantined) return null;
  const matchedName = clean(input.matchedDocumentName ?? '');
  if (matchedName !== '') {
    const withCompany = companySuffixedName(matchedName, input.issuerName, input.matchedDocumentTypeKey, institutions);
    return childDisplayName(employerSuffixedName(withCompany, input.employerName, input.matchedDocumentTypeKey));
  }
  const type = input.documentType ? getCatalogType(input.documentType) : undefined;
  if (!type) return null;
  // A type with papers names the child after its paper when the analysis
  // names one of that type's papers (openspec `document-papers`).
  const paper = paperBelongsToType(input.documentPaper, type.key) ? getCatalogPaper(input.documentPaper) : undefined;
  const shortName = paper?.shortNameHe ?? type.shortNameHe;
  const companyKey = identifyInstitution(input.issuerName, institutions);
  const company = companyKey === null ? null : institutionLabelHe(companyKey, institutions);
  const withCompany = company === null ? shortName : `${shortName}${NAME_SEPARATOR}${company}`;
  return childDisplayName(employerSuffixedName(withCompany, input.employerName, type.key));
}

/** The pages a child row holds, as a child of one run or of a page list (115). */
export interface ChildPages {
  page_from: number | null;
  page_to: number | null;
  page_list?: number[] | null;
}

/**
 * The pages of a child as text: "3-4" for a run, "1-2, 5" for a page list
 * (openspec `altshuler-file-split-by-fund`); null for a file that is no child.
 * `joiner` separates the runs of a list.
 */
export function childPagesText(file: ChildPages, joiner = ', '): string | null {
  if (file.page_list && file.page_list.length > 0) return pageRunsText(file.page_list, joiner);
  if (file.page_from === null || file.page_to === null) return null;
  return `${file.page_from}-${file.page_to}`;
}

/**
 * The file name a named child downloads under: `<label> (<original base> p<from>-<to>).pdf`;
 * a child with a page list names its runs, `p1-2_5`.
 */
export function childDownloadName(label: string, parentFilename: string, pageFrom: number, pageTo: number, pageList: number[] | null = null): string {
  const base = clean(parentFilename).replace(/\.pdf$/i, '');
  const pages = `p${childPagesText({ page_from: pageFrom, page_to: pageTo, page_list: pageList }, '_')}`;
  const source = base === '' ? pages : `${base} ${pages}`;
  return `${clean(label)} (${source}).pdf`.replace(ILLEGAL_IN_FILENAME, '-');
}
