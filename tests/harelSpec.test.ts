import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getProviderSpec, listedDocumentTypes, listProviderSpecs } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import { SITE_CLASSIFIERS } from '../src/agents/declarationOfCapital/documentFetch/classifiers/index.js';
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

  // What a downloaded file is, is decided from its text by the rules of its
  // site, on every fund site and for every file (openspec `document-fetch`).
  // No document type carries a flag that asks for a read, and the tax
  // authority, whose files are not classified, names no rules.
  it('every fund site names its own classification rules, and the tax authority names none', () => {
    const withRules = listProviderSpecs().filter((s) => s.classifyFiles).map((s) => s.id);
    assert.deepEqual(withRules.sort(), ['altshuler_shaham', 'harel', 'meitav', 'menora_mivtachim', 'migdal', 'phoenix']);
    for (const s of listProviderSpecs()) assert.equal(s.classifyFiles, SITE_CLASSIFIERS[s.id], s.id);
    // Two sites never share one rules function.
    assert.equal(new Set(Object.values(SITE_CLASSIFIERS)).size, 6);
  });

  it('no document type asks for a read of its own: the old flags are gone', () => {
    for (const s of listProviderSpecs()) {
      for (const type of s.documents) {
        for (const flag of ['productReadFromFile', 'productFromText', 'productReadKinds', 'productReadForManagersInsurance']) {
          assert.equal(flag in type, false, `${s.id}:${type.key} still has ${flag}`);
        }
      }
    }
  });

  it('the rules of Harel read the title of the tax certificate, and not the heading of the short report', () => {
    const one = (text: string) => spec.classifyFiles!([{ pages: [text], pageCount: 1, accountNumber: null }])[0]!;
    assert.equal(one('אישור מס עבור קופת גמל:').product, 'provident_fund');
    assert.equal(one('דוח שנתי בקופת הגמל הראל קופת גמל לשנת 2025').noAnswer, 'no_mark');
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

// Managers insurance (ביטוח מנהלים) is a product of a download from the four
// insurance companies (openspec `document-fetch`, "Managers insurance is a
// product of a download"): a document type of its own, next to the pension
// type and the study fund type.
describe('harel provider spec — managers insurance', () => {
  const spec = getProviderSpec('harel');
  const matching = (name: string): string[] => spec.documents.filter((t) => t.matchesRequiredDocument({ name })).map((t) => t.key);
  const file = (kind: string, title: string): FetchedDocument => ({ buffer: Buffer.alloc(0), filename: 'a.pdf', contentType: 'application/pdf', title, kind });

  it('offers the type, with the catalog type of the list item', () => {
    const type = spec.documents.find((t) => t.key === 'life_insurance_annual')!;
    assert.equal(type.catalogTypeKey, 'life_insurance_savings');
    assert.match(type.documentDescriptionHe, /ביטוח מנהלים/);
    // The planner is shown every type that can stand for a list item: never the type `other`.
    assert.deepEqual(listedDocumentTypes(spec).map((t) => t.key), ['pension_annual', 'study_fund_annual', 'life_insurance_annual']);
  });

  it('a waiting managers insurance item makes the download offerable', () => {
    assert.deepEqual(matching('אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025 — הראל'), ['life_insurance_annual']);
  });

  it('"ביטוח מנהלים — <company>" matches only the new type, and "קרן פנסיה — <company>" only the pension type', () => {
    assert.deepEqual(matching('ביטוח מנהלים — הראל'), ['life_insurance_annual']);
    assert.deepEqual(matching('פוליסת חיסכון — הראל'), ['life_insurance_annual']);
    assert.deepEqual(matching('קרן פנסיה — הראל'), ['pension_annual']);
    // An item of another company, and a home contents policy of this one, match nothing.
    assert.deepEqual(matching('ביטוח מנהלים — כלל'), []);
    assert.deepEqual(matching('פוליסת ביטוח תכולה — הראל'), []);
  });

  it('the confirmation of a managers insurance file names it, and holds no "פנסיה"', () => {
    const managers = file('life_insurance_annual', 'דוח שנתי מקוצר 2025');
    for (const text of [spec.delivery.waConfirmation([managers], true), spec.delivery.waConfirmation([managers], false)]) {
      assert.match(text, /ביטוח המנהלים/);
      assert.doesNotMatch(text, /פנסיה/);
    }
  });

  it('the "also found" sentence of a managers insurance item names it, in the masculine', () => {
    const docs = [file('study_fund_annual', 'דוח שנתי מקוצר 2025'), file('life_insurance_annual', 'דוח שנתי מקוצר 2025')];
    const text = spec.delivery.waConfirmation(docs, false, ['life_insurance_annual']);
    assert.match(text, /מצאתי שם גם את ביטוח המנהלים שלך — הוספתי אותו לרשימת המסמכים/);
    assert.doesNotMatch(text, /פנסיה/);
  });
});
