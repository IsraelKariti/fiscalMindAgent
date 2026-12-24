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

  // The group "גמל והשתלמות" of Harel and of Phoenix holds provident funds
  // too, so only that kind of these two sites is read from the file (openspec
  // `harel-provident-fund-kind`, `phoenix-provident-fund-kind`).
  it('only the study fund kind of Harel and of Phoenix is read from the file', () => {
    const flagged = listProviderSpecs().flatMap((s) => s.documents.filter((t) => t.productReadFromFile).map((t) => `${s.id}:${t.key}`));
    assert.deepEqual(flagged.sort(), ['harel:study_fund_annual', 'phoenix:study_fund_annual']);
  });

  // Code reads first: both have the title rule, and no type has a rule without the flag.
  it('both read kinds have the text rule, and nothing else has one', () => {
    const withRule = listProviderSpecs().flatMap((s) => s.documents.filter((t) => t.productFromText).map((t) => `${s.id}:${t.key}`));
    assert.deepEqual(withRule.sort(), ['harel:study_fund_annual', 'phoenix:study_fund_annual']);
    const harelStudy = spec.documents.find((t) => t.key === 'study_fund_annual')!;
    assert.deepEqual(harelStudy.productFromText?.('אישור מס עבור קופת גמל:'), { kind: 'pension_annual', title: 'קופת גמל' });
    assert.equal(harelStudy.productFromText?.('דוח שנתי בקופת הגמל הראל קופת גמל לשנת 2025'), null);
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
