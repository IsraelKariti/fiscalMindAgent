import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getProviderSpec, listProviderSpecs } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import type { FetchedDocument } from '../src/agents/declarationOfCapital/documentFetch/types.js';

// Harel worker-side spec (openspec `harel-otp-by-sms`): the one-time code goes
// out by SMS, and no client-facing code text points at the inbox.
describe('harel provider spec', () => {
  const spec = getProviderSpec('harel');

  it('is an SMS login that takes every document', () => {
    assert.equal(spec.siteNameHe, 'הראל');
    assert.equal(spec.otpChannel, 'sms');
    assert.equal(spec.takesAllDocuments, true);
  });

  it('code texts name SMS and never the email', () => {
    for (const text of [spec.messages.otpSent, spec.messages.otpRejected]) {
      assert.match(text, /הראל/);
      assert.match(text, /SMS/);
      assert.doesNotMatch(text, /מייל/);
    }
  });

  // The group "גמל והשתלמות" holds provident funds too, so only that kind is
  // read from the file (openspec `harel-provident-fund-kind`).
  it('only the Harel study fund kind is read from the file', () => {
    const flagged = listProviderSpecs().flatMap((s) => s.documents.filter((t) => t.productReadFromFile).map((t) => `${s.id}:${t.key}`));
    assert.deepEqual(flagged, ['harel:study_fund_annual']);
  });

  it('a provident-fund-only delivery names no study fund', () => {
    const doc = (title: string): FetchedDocument => ({
      buffer: Buffer.from('%PDF-'),
      filename: `${title}.pdf`,
      contentType: 'application/pdf',
      title,
      // The kind after the product read: a provident fund is the pension / provident kind.
      kind: 'pension_annual',
      accountNumber: '167211295',
    });
    // The account's full report ("דוחות תקופתיים") is never downloaded, so two files arrive.
    const docs = [doc('אישור מס דוח שנתי מקוצר — חשבון 167211295'), doc('דוח תקופתי מקוצר — חשבון 167211295')];
    const texts = [
      spec.delivery.waConfirmation(docs, true),
      spec.delivery.waConfirmation(docs, false),
      spec.delivery.emailSubject(docs, 2025),
      ...spec.delivery.emailBodyLines(docs, 2025),
    ];
    for (const text of texts) assert.doesNotMatch(text, /השתלמות/);
    assert.match(texts[0]!, /2 דוחות שנתיים של הפנסיה שלך מהראל/);
  });
});
