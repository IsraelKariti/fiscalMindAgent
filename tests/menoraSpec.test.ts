import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getProviderSpec, listedDocumentTypes } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import type { FetchedDocument } from '../src/agents/declarationOfCapital/documentFetch/types.js';

// Menora worker-side spec (openspec `menora-fetch`): which checklist rows make
// the fetch offerable, and the delivery wording.
describe('menora provider spec', () => {
  const spec = getProviderSpec('menora_mivtachim');
  const type = (key: string) => spec.documents.find((d) => d.key === key)!;
  const matches = (key: string, name: string) => type(key).matchesRequiredDocument({ name });

  it('is an SMS login with id + phone that takes every document', () => {
    assert.equal(spec.siteNameHe, 'מנורה מבטחים');
    assert.equal(spec.otpChannel, 'sms');
    assert.equal(spec.takesAllDocuments, true);
    assert.match(spec.messages.otpSent, /מנורה מבטחים/);
    assert.deepEqual(
      spec.documents.map((d) => [d.key, d.catalogTypeKey]),
      [
        ['pension_annual', 'pension_provident'],
        ['study_fund_annual', 'study_fund'],
        ['life_insurance_annual', 'life_insurance_savings'],
        ['other', undefined],
      ],
    );
    assert.equal(spec.keepsOnlyCapitalDeclarationFiles, true);
  });

  it('matches pension and study-fund rows that name Menora', () => {
    assert.equal(matches('pension_annual', 'אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — מנורה מבטחים'), true);
    assert.equal(matches('pension_annual', 'קרן פנסיה — Menora'), true);
    assert.equal(matches('study_fund_annual', 'אישור יתרת קרן השתלמות ליום 31.12.2025 — מנורה'), true);
    assert.equal(matches('pension_annual', 'אישור יתרת קרן השתלמות ליום 31.12.2025 — מנורה'), false);
    assert.equal(matches('study_fund_annual', 'אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — מנורה מבטחים'), false);
  });

  it('never matches another company', () => {
    assert.equal(matches('pension_annual', 'אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — מיטב'), false);
    assert.equal(matches('study_fund_annual', 'אישור יתרת קרן השתלמות ליום 31.12.2025 — מגדל'), false);
  });

  it('labels files by their on-site title and lists them in the email', () => {
    const docs: FetchedDocument[] = [
      { buffer: Buffer.from(''), filename: 'a.pdf', contentType: 'application/pdf', title: 'דוח שנתי מקוצר 2025 — מנורה מבטחים פנסיה מקיפה', kind: 'pension_annual' },
      { buffer: Buffer.from(''), filename: 'b.pdf', contentType: 'application/pdf', title: 'דוח שנתי מקוצר 2025 — מנורה מבטחים השתלמות', kind: 'study_fund_annual' },
    ];
    assert.equal(spec.delivery.fileLabel(docs[0]!, 2025), 'דוח שנתי מקוצר 2025 — מנורה מבטחים פנסיה מקיפה — מנורה מבטחים 2025');
    assert.match(spec.delivery.waConfirmation(docs, true), /2 דוחות שנתיים של הפנסיה וקרן ההשתלמות שלך ממנורה מבטחים/);
    assert.match(spec.delivery.waConfirmation(docs, false, ['study_fund_annual']), /מצאתי שם גם את קרן ההשתלמות שלך/);
    assert.equal(spec.delivery.emailSubject(docs, 2025), 'דוחות שנתיים ואישורי מס (פנסיה וקרן השתלמות) - מנורה מבטחים - 2025');
    const body = spec.delivery.emailBodyLines(docs, 2025);
    assert.ok(body.some((l) => l.includes('דוח שנתי מקוצר 2025 — מנורה מבטחים השתלמות — קרן ההשתלמות')));
  });
});

// Managers insurance (ביטוח מנהלים) is a product of a download from the four
// insurance companies (openspec `document-fetch`, "Managers insurance is a
// product of a download"): a document type of its own, next to the pension
// type and the study fund type.
describe('menora_mivtachim provider spec — managers insurance', () => {
  const spec = getProviderSpec('menora_mivtachim');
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
    assert.deepEqual(matching('אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025 — מנורה מבטחים'), ['life_insurance_annual']);
  });

  it('"ביטוח מנהלים — <company>" matches only the new type, and "קרן פנסיה — <company>" only the pension type', () => {
    assert.deepEqual(matching('ביטוח מנהלים — מנורה מבטחים'), ['life_insurance_annual']);
    assert.deepEqual(matching('פוליסת חיסכון — מנורה מבטחים'), ['life_insurance_annual']);
    assert.deepEqual(matching('קרן פנסיה — מנורה מבטחים'), ['pension_annual']);
    // An item of another company, and a home contents policy of this one, match nothing.
    assert.deepEqual(matching('ביטוח מנהלים — כלל'), []);
    assert.deepEqual(matching('פוליסת ביטוח תכולה — מנורה מבטחים'), []);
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
