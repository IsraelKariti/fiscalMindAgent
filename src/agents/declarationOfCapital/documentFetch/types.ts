/**
 * Worker-side document-fetch types. Deliberately free of Playwright: the worker
 * never touches a browser — real fetches run in the secret-free browser-runner
 * sidecar (src/browserRunner.ts) and cross an HTTP trust boundary, so what
 * comes back is data to validate, not objects to trust.
 */

import type { FundProduct } from './fundProduct.js';

/**
 * What the product read of a download found for a file (openspec
 * `phoenix-provident-fund-kind`). Worker-side only: the runner never sends it
 * and the response schema of fetchClient.ts does not carry it.
 */
export interface FetchedProductRead {
  /** How the product was decided: by code from the text of the file, or by a `file_classification` call. */
  source: 'file_text' | 'model';
  /** The product words of the tax certificate title the code found (for example "קופת גמל להשקעה"); null for a model read. */
  title: string | null;
  /** The list item the model call matched the file to; null for a read from the text, or when the call matched none. */
  matchedDocumentId: string | null;
}

/**
 * What the product read of a download found for a file (openspec
 * `phoenix-provident-fund-kind`). Worker-side only: the runner never sends it
 * and the response schema of fetchClient.ts does not carry it.
 */
export interface FetchedProductRead {
  /** How the product was decided: by code from the text of the file, or by a `file_classification` call. */
  source: 'file_text' | 'model';
  /** The product words of the tax certificate title the code found (for example "קופת גמל להשקעה"); null for a model read. */
  title: string | null;
  /** The list item the model call matched the file to; null for a read from the text, or when the call matched none. */
  matchedDocumentId: string | null;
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
