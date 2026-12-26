import type { Page } from 'playwright';
import type { FailedSearch, SiteList } from './protocol.js';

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
   * 'salary_summary'). The worker's delivery spec for the same provider
   * interprets it; the runner treats it as opaque.
   */
  kind?: string | null;
  /**
   * The account / policy number the site shows for the document's row, when it
   * shows one. Files of one account are one product, so the delivery decides
   * the product once per account (openspec `harel-provident-fund-kind`).
   */
  accountNumber?: string | null;
  /**
   * The place on the site the document came from, as the site prints it: the
   * section, the sector, the product, the card header or the tab (on Migdal
   * the report type and the product). The worker shows it in the trace
   * (openspec `document-fetch`); it decides nothing.
   */
  siteGroup?: string | null;
}

/**
 * The searches of a download that failed after an earlier search delivered
 * files (openspec `migdal-fetch`): the provider returns the files it has and
 * leaves the failed searches here, for the server to send with the answer.
 * Kept per array, so the return type of `downloadDocuments` stays a plain list.
 */
const FAILED_SEARCHES = new WeakMap<FetchedDocument[], FailedSearch[]>();

/** Notes the failed searches of a download on its list of documents. */
export function noteFailedSearches(docs: FetchedDocument[], failed: FailedSearch[]): void {
  if (failed.length > 0) FAILED_SEARCHES.set(docs, failed);
}

/** The failed searches a provider noted on its list of documents; empty when none. */
export function failedSearchesOf(docs: FetchedDocument[]): FailedSearch[] {
  return FAILED_SEARCHES.get(docs) ?? [];
}

/**
 * The lists of choices a provider read on the reports page during a download
 * (openspec `document-fetch`), kept per array like the failed searches: the
 * server sends them with the answer, and the worker writes them on a step of
 * the conversation, where they stay after the step pictures are deleted.
 */
const SITE_LISTS = new WeakMap<FetchedDocument[], SiteList[]>();

/** Notes the lists a provider read on its list of documents. */
export function noteSiteLists(docs: FetchedDocument[], lists: SiteList[]): void {
  if (lists.length > 0) SITE_LISTS.set(docs, lists);
}

/** The lists a provider noted on its list of documents; empty when none. */
export function siteListsOf(docs: FetchedDocument[]): SiteList[] {
  return SITE_LISTS.get(docs) ?? [];
}

/**
 * Login values keyed per provider (the tax authority: idNumber+userCode;
 * Meitav: idNumber+phoneNumber). The worker assembles the map; each provider
 * validates its own required keys via requireCredential().
 */
export type PortalCredentials = Record<string, string>;

/** Pulls a required key out of the credentials map, failing loudly when the worker sent the wrong shape. */
export function requireCredential(credentials: PortalCredentials, key: string, providerId: string): string {
  const value = credentials[key];
  if (!value) throw new Error(`provider ${providerId} requires credential "${key}"`);
  return value;
}

/**
 * A website the runner can log into and download a document from, on a client's
 * behalf. Each method drives one live Playwright page. Implementations are
 * stateless — the server owns the browser/page lifecycle.
 */
export interface DocumentFetchProvider {
  /** Registry id; matches client_portal_credentials.provider and document_fetch_sessions.provider. */
  id: string;
  /**
   * Fills the login form and submits, leaving the page on the OTP screen. This
   * is what makes the site send the one-time code to the client (email or SMS,
   * depending on the site).
   */
  startLogin(page: Page, credentials: PortalCredentials): Promise<void>;
  /**
   * Types the OTP and completes login. Throws OtpRejectedError when the site
   * rejects the code and the OTP screen is still up (so the caller can re-ask).
   */
  submitOtp(page: Page, otp: string): Promise<void>;
  /**
   * Navigates to and downloads the requested document types in this one session.
   * `documentKeys` are the provider's FetchDocumentType keys the client agreed to
   * (e.g. ['pension_annual','study_fund_annual']); a provider that only fetches
   * one thing (Form 106) ignores them.
   */
  downloadDocuments(page: Page, opts: { taxYear: number; documentKeys: string[] }): Promise<FetchedDocument[]>;
}

/** The site said the OTP was wrong; the login can be retried with a new code. */
export class OtpRejectedError extends Error {
  constructor(message = 'the tax authority rejected the one-time code') {
    super(message);
    this.name = 'OtpRejectedError';
  }
}

/**
 * Login succeeded and the site answered the document query, but the list came
 * back empty — the client simply has no matching documents there. A retry will
 * fail the same way; the worker relays this as its own terminal outcome
 * (error code 'no_documents') instead of a transient download failure.
 */
export class NoDocumentsOnSiteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NoDocumentsOnSiteError';
  }
}

/**
 * The site answered the login with its message that the identification
 * details (ID number + phone number) do not match its records, so no one-time
 * code was sent. A retry with the same details ends the same way; the worker
 * relays this as its own outcome (error code 'details_mismatch') instead of a
 * generic login failure (openspec `fetch-login-details-mismatch`).
 */
export class LoginDetailsMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LoginDetailsMismatchError';
  }
}

/** The machine-readable codes a failed step's 502 body may carry (protocol.ts). */
export type StepFailureCode = 'no_documents' | 'details_mismatch';

/** The code of a failed step's error, when the error is one of the known outcomes. */
export function stepFailureCode(err: unknown): StepFailureCode | null {
  if (err instanceof NoDocumentsOnSiteError) return 'no_documents';
  if (err instanceof LoginDetailsMismatchError) return 'details_mismatch';
  return null;
}
