import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { classifyAltshulerLoginDialog, dialogTextForError } from '../src/browserRunner/altshulerLoginDialog.js';
import {
  LoginDetailsMismatchError as RunnerMismatchError,
  NoDocumentsOnSiteError as RunnerNoDocumentsError,
  stepFailureCode,
} from '../src/browserRunner/providerTypes.js';
import {
  DETAILS_MISMATCH_ERROR_PREFIX,
  LoginDetailsMismatchError,
  NO_DOCUMENTS_ERROR_PREFIX,
  NoDocumentsOnSiteError,
  RunnerStepError,
  failedPromptState,
  runnerStepErrorFor,
} from '../src/agents/declarationOfCapital/documentFetch/types.js';
import { allowedDocumentFetchActions } from '../src/agents/declarationOfCapital/decisionSchema.js';
import { buildDocumentFetchSection } from '../src/agents/declarationOfCapital/prompt.js';
import { detailsMismatchMessage } from '../src/agents/declarationOfCapital/documentFetch/providers.js';

// openspec `fetch-login-details-mismatch`: a login the site refuses because
// the ID number and the phone number do not match its records is its own
// outcome, from the browser to the planner.

/** The dialog production showed on 2026-12-01. */
const MISMATCH_DIALOG = "אופס! אין התאמה בנתונים.\n ניתן לנסות שוב או להתקשר למוקד שירות הלקוחות, בטלפון 5054* ימים א'-ה', 8:30-16:00 סגור";

describe('the Altshuler login dialog', () => {
  it('the "details do not match" text is the mismatch', () => {
    assert.equal(classifyAltshulerLoginDialog(MISMATCH_DIALOG), 'details_mismatch');
  });
  it('the words split over lines still match', () => {
    assert.equal(classifyAltshulerLoginDialog('אין  התאמה\nבנתונים'), 'details_mismatch');
  });
  it('another dialog is not the mismatch', () => {
    assert.equal(classifyAltshulerLoginDialog('השירות אינו זמין כרגע'), 'other');
  });
  it('an empty dialog is not the mismatch, and has a text for the error', () => {
    assert.equal(classifyAltshulerLoginDialog('  '), 'other');
    assert.equal(dialogTextForError(' \n '), '(empty dialog)');
  });
  it('the error text is one capped line', () => {
    assert.equal(dialogTextForError('a\n  b'), 'a b');
    assert.equal(dialogTextForError('x'.repeat(500)).length, 200);
  });
});

describe('the failure code of a runner step', () => {
  it('a refused login carries details_mismatch', () => assert.equal(stepFailureCode(new RunnerMismatchError('x')), 'details_mismatch'));
  it('an empty list carries no_documents', () => assert.equal(stepFailureCode(new RunnerNoDocumentsError('x')), 'no_documents'));
  it('any other error carries no code', () => assert.equal(stepFailureCode(new Error('timeout')), null));
});

describe('the worker error of a failed runner step', () => {
  it('details_mismatch becomes its own error with the marker prefix', () => {
    const err = runnerStepErrorFor('details_mismatch', 'browser runner responded 502: refused');
    assert.ok(err instanceof LoginDetailsMismatchError);
    assert.ok(err.message.startsWith(DETAILS_MISMATCH_ERROR_PREFIX));
  });
  it('no_documents keeps its error and prefix', () => {
    const err = runnerStepErrorFor('no_documents', 'empty');
    assert.ok(err instanceof NoDocumentsOnSiteError);
    assert.ok(err.message.startsWith(NO_DOCUMENTS_ERROR_PREFIX));
  });
  it('no code is a plain step failure with the message as it is', () => {
    const err = runnerStepErrorFor(undefined, 'page.waitForURL: Timeout');
    assert.equal(err.constructor, RunnerStepError);
    assert.equal(err.message, 'page.waitForURL: Timeout');
  });
});

describe('the prompt state of a failed session', () => {
  it('the mismatch prefix → failed_details_mismatch', () => {
    assert.equal(failedPromptState(`${DETAILS_MISMATCH_ERROR_PREFIX}: x`), 'failed_details_mismatch');
  });
  it('the no-documents prefix → failed_no_documents', () => {
    assert.equal(failedPromptState(`${NO_DOCUMENTS_ERROR_PREFIX}: x`), 'failed_no_documents');
  });
  it('any other text, or none → failed', () => {
    assert.equal(failedPromptState('browser runner responded 502: page.waitForURL: Timeout 30000ms exceeded.'), 'failed');
    assert.equal(failedPromptState(null), 'failed');
  });
});

describe('fetch actions after the site refused the details', () => {
  it('only the client agreement is allowed, with or without a live WhatsApp window', () => {
    assert.deepEqual(allowedDocumentFetchActions('failed_details_mismatch', true, true), ['client_agreed']);
    assert.deepEqual(allowedDocumentFetchActions('failed_details_mismatch', true, false), ['client_agreed']);
  });
  it('nothing is allowed when the fetch is not available', () => {
    assert.deepEqual(allowedDocumentFetchActions('failed_details_mismatch', false, true), []);
  });
  it('a generic failure still allows a new login', () => {
    assert.ok(allowedDocumentFetchActions('failed', true, true).includes('start_login'));
  });
});

describe('what the client and the planner are told', () => {
  it('the client message names the site and says no code was sent', () => {
    const text = detailsMismatchMessage({ siteNameHe: 'אלטשולר שחם' });
    assert.ok(text.includes('אלטשולר שחם'));
    assert.ok(text.includes('לא נשלח קוד'));
    assert.ok(!text.includes('מאוחר יותר'));
  });
  it('the fetch section shows the dedicated guidance and no start_login', () => {
    const section = buildDocumentFetchSection('tok', [
      {
        provider: 'altshuler_shaham',
        siteNameHe: 'אלטשולר שחם',
        otpChannel: 'sms',
        state: 'failed_details_mismatch',
        available: true,
        allowedActions: allowedDocumentFetchActions('failed_details_mismatch', true, true),
        documentTypes: [{ key: 'pension_annual', descriptionHe: 'דוח שנתי', pending: true, collected: false }],
        takesAllDocuments: false,
      },
    ]);
    assert.ok(section.includes('לא זיהה את מספר תעודת הזהות'));
    assert.ok(section.includes('מספר טלפון אחר'));
    assert.ok(!section.includes('start_login'));
  });
});
