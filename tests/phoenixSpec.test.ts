import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getProviderSpec, listedDocumentTypes } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import type { FundProduct } from '../src/agents/declarationOfCapital/documentFetch/fundProduct.js';
import type { FetchedDocument } from '../src/agents/declarationOfCapital/documentFetch/types.js';

// Phoenix worker-side spec (openspec `phoenix-provident-fund-kind`): the
// sector "גמל והשתלמות" holds provident funds too, so the client texts name the
// product decided for each file, not the sector.
describe('phoenix provider spec — product words', () => {
  const spec = getProviderSpec('phoenix');
  const REPORT = 'דוח שנתי מקוצר ואישור מס 2025';
  const doc = (kind: string, fundProduct: FundProduct): FetchedDocument => ({
    buffer: Buffer.from('%PDF-'),
    filename: `${REPORT}.pdf`,
    contentType: 'application/pdf',
    title: REPORT,
    kind,
    fundProduct,
    productRead: { product: fundProduct, title: null },
  });
  // After the classification: a study fund file, and a file of the same sector decided as an investment provident fund.
  const STUDY = (): FetchedDocument => doc('study_fund_annual', 'study_fund');
  const GEMEL = (): FetchedDocument => doc('pension_annual', 'investment_provident_fund');
  // A pension fund file: the same kind as a provident fund, another product.
  const PENSION = (): FetchedDocument => ({ ...doc('pension_annual', 'pension_fund'), title: 'דוח מקוצר לשנת 2025' });

  const textsOf = (docs: FetchedDocument[]): string[] => [
    spec.delivery.waConfirmation(docs, true),
    spec.delivery.waConfirmation(docs, false),
    spec.delivery.emailSubject(docs, 2025),
    ...spec.delivery.emailBodyLines(docs, 2025),
  ];

  it('what a Phoenix file is comes from the rules of Phoenix, whatever its sector was', () => {
    const one = (text: string) => spec.classifyFiles!([{ pages: [text], pageCount: 1, accountNumber: null }])[0]!;
    assert.equal(one('אישור מס עבור קופת גמל להשקעה:').product, 'investment_provident_fund');
    assert.equal(one('אישור מס עבור קרן השתלמות:').product, 'study_fund');
    assert.equal(one('שם קרן הפנסיה: הפניקס פנסיה מקיפה').product, 'pension_fund');
    assert.equal(one('שם חברת הביטוח: הפניקס\nאישור מס להצהרת הון:').product, 'managers_insurance');
    assert.equal(one('פוליסה ללא מרכיב חיסכון').product, 'life_insurance_no_savings');
  });

  it('two study fund files: the study fund is named, and the email lists both names', () => {
    const docs = [STUDY(), STUDY()];
    assert.match(spec.delivery.waConfirmation(docs, false), /2 דוחות שנתיים של קרן ההשתלמות שלך מהפניקס/);
    assert.equal(spec.delivery.fileLabel(docs[0]!, 2025), `${REPORT} — הפניקס 2025`);
    assert.equal(spec.delivery.emailBodyLines(docs, 2025).filter((line) => line.startsWith('• ')).length, 2);
    for (const text of textsOf(docs)) assert.doesNotMatch(text, /גמל|פנסיה/);
  });

  it('a study fund file and a provident fund file: both products are named, not two study fund reports', () => {
    const docs = [STUDY(), GEMEL()];
    const confirmation = spec.delivery.waConfirmation(docs, false);
    assert.match(confirmation, /2 דוחות שנתיים של קרן ההשתלמות וקופת הגמל שלך מהפניקס/);
    assert.equal(spec.delivery.emailSubject(docs, 2025), 'דוחות שנתיים ואישורי מס (קרן השתלמות וקופת גמל) - הפניקס - 2025');
    assert.deepEqual(spec.delivery.emailBodyLines(docs, 2025).slice(-2), [`• ${REPORT} — קרן ההשתלמות`, `• ${REPORT} — קופת הגמל`]);
    for (const text of textsOf(docs)) assert.doesNotMatch(text, /הפנסיה/);
  });

  it('only a provident fund file: "קופת הגמל" is named and no study fund', () => {
    const docs = [GEMEL()];
    assert.match(spec.delivery.waConfirmation(docs, false), /את הדוח השנתי של קופת הגמל שלך מהפניקס/);
    assert.equal(spec.delivery.emailSubject(docs, 2025), 'דוח שנתי ואישורי מס (קופת גמל) - הפניקס - 2025');
    for (const text of textsOf(docs)) {
      assert.doesNotMatch(text, /השתלמות/);
      assert.match(text, /גמל/);
    }
  });

  it('a study fund file is named as a study fund', () => {
    assert.match(spec.delivery.waConfirmation([STUDY()], false), /את הדוח השנתי של קרן ההשתלמות שלך מהפניקס/);
  });

  it('a provident fund file and an investment provident fund file are both named "קופת הגמל"', () => {
    for (const product of ['provident_fund', 'investment_provident_fund'] as const) {
      assert.match(spec.delivery.waConfirmation([doc('pension_annual', product)], false), /קופת הגמל שלך מהפניקס/);
    }
  });

  it('a file of the pension sector keeps the word "הפנסיה"', () => {
    const docs = [PENSION(), GEMEL()];
    assert.match(spec.delivery.waConfirmation(docs, false), /2 דוחות שנתיים של הפנסיה וקופת הגמל שלך מהפניקס/);
    assert.equal(spec.delivery.emailSubject(docs, 2025), 'דוחות שנתיים ואישורי מס (פנסיה וקופת גמל) - הפניקס - 2025');
  });

  it('the "also found" sentence uses the same words', () => {
    assert.match(
      spec.delivery.waConfirmation([STUDY(), GEMEL()], false, ['pension_annual']),
      /מצאתי שם גם את קופת הגמל שלך — הוספתי אותה לרשימת המסמכים\./,
    );
    assert.match(
      spec.delivery.waConfirmation([STUDY(), PENSION()], false, ['pension_annual']),
      /מצאתי שם גם את הפנסיה שלך — הוספתי אותה לרשימת המסמכים\./,
    );
    assert.match(
      spec.delivery.waConfirmation([STUDY(), GEMEL()], false, ['study_fund_annual']),
      /מצאתי שם גם את קרן ההשתלמות שלך — הוספתי אותה לרשימת המסמכים\./,
    );
  });
});

// Managers insurance (ביטוח מנהלים) is a product of a download from the four
// insurance companies (openspec `document-fetch`, "Managers insurance is a
// product of a download"): a document type of its own, next to the pension
// type and the study fund type.
describe('phoenix provider spec — managers insurance', () => {
  const spec = getProviderSpec('phoenix');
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
    assert.deepEqual(matching('אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025 — הפניקס'), ['life_insurance_annual']);
  });

  it('"ביטוח מנהלים — <company>" matches only the new type, and "קרן פנסיה — <company>" only the pension type', () => {
    assert.deepEqual(matching('ביטוח מנהלים — הפניקס'), ['life_insurance_annual']);
    assert.deepEqual(matching('פוליסת חיסכון — הפניקס'), ['life_insurance_annual']);
    assert.deepEqual(matching('קרן פנסיה — הפניקס'), ['pension_annual']);
    // An item of another company, and a home contents policy of this one, match nothing.
    assert.deepEqual(matching('ביטוח מנהלים — כלל'), []);
    assert.deepEqual(matching('פוליסת ביטוח תכולה — הפניקס'), []);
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
