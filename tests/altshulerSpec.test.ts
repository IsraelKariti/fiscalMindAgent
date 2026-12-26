import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { altshulerItemProduct, getProviderSpec } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import { documentTypeState } from '../src/agents/declarationOfCapital/documentFetch/typeState.js';
import type { FetchedDocument } from '../src/agents/declarationOfCapital/documentFetch/types.js';
import type { FundProduct } from '../src/agents/declarationOfCapital/documentFetch/fundProduct.js';
import type { ClientDocumentRow } from '../src/db/types.js';

// Altshuler Shaham worker-side spec (openspec `altshuler-file-split-by-fund`):
// the two document keys stand for the two tabs of the site, each tab waits for
// the fund products it holds, and the client texts name the products found.
const spec = getProviderSpec('altshuler_shaham');
const PENSION_TAB = spec.documents.find((t) => t.key === 'pension_annual')!;
const GEMEL_TAB = spec.documents.find((t) => t.key === 'study_fund_annual')!;

const item = (id: string, name: string, status: ClientDocumentRow['status'] = 'pending'): ClientDocumentRow =>
  ({ id, name, description: null, status }) as unknown as ClientDocumentRow;

const PROVIDENT = 'קופת גמל באלטשולר שחם';
const PENSION = 'אישור מס להצהרת הון — קרן פנסיה אלטשולר שחם ליום 31.12.2025';
const STUDY = 'אישור יתרת קרן השתלמות ליום 31.12.2025 — אלטשולר שחם';
const GENERAL = 'אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — אלטשולר שחם';

/** The keys of the documents that wait for download, for a list. */
const waiting = (rows: ClientDocumentRow[]): string[] =>
  spec.documents.filter((t) => documentTypeState(t, rows).pendingDocumentId !== null).map((t) => t.key);

describe('altshuler: the product a list item names', () => {
  it('reads the product only for an item that names Altshuler', () => {
    assert.equal(altshulerItemProduct(PROVIDENT), 'provident_fund');
    assert.equal(altshulerItemProduct(PENSION), 'pension_fund');
    assert.equal(altshulerItemProduct(STUDY), 'study_fund');
    assert.equal(altshulerItemProduct(GENERAL), 'general');
    assert.equal(altshulerItemProduct('קופת גמל בהראל'), null);
    assert.equal(altshulerItemProduct('אישור יתרת ניירות ערך — אלטשולר שחם'), null);
  });
});

describe('altshuler: each site tab is offered for the fund products it holds', () => {
  it('the spec reads the fund parts from the file and takes every document of the site', () => {
    assert.equal(spec.fundPartsFromFile?.itemProduct, altshulerItemProduct);
    assert.equal(spec.takesAllDocuments, true);
    assert.equal(PENSION_TAB.catalogTypeKey, 'pension_provident');
    assert.equal(GEMEL_TAB.catalogTypeKey, 'study_fund');
  });

  it('a client with a provident fund only: the "גמל" tab waits, the "פנסיה" tab does not', () => {
    assert.deepEqual(waiting([item('a', PROVIDENT)]), ['study_fund_annual']);
  });

  it('a client with an investment provident fund only: the "גמל" tab', () => {
    assert.deepEqual(waiting([item('a', 'קופת גמל להשקעה — אלטשולר שחם')]), ['study_fund_annual']);
  });

  it('a client with a pension fund only: the "פנסיה" tab', () => {
    assert.deepEqual(waiting([item('a', PENSION)]), ['pension_annual']);
  });

  it('a study fund and a pension fund: both tabs, each with its own item', () => {
    const rows = [item('s', STUDY), item('p', PENSION)];
    assert.deepEqual(waiting(rows), ['pension_annual', 'study_fund_annual']);
    assert.deepEqual(
      documentTypeState(PENSION_TAB, rows).pendingDocuments.map((d) => d.id),
      ['p'],
    );
    assert.deepEqual(
      documentTypeState(GEMEL_TAB, rows).pendingDocuments.map((d) => d.id),
      ['s'],
    );
  });

  it('a general item: both tabs, and the item is listed under each', () => {
    const rows = [item('g', GENERAL)];
    assert.deepEqual(waiting(rows), ['pension_annual', 'study_fund_annual']);
    assert.deepEqual(
      documentTypeState(PENSION_TAB, rows).pendingDocuments.map((d) => d.id),
      ['g'],
    );
    assert.deepEqual(
      documentTypeState(GEMEL_TAB, rows).pendingDocuments.map((d) => d.id),
      ['g'],
    );
  });

  it('an item of another company, or a collected item: no tab waits', () => {
    assert.deepEqual(waiting([item('a', 'קופת גמל בהראל')]), []);
    assert.deepEqual(waiting([item('a', PROVIDENT, 'collected')]), []);
  });

  it('the description of the "גמל" document names its three products', () => {
    for (const words of ['קרן השתלמות', 'קופת גמל', 'קופת גמל להשקעה']) assert.ok(GEMEL_TAB.documentDescriptionHe.includes(words));
  });
});

