/**
 * Worker-side document-fetch types. Deliberately free of Playwright: the worker
 * never touches a browser — real fetches run in the secret-free browser-runner
 * sidecar (src/browserRunner.ts) and cross an HTTP trust boundary, so what
 * comes back is data to validate, not objects to trust.
 */

import { siteListLine, type SiteList } from '../../../browserRunner/protocol.js';
import type { FundProduct } from './fundProduct.js';

/**
 * The kind of a downloaded file whose place on the site says nothing about
 * what it is (browserRunner/protocol.ts · OTHER_KIND). What such a file is, is
 * read from the file.
 */
export const OTHER_KIND = 'other';
/** The key of the managers insurance document type of the four insurance companies. */
export const MANAGERS_INSURANCE_KIND = 'life_insurance_annual';

/** Why the product read left a downloaded file out of the delivery (openspec `document-fetch`). */
export type LeftOutReason =
  /** The file is life insurance with no savings. */
  | 'no_savings'
  /** The content of the file was read, and it is no document type the site's provider offers. */
  | 'not_a_list_document'
  /** Neither code nor the model call could read the file. */
  | 'could_not_be_read';

/**
 * What the product read of a download found for a file (openspec
 * `phoenix-provident-fund-kind`, `pension-all-year-files`). Worker-side only:
 * the runner never sends it and the response schema of fetchClient.ts does not
 * carry it.
 */
export interface FetchedProductRead {
  /** How the product was decided: by code from the text of the file, or by a `file_classification` call. */
  source: 'file_text' | 'model';
  /** The words of the file the code decided by (for example "קופת גמל להשקעה", "שם קרן הפנסיה"); null for a model read. */
  title: string | null;
  /** The list item the model call matched the file to; null for a read from the text, or when the call matched none. */
  matchedDocumentId: string | null;
  /**
   * The product the text rule named (productOfText.ts · TextProduct), when the
   * rule names one; unset for the title rule of the shared fund group and for
   * a model read.
   */
  product?: string | null;
  /** The kind the runner gave the file, before the read corrected it. */
  fromKind?: string | null;
  /**
   * Set when the read decided that the file is no document of the list: the
   * delivery then leaves the file out (not stored, not attached, not counted).
   */
  leftOut?: LeftOutReason | null;
}

export interface FetchedDocument {
  buffer: Buffer;
  filename: string;
  contentType: string;
  /** Employer name exactly as the source site spells it (multi-employer Form 106), when the site provides one. */
  employerName?: string | null;
  /**
   * The document's on-site row title, exactly as the site shows it (e.g. a
   * Harel study-fund report's name). Distinguishes several documents of the
   * same kind when the site names them freely.
   */
  title?: string | null;
  /**
   * Provider-defined document kind (e.g. the tax authority's 'form106' /
   * 'salary_summary'). Only that provider's delivery spec interprets it.
   */
  kind?: string | null;
  /**
   * The account / policy number the site shows for the document's row, when it
   * shows one. Files of one account are one product, so the delivery decides
   * the product once per account (openspec `harel-provident-fund-kind`).
   */
  accountNumber?: string | null;
  /**
   * The place on the site the document came from, as the site prints it (a
   * section, a sector, a product, a card header, a tab). Shown in the trace
   * only; it decides nothing (openspec `document-fetch`).
   */
  siteGroup?: string | null;
  /**
   * Set by the delivery on a pension fund file whose text names its fund
   * (pensionFundOfText.ts): the comprehensive or the supplementary fund. The
   * item choice reads it when the list holds two pension fund items of the
   * site (fetchedRows.ts · pensionFundTargetRow). Worker-side only.
   */
  pensionFund?: 'comprehensive' | 'supplementary' | null;
  /**
   * Set by the delivery (fetchedKinds.ts · resolveFetchedKinds) on a file whose
   * product was read from its content; unset on every other file. The item
   * choice (fetchedRows.ts · readNamedRow) and the client wording read it.
   */
  productRead?: FetchedProductRead | null;
  /**
   * The fund product code read from the page titles of the file (openspec
   * `altshuler-file-split-by-fund`). Set by the delivery on every part of a
   * provider that cuts its files by fund (`fundPartsFromFile`); unset on a file
   * in which code found no title, and on every file of the other providers.
   */
  fundProduct?: FundProduct | null;
  /**
   * Set on a part that code cut out of a downloaded file: the place of that
   * file in the download and the pages of the part, 1-based, in the order of
   * the file. Unset on a file that was not cut.
   */
  cutFrom?: { fileIndex: number; pages: number[] } | null;
  /**
   * Set on the original of a file that code cut by fund: every fund product
   * the file holds, in part order. Read only for the label of that original.
   */
  fundProducts?: FundProduct[];
}

