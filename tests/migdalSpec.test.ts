import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getProviderSpec, listedDocumentTypes } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import type { FetchedDocument } from '../src/agents/declarationOfCapital/documentFetch/types.js';

// Migdal worker-side spec (openspec `migdal-fetch`, `document-fetch`): the
// document types the description offers after the wide download.
describe('migdal provider spec — document types', () => {
  const spec = getProviderSpec('migdal');

  it('offers the pension type, the study fund type, managers insurance and the type of an unmapped place', () => {
    assert.deepEqual(
      spec.documents.map((d) => [d.key, d.catalogTypeKey]),
      [
        ['pension_annual', 'pension_provident'],
        ['study_fund_annual', 'study_fund'],
        ['life_insurance_annual', 'life_insurance_savings'],
        ['other', undefined],
      ],
    );
    assert.equal(spec.takesAllDocuments, true);
    assert.equal(spec.keepsOnlyCapitalDeclarationFiles, true);
  });

  it('the type of an unmapped place stands for no list item; what a file is comes from the rules of Migdal', () => {
    const other = spec.documents.find((t) => t.key === 'other')!;
    assert.equal(other.matchesRequiredDocument({ name: 'ביטוח מנהלים — מגדל' }), false);
    const one = (text: string) => spec.classifyFiles!([{ pages: [text], pageCount: 1, accountNumber: null }])[0]!;
    assert.equal(one('שם חברת הביטוח: מגדל חברה לביטוח\nאישור מס להצהרת הון:').product, 'managers_insurance');
    assert.equal(one('שם קרן הפנסיה: מגדל מקפת אישית').product, 'pension_fund');
  });

  it('Altshuler Shaham and Meitav are no insurance companies: they have no managers insurance type', () => {
    for (const id of ['altshuler_shaham', 'meitav']) {
      const keys = getProviderSpec(id).documents.map((t) => t.key);
      assert.equal(keys.includes('life_insurance_annual'), false, id);
      assert.equal(keys.includes('other'), true, id);
    }
  });
});

// Managers insurance (ביטוח מנהלים) is a product of a download from the four
// insurance companies (openspec `document-fetch`, "Managers insurance is a
// product of a download"): a document type of its own, next to the pension
// type and the study fund type.
describe('migdal provider spec — managers insurance', () => {
  const spec = getProviderSpec('migdal');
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
    assert.deepEqual(matching('אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025 — מגדל'), ['life_insurance_annual']);
  });

  it('"ביטוח מנהלים — <company>" matches only the new type, and "קרן פנסיה — <company>" only the pension type', () => {
    assert.deepEqual(matching('ביטוח מנהלים — מגדל'), ['life_insurance_annual']);
    assert.deepEqual(matching('פוליסת חיסכון — מגדל'), ['life_insurance_annual']);
    assert.deepEqual(matching('קרן פנסיה — מגדל'), ['pension_annual']);
    // An item of another company, and a home contents policy of this one, match nothing.
    assert.deepEqual(matching('ביטוח מנהלים — כלל'), []);
    assert.deepEqual(matching('פוליסת ביטוח תכולה — מגדל'), []);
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