describe('altshuler: the client texts name the fund products that were found', () => {
  const part = (fundProduct: FundProduct | null, kind: string): FetchedDocument => ({
    buffer: Buffer.from('%PDF-'),
    filename: 'דוח שנתי מקוצר ואישורי מס.pdf',
    contentType: 'application/pdf',
    kind,
    ...(fundProduct ? { fundProduct } : {}),
  });
  // The download of 2026-12-25: the "גמל" file cut into three parts, and the pension file.
  const DOWNLOAD = [
    part('study_fund', 'study_fund_annual'),
    part('investment_provident_fund', 'pension_annual'),
    part('provident_fund', 'pension_annual'),
    part('pension_fund', 'pension_annual'),
  ];

  it('the confirmation names every product once, and says which one was added to the list', () => {
    assert.equal(
      spec.delivery.waConfirmation(DOWNLOAD, true, ['investment_provident_fund']),
      'הצלחתי למשוך את הדוח השנתי ואישורי המס של קרן ההשתלמות, קופת הגמל להשקעה, קופת הגמל וקרן הפנסיה שלך מאלטשולר שחם 🎉 שלחתי לך עותקים למייל. מצאתי שם גם את קופת הגמל להשקעה שלך — הוספתי אותה לרשימת המסמכים.',
    );
  });

  it('a pension-only download names the pension fund only', () => {
    const docs = [part('pension_fund', 'pension_annual')];
    assert.equal(
      spec.delivery.waConfirmation(docs, false),
      'הצלחתי למשוך את הדוח השנתי ואישורי המס של קרן הפנסיה שלך מאלטשולר שחם 🎉 המסמך נשמר והועבר לרואה החשבון.',
    );
    assert.equal(spec.delivery.emailSubject(docs, 2025), 'דוח שנתי ואישורי מס (קרן פנסיה) - אלטשולר שחם - 2025');
  });

  it('two accounts of one product are one product in the texts', () => {
    const docs = [part('study_fund', 'study_fund_annual'), part('study_fund', 'study_fund_annual')];
    assert.match(spec.delivery.waConfirmation(docs, true), /של קרן ההשתלמות שלך מאלטשולר שחם/);
  });

  it('the email subject and body list the products found', () => {
    assert.equal(
      spec.delivery.emailSubject(DOWNLOAD, 2025),
      'דוח שנתי ואישורי מס (קרן השתלמות, קופת גמל להשקעה, קופת גמל וקרן פנסיה) - אלטשולר שחם - 2025',
    );
    assert.deepEqual(spec.delivery.emailBodyLines(DOWNLOAD, 2025).slice(2), [
      '• דוח שנתי ואישורי מס — קרן השתלמות',
      '• דוח שנתי ואישורי מס — קופת גמל להשקעה',
      '• דוח שנתי ואישורי מס — קופת גמל',
      '• דוח שנתי ואישורי מס — קרן פנסיה',
    ]);
  });

  it('the label of a part names its product', () => {
    assert.equal(spec.delivery.fileLabel(DOWNLOAD[1]!, 2025), 'דוח שנתי ואישורי מס — קופת גמל להשקעה — אלטשולר שחם 2025');
  });

  it('a file in which code found no title keeps the product of its tab', () => {
    assert.equal(spec.delivery.fileLabel(part(null, 'study_fund_annual'), 2025), 'דוח שנתי ואישורי מס — קרן השתלמות — אלטשולר שחם 2025');
    assert.equal(spec.delivery.fileLabel(part(null, 'pension_annual'), 2025), 'דוח שנתי ואישורי מס — קרן פנסיה — אלטשולר שחם 2025');
  });
});