/** One search of a download that failed after earlier searches delivered files (runner protocol 8). */
export interface FailedSearch {
  search: string;
  error: string;
}

/**
 * The failed searches the runner reported with a download, kept per list of
 * documents so `downloadDocuments` still answers a plain list (openspec
 * `migdal-fetch`, "a later search that fails does not lose the files").
 */
const FAILED_SEARCHES = new WeakMap<readonly FetchedDocument[], FailedSearch[]>();

/** Notes the failed searches of a download on its list of documents. */
export function noteFailedSearches(docs: readonly FetchedDocument[], failed: readonly FailedSearch[]): void {
  if (failed.length > 0) FAILED_SEARCHES.set(docs, [...failed]);
}

/** The failed searches of a download; empty when every search answered. */
export function failedSearchesOf(docs: readonly FetchedDocument[]): FailedSearch[] {
  return FAILED_SEARCHES.get(docs) ?? [];
}

/**
 * The lists of choices the runner read on the reports page during a download
 * (browserRunner/protocol.ts · SiteList), kept per list of documents like the
 * failed searches (openspec `document-fetch`, "the lists a site showed stay in
 * the trace").
 */
const SITE_LISTS = new WeakMap<readonly FetchedDocument[], SiteList[]>();

/** Notes the lists of a download on its list of documents. */
export function noteSiteLists(docs: readonly FetchedDocument[], lists: readonly SiteList[]): void {
  if (lists.length > 0) SITE_LISTS.set(docs, [...lists]);
}

/** The lists of a download; empty when the runner sent none. */
export function siteListsOf(docs: readonly FetchedDocument[]): SiteList[] {
  return SITE_LISTS.get(docs) ?? [];
}

/**
 * The lists as a step of the conversation holds them: one line of text per
 * list, under the key `siteLists`, and no key at all when there is no list.
 * Pure.
 */
export function siteListsDetail(lists: readonly SiteList[]): { siteLists?: string[] } {
  return lists.length > 0 ? { siteLists: lists.map(siteListLine) } : {};
}

/**
 * Login values the runner types into the site, keyed per provider — the tax
 * authority needs idNumber+userCode, Meitav idNumber+phoneNumber. The provider
 * spec (providers.ts) builds the map; the runner-side provider validates it.
 */
export type PortalCredentials = Record<string, string>;

/** The site said the OTP was wrong; the login can be retried with a new code. */
export class OtpRejectedError extends Error {
  constructor(message = 'the tax authority rejected the one-time code') {
    super(message);
    this.name = 'OtpRejectedError';
  }
}

/** The runner no longer holds this session (TTL, restart) — treat as expired. */
export class SessionGoneError extends Error {
  constructor(message = 'the browser session is gone') {
    super(message);
    this.name = 'SessionGoneError';
  }
}

/**
 * A runner step failed (login/OTP/download). Carries the runner's failure
 * evidence when it sent any — a screenshot of the page at the moment of
 * failure, the only post-mortem that survives an ACI container teardown.
 */
export class RunnerStepError extends Error {
  constructor(
    message: string,
    /** PNG of the page when the step failed, already size-capped by fetchClient. */
    readonly screenshotPng: Buffer | null = null,
  ) {
    super(message);
    this.name = 'RunnerStepError';
  }
}

/**
 * Session-error marker for the no-documents outcome. flow.ts derives the
 * `failed_no_documents` prompt state from it, so it must prefix the stored
 * error text (NoDocumentsOnSiteError's message is built with it).
 */
export const NO_DOCUMENTS_ERROR_PREFIX = 'no documents found on the site';

/**
 * Login succeeded and the site answered the document query, but its filtered
 * list was empty — the client has no matching documents there. Terminal in a
 * way a transient failure isn't: a blind retry fails identically, so the agent
 * is told to check with the client instead.
 */
export class NoDocumentsOnSiteError extends RunnerStepError {
  constructor(message: string, screenshotPng: Buffer | null = null) {
    super(message, screenshotPng);
    this.name = 'NoDocumentsOnSiteError';
  }
}

/**
 * Session-error marker for a login the site refused because the details do
 * not match its records. flow.ts derives the `failed_details_mismatch` prompt
 * state from it and siteAccessReport.ts the site's health, so it must prefix
 * the stored error text (LoginDetailsMismatchError's message is built with it).
 */
export const DETAILS_MISMATCH_ERROR_PREFIX = 'the site refused the login details';

/**
 * The site answered the login with its message that the ID number and the
 * phone number do not match its records; no one-time code was sent. A new
 * attempt with the same details ends the same way, so the agent is told to
 * ask the client instead (openspec `fetch-login-details-mismatch`).
 */
export class LoginDetailsMismatchError extends RunnerStepError {
  constructor(message: string, screenshotPng: Buffer | null = null) {
    super(message, screenshotPng);
    this.name = 'LoginDetailsMismatchError';
  }
}

/**
 * The prompt state of a failed session, read from its stored error text: the
 * two known outcomes carry their marker prefix, anything else is a plain
 * failure (flow.ts · promptStateFor).
 */
export function failedPromptState(error: string | null): 'failed' | 'failed_no_documents' | 'failed_details_mismatch' {
  // The no-documents outcome: the guidance is "check with the client", not "retry later".
  if (error?.startsWith(NO_DOCUMENTS_ERROR_PREFIX)) return 'failed_no_documents';
  // The site refused the login details (openspec `fetch-login-details-mismatch`):
  // the guidance is "ask the client", and a direct new login is not allowed.
  if (error?.startsWith(DETAILS_MISMATCH_ERROR_PREFIX)) return 'failed_details_mismatch';
  return 'failed';
}

/**
 * The worker-side error of a failed runner step, from the 502 body's code:
 * the two known outcomes get their own class and marker prefix, anything else
 * is a plain step failure.
 */
export function runnerStepErrorFor(code: string | undefined, message: string, screenshotPng: Buffer | null = null): RunnerStepError {
  if (code === 'no_documents') return new NoDocumentsOnSiteError(`${NO_DOCUMENTS_ERROR_PREFIX}: ${message}`, screenshotPng);
  if (code === 'details_mismatch') return new LoginDetailsMismatchError(`${DETAILS_MISMATCH_ERROR_PREFIX}: ${message}`, screenshotPng);
  return new RunnerStepError(message, screenshotPng);
}

/** The runner is already driving its maximum number of browsers. */
export class FetchAtCapacityError extends Error {
  constructor(message = 'the browser runner is at capacity') {
    super(message);
    this.name = 'FetchAtCapacityError';
  }
}

/**
 * Reduces a runner-supplied filename to a safe basename before it is embedded
 * in a blob key: the name ultimately comes from the external site (download
 * headers/URL), so path separators and traversal must not survive.
 */
export function sanitizeFilename(name: string, fallback = 'document.pdf'): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  // Keep word chars, dot, dash, space and the Hebrew block (U+0590–U+05FF).
  const cleaned = base
    .replace(/[^\w.\- ֐-׿]+/g, '_')
    .replace(/^\.+/, '')
    .trim();
  return cleaned || fallback;
}
