import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  accountsNeedingRead,
  kindOfReadType,
  productReadDetail,
  resolveFetchedKinds,
  type FetchedProductAnswer,
  type FetchedProductReader,
  type FetchedTextReader,
} from '../src/agents/declarationOfCapital/documentFetch/fetchedKinds.js';
import { getProviderSpec } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import type { FetchedDocument } from '../src/agents/declarationOfCapital/documentFetch/types.js';

// Harel lists provident funds and study funds in one group ("גמל והשתלמות"),
// so the product of each account is read from its files before the delivery
// files them (openspec `harel-provident-fund-kind`).
const harel = getProviderSpec('harel');
const phoenix = getProviderSpec('phoenix');

// The lines of the two real Phoenix files of 2026-12-24 that matter here: the
// company name and "קופת הגמל" are in every Phoenix report, a study fund's too.
const STUDY_TEXT = [
  'הפניקס פנסיה וגמל בע"מ',
  'א. תשלומים צפויים מקופת הגמל',
  'אישור מס עבור קרן השתלמות:',
  'שם קרן ההשתלמות: הפניקס השתלמות',
].join('\n');
const GEMEL_INVEST_TEXT = [
  'הפניקס פנסיה וגמל בע"מ',
  'א. תשלומים צפויים מקופת הגמל',
  'אישור מס עבור קופת גמל להשקעה:',
  'שם קופת גמל להשקעה: הפניקס גמל',
].join('\n');

const pdf = (kind: string, filename: string, accountNumber: string | null): FetchedDocument => ({
  buffer: Buffer.from('%PDF-'),
  filename,
  contentType: 'application/pdf',
  title: filename,
  kind,
  accountNumber,
});

/**
 * A model reader that answers from a file-name table and records which files
 * it was asked about. A string answer is the catalog type alone; an object
 * also carries the list item the call matched.
 */
function fakeReader(answers: Record<string, string | FetchedProductAnswer | null | Error>): { read: FetchedProductReader; asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    read: async (doc) => {
      asked.push(doc.filename);
      const answer = answers[doc.filename] ?? null;
      if (answer instanceof Error) throw answer;
      return typeof answer === 'string' ? { documentType: answer, matchedDocumentId: null } : answer;
    },
  };
}

/** A text reader that answers from a file-name table and records which files it was asked about. */
function fakeText(texts: Record<string, string | Error>): { text: FetchedTextReader; asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    text: async (doc) => {
      asked.push(doc.filename);
      const answer = texts[doc.filename] ?? '';
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
}

// The production case: three files of one provident fund account, all tagged
// as a study fund by the group's round.
const GEMEL_ACCOUNT = (): FetchedDocument[] => [
  pdf('study_fund_annual', 'reports.pdf', '167211295'),
  pdf('study_fund_annual', 'tax-certificate.pdf', '167211295'),
  pdf('study_fund_annual', 'short-report.pdf', '167211295'),
];

describe('resolveFetchedKinds', () => {
  it('a provident fund account: every file becomes the pension / provident kind, with one read', async () => {
    const { read, asked } = fakeReader({ 'reports.pdf': 'pension_provident' });
    const out = await resolveFetchedKinds(harel, GEMEL_ACCOUNT(), read);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'pension_annual', 'pension_annual']);
    assert.deepEqual(asked, ['reports.pdf']);
    assert.deepEqual(out.accounts, [
      {
        accountNumber: '167211295',
        files: ['reports.pdf', 'tax-certificate.pdf', 'short-report.pdf'],
        decidedBy: 'reports.pdf',
        documentType: 'pension_provident',
        kind: 'pension_annual',
        read: true,
        decidedFrom: 'model',
        title: null,
        matchedDocumentId: null,
      },
    ]);
  });

  it('a study fund account stays the study fund kind and is marked as read', async () => {
    const docs = [pdf('study_fund_annual', 'a.pdf', '555'), pdf('study_fund_annual', 'b.pdf', '555')];
    const { read } = fakeReader({ 'a.pdf': 'study_fund' });
    const out = await resolveFetchedKinds(harel, docs, read);
    assert.deepEqual(out.docs.map((d) => d.kind), ['study_fund_annual', 'study_fund_annual']);
    assert.equal(out.accounts[0]!.read, true);
    assert.equal(out.accounts[0]!.kind, 'study_fund_annual');
  });

  it('one provident fund and one study fund in the same download: each account gets its own product', async () => {
    const docs = [
      pdf('study_fund_annual', 'a1.pdf', 'A'),
      pdf('study_fund_annual', 'b1.pdf', 'B'),
      pdf('study_fund_annual', 'a2.pdf', 'A'),
    ];
    const { read, asked } = fakeReader({ 'a1.pdf': 'pension_provident', 'b1.pdf': 'study_fund' });
    const out = await resolveFetchedKinds(harel, docs, read);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'study_fund_annual', 'pension_annual']);
    assert.deepEqual(asked, ['a1.pdf', 'b1.pdf']);
    assert.deepEqual(out.accounts.map((a) => [a.accountNumber, a.kind]), [['A', 'pension_annual'], ['B', 'study_fund_annual']]);
  });

  it('only the second file shows the product: both files of the account get it', async () => {
    const docs = [pdf('study_fund_annual', 'first.pdf', '777'), pdf('study_fund_annual', 'second.pdf', '777')];
    const { read, asked } = fakeReader({ 'first.pdf': 'other', 'second.pdf': 'pension_provident' });
    const out = await resolveFetchedKinds(harel, docs, read);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'pension_annual']);
    assert.deepEqual(asked, ['first.pdf', 'second.pdf']);
    assert.equal(out.accounts[0]!.decidedBy, 'second.pdf');
  });

  it('files of the pension group are not read', async () => {
    const docs = [pdf('pension_annual', 'pension.pdf', '900')];
    const { read, asked } = fakeReader({ 'pension.pdf': 'study_fund' });
    const out = await resolveFetchedKinds(harel, docs, read);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual']);
    assert.deepEqual(asked, []);
    assert.deepEqual(out.accounts, []);
  });

  it('the reading call fails for every file: the account keeps the study fund kind and nothing throws', async () => {
    const { read, asked } = fakeReader({
      'reports.pdf': new Error('model down'),
      'tax-certificate.pdf': new Error('model down'),
      'short-report.pdf': new Error('model down'),
    });
    const out = await resolveFetchedKinds(harel, GEMEL_ACCOUNT(), read);
    assert.deepEqual(out.docs.map((d) => d.kind), ['study_fund_annual', 'study_fund_annual', 'study_fund_annual']);
    assert.equal(asked.length, 3);
    assert.deepEqual(
      { read: out.accounts[0]!.read, decidedBy: out.accounts[0]!.decidedBy, documentType: out.accounts[0]!.documentType, kind: out.accounts[0]!.kind },
      { read: false, decidedBy: null, documentType: null, kind: 'study_fund_annual' },
    );
  });

  it('every answer is another document type: the account keeps the study fund kind and the step shows the last answer', async () => {
    const { read } = fakeReader({ 'reports.pdf': 'bank_account', 'tax-certificate.pdf': 'other', 'short-report.pdf': 'other' });
    const out = await resolveFetchedKinds(harel, GEMEL_ACCOUNT(), read);
    assert.deepEqual(out.docs.map((d) => d.kind), ['study_fund_annual', 'study_fund_annual', 'study_fund_annual']);
    assert.equal(out.accounts[0]!.read, false);
    assert.equal(out.accounts[0]!.documentType, 'other');
  });

  it('one account is read and another is not', async () => {
    const docs = [pdf('study_fund_annual', 'a.pdf', 'A'), pdf('study_fund_annual', 'b.pdf', 'B')];
    const { read } = fakeReader({ 'a.pdf': 'pension_provident', 'b.pdf': new Error('model down') });
    const out = await resolveFetchedKinds(harel, docs, read);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'study_fund_annual']);
    assert.deepEqual(out.accounts.map((a) => a.read), [true, false]);
  });

  it('a file with no account number is decided on its own', async () => {
    const docs = [pdf('study_fund_annual', 'x.pdf', null), pdf('study_fund_annual', 'y.pdf', null)];
    const { read, asked } = fakeReader({ 'x.pdf': 'pension_provident', 'y.pdf': 'study_fund' });
    const out = await resolveFetchedKinds(harel, docs, read);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'study_fund_annual']);
    assert.deepEqual(asked, ['x.pdf', 'y.pdf']);
    assert.equal(out.accounts.length, 2);
  });

  it('the input documents are not changed', async () => {
    const docs = GEMEL_ACCOUNT();
    await resolveFetchedKinds(harel, docs, fakeReader({ 'reports.pdf': 'pension_provident' }).read);
    assert.deepEqual(docs.map((d) => d.kind), ['study_fund_annual', 'study_fund_annual', 'study_fund_annual']);
  });

  it('an annual report client: the answer is mapped through the client\'s own catalog', async () => {
    const fetchTypeKey = (key: string): string => ({ pension_provident: 'ar_pension_provident', study_fund: 'ar_study_fund' })[key] ?? key;
    const { read } = fakeReader({ 'reports.pdf': 'ar_pension_provident' });
    const out = await resolveFetchedKinds(harel, GEMEL_ACCOUNT(), read, fetchTypeKey);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'pension_annual', 'pension_annual']);
  });
});

describe('kindOfReadType', () => {
  it('maps the two savings types to the Harel kinds and anything else to null', () => {
    assert.equal(kindOfReadType(harel, 'pension_provident'), 'pension_annual');
    assert.equal(kindOfReadType(harel, 'study_fund'), 'study_fund_annual');
    assert.equal(kindOfReadType(harel, 'other'), null);
    assert.equal(kindOfReadType(harel, null), null);
  });
});

describe('accountsNeedingRead', () => {
  it('a provider with no flagged kind needs no read', () => {
    const altshuler = getProviderSpec('altshuler_shaham');
    assert.deepEqual(accountsNeedingRead(altshuler, [pdf('study_fund_annual', 'a.pdf', '1')]), []);
  });

  it('groups the flagged documents by account, in download order', () => {
    const docs = [
      pdf('study_fund_annual', 'a1.pdf', 'A'),
      pdf('pension_annual', 'p.pdf', 'P'),
      pdf('study_fund_annual', 'b1.pdf', 'B'),
      pdf('study_fund_annual', 'a2.pdf', 'A'),
    ];
    assert.deepEqual(accountsNeedingRead(harel, docs), [
      { accountNumber: 'A', docIndexes: [0, 3] },
      { accountNumber: 'B', docIndexes: [2] },
    ]);
  });
});

describe('productReadDetail', () => {
  it('a pension-only delivery writes no step', async () => {
    const out = await resolveFetchedKinds(harel, [pdf('pension_annual', 'pension.pdf', '900')], fakeReader({}).read);
    assert.equal(productReadDetail('harel', 'דני', out.accounts), null);
  });

  it('a mixed delivery lists every account of the shared group, read or not', async () => {
    const docs = [
      pdf('pension_annual', 'pension.pdf', '900'),
      pdf('study_fund_annual', 'a.pdf', 'A'),
      pdf('study_fund_annual', 'b.pdf', 'B'),
    ];
    const out = await resolveFetchedKinds(harel, docs, fakeReader({ 'a.pdf': 'pension_provident' }).read);
    assert.deepEqual(productReadDetail('harel', 'דני', out.accounts), {
      clientName: 'דני',
      provider: 'harel',
      accounts: [
        {
          accountNumber: 'A',
          files: ['a.pdf'],
          decidedBy: 'a.pdf',
          documentType: 'pension_provident',
          kind: 'pension_annual',
          read: true,
          decidedFrom: 'model',
          title: null,
          item: null,
        },
        {
          accountNumber: 'B',
          files: ['b.pdf'],
          decidedBy: null,
          documentType: null,
          kind: 'study_fund_annual',
          read: false,
          decidedFrom: null,
          title: null,
          item: null,
        },
      ],
    });
  });

  // openspec `phoenix-provident-fund-kind`: the step says how each account was
  // decided and which list item the read named.
  it('an entry decided from the text, one decided by the model and one kept as before', async () => {
    const docs = [pdf('study_fund_annual', 'text.pdf', null), pdf('study_fund_annual', 'model.pdf', null), pdf('study_fund_annual', 'kept.pdf', null)];
    const { text } = fakeText({ 'text.pdf': GEMEL_INVEST_TEXT });
    const { read } = fakeReader({ 'model.pdf': { documentType: 'study_fund', matchedDocumentId: 'row-9' } });
    const out = await resolveFetchedKinds(phoenix, docs, read, undefined, text);
    const itemNames: Record<string, string> = { 'text.pdf': 'קופת גמל להשקעה בהפניקס', 'model.pdf': 'קרן השתלמות בהפניקס' };
    const detail = productReadDetail('phoenix', 'דני', out.accounts, (account) => itemNames[account.decidedBy ?? ''] ?? null);
    assert.deepEqual(detail!.accounts, [
      {
        accountNumber: null,
        files: ['text.pdf'],
        decidedBy: 'text.pdf',
        documentType: null,
        kind: 'pension_annual',
        read: true,
        decidedFrom: 'file_text',
        title: 'קופת גמל להשקעה',
        item: 'קופת גמל להשקעה בהפניקס',
      },
      {
        accountNumber: null,
        files: ['model.pdf'],
        decidedBy: 'model.pdf',
        documentType: 'study_fund',
        kind: 'study_fund_annual',
        read: true,
        decidedFrom: 'model',
        title: null,
        item: 'קרן השתלמות בהפניקס',
      },
      {
        accountNumber: null,
        files: ['kept.pdf'],
        decidedBy: null,
        documentType: null,
        kind: 'study_fund_annual',
        read: false,
        decidedFrom: null,
        title: null,
        item: null,
      },
    ]);
    // The id the model matched is used to find the item; the step carries the item's name, not the id.
    assert.equal('matchedDocumentId' in detail!.accounts[1]!, false);
  });
});

// Phoenix lists provident funds and study funds in one sector too, and a row
// carries no account number. Code decides the product first, from the title
// of the tax certificate in the text of the file; a model call reads only a
// file code could not decide (openspec `phoenix-provident-fund-kind`).
describe('resolveFetchedKinds — Phoenix: the text of the file decides first', () => {
  it('a study fund and a provident fund under the same report name: two kinds, and the model is never asked', async () => {
    const docs = [pdf('study_fund_annual', 'one.pdf', null), pdf('study_fund_annual', 'two.pdf', null)];
    const { text, asked: textAsked } = fakeText({ 'one.pdf': STUDY_TEXT, 'two.pdf': GEMEL_INVEST_TEXT });
    const { read, asked } = fakeReader({ 'one.pdf': 'pension_provident', 'two.pdf': 'study_fund' });
    const out = await resolveFetchedKinds(phoenix, docs, read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['study_fund_annual', 'pension_annual']);
    assert.deepEqual(textAsked, ['one.pdf', 'two.pdf']);
    assert.deepEqual(asked, []);
    assert.deepEqual(out.docs.map((d) => d.productRead), [
      { source: 'file_text', title: 'קרן השתלמות', matchedDocumentId: null },
      { source: 'file_text', title: 'קופת גמל להשקעה', matchedDocumentId: null },
    ]);
    assert.deepEqual(out.accounts.map((a) => [a.decidedFrom, a.title, a.read]), [
      ['file_text', 'קרן השתלמות', true],
      ['file_text', 'קופת גמל להשקעה', true],
    ]);
  });

  it('the word גמל outside the title does not make a study fund file a provident fund', async () => {
    const { text } = fakeText({ 'one.pdf': STUDY_TEXT });
    assert.match(STUDY_TEXT, /הפניקס פנסיה וגמל/);
    const out = await resolveFetchedKinds(phoenix, [pdf('study_fund_annual', 'one.pdf', null)], fakeReader({}).read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['study_fund_annual']);
  });

  it('two study funds stay two study funds', async () => {
    const docs = [pdf('study_fund_annual', 'one.pdf', null), pdf('study_fund_annual', 'two.pdf', null)];
    const { text } = fakeText({ 'one.pdf': STUDY_TEXT, 'two.pdf': STUDY_TEXT });
    const { read, asked } = fakeReader({});
    const out = await resolveFetchedKinds(phoenix, docs, read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['study_fund_annual', 'study_fund_annual']);
    assert.deepEqual(asked, []);
  });

  it('only a provident fund: nothing is handled as a study fund', async () => {
    const { text } = fakeText({ 'one.pdf': 'אישור מס עבור קופת גמל:' });
    const out = await resolveFetchedKinds(phoenix, [pdf('study_fund_annual', 'one.pdf', null)], fakeReader({}).read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual']);
  });

  it('a file of the pension sector is read by nobody', async () => {
    const { text, asked: textAsked } = fakeText({ 'pension.pdf': STUDY_TEXT });
    const { read, asked } = fakeReader({ 'pension.pdf': 'study_fund' });
    const out = await resolveFetchedKinds(phoenix, [pdf('pension_annual', 'pension.pdf', null)], read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual']);
    assert.deepEqual([textAsked, asked], [[], []]);
    assert.equal(out.docs[0]!.productRead, undefined);
    assert.deepEqual(out.accounts, []);
  });

  it('a file with no title line is read by the model', async () => {
    const { text } = fakeText({ 'one.pdf': 'דוח שנתי מקוצר לשנת 2025\nהפניקס פנסיה וגמל בע"מ' });
    const { read, asked } = fakeReader({ 'one.pdf': { documentType: 'pension_provident', matchedDocumentId: 'row-7' } });
    const out = await resolveFetchedKinds(phoenix, [pdf('study_fund_annual', 'one.pdf', null)], read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual']);
    assert.deepEqual(asked, ['one.pdf']);
    assert.deepEqual(out.docs[0]!.productRead, { source: 'model', title: null, matchedDocumentId: 'row-7' });
    assert.equal(out.accounts[0]!.decidedFrom, 'model');
  });

  it('a file whose text cannot be read is read by the model', async () => {
    const { text } = fakeText({ 'one.pdf': new Error('pdf text: the file is not a PDF') });
    const { read, asked } = fakeReader({ 'one.pdf': 'pension_provident' });
    const out = await resolveFetchedKinds(phoenix, [pdf('study_fund_annual', 'one.pdf', null)], read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual']);
    assert.deepEqual(asked, ['one.pdf']);
  });

  it('two titles that disagree: code gives no answer and the model reads the file', async () => {
    const { text } = fakeText({ 'one.pdf': `${STUDY_TEXT}\n${GEMEL_INVEST_TEXT}` });
    const { read, asked } = fakeReader({ 'one.pdf': 'study_fund' });
    const out = await resolveFetchedKinds(phoenix, [pdf('study_fund_annual', 'one.pdf', null)], read, undefined, text);
    assert.deepEqual(asked, ['one.pdf']);
    assert.equal(out.accounts[0]!.decidedFrom, 'model');
  });

  it('no title and the reading call fails: the file keeps the study fund kind and nothing throws', async () => {
    const { text } = fakeText({});
    const { read } = fakeReader({ 'one.pdf': new Error('model down') });
    const out = await resolveFetchedKinds(phoenix, [pdf('study_fund_annual', 'one.pdf', null)], read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['study_fund_annual']);
    assert.equal(out.docs[0]!.productRead, undefined);
    assert.deepEqual(
      { read: out.accounts[0]!.read, decidedFrom: out.accounts[0]!.decidedFrom, kind: out.accounts[0]!.kind },
      { read: false, decidedFrom: null, kind: 'study_fund_annual' },
    );
  });

  it('no title and the answer is another document type: the file keeps the study fund kind', async () => {
    const { text } = fakeText({});
    const { read } = fakeReader({ 'one.pdf': 'bank_account' });
    const out = await resolveFetchedKinds(phoenix, [pdf('study_fund_annual', 'one.pdf', null)], read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['study_fund_annual']);
    assert.equal(out.accounts[0]!.read, false);
  });

  it('one file is decided and another is not', async () => {
    const docs = [pdf('study_fund_annual', 'one.pdf', null), pdf('study_fund_annual', 'two.pdf', null)];
    const { text } = fakeText({ 'one.pdf': GEMEL_INVEST_TEXT });
    const { read, asked } = fakeReader({ 'two.pdf': new Error('model down') });
    const out = await resolveFetchedKinds(phoenix, docs, read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'study_fund_annual']);
    assert.deepEqual(asked, ['two.pdf']);
  });
});

// Harel gets the same code read. It gives an account number per file, and
// only one file of an account (the tax certificate) holds the title, so the
// title of one file decides the account — before any model call.
describe('resolveFetchedKinds — Harel: the title of one file decides the account', () => {
  const HAREL_CERTIFICATE = 'אישור מס עבור קופת גמל:\nאישור מס להצהרת הון:\nהראל קופת גמל  שם קופת הגמל:  167211295  מספר חשבון:';
  const HAREL_SHORT_REPORT = 'תאריך הדוח: 31/12/2025\nדוח שנתי בקופת הגמל הראל קופת גמל לשנת 2025\nא. תשלומים צפויים מקופת הגמל';
  const account = (filename: string, number = '167211295'): FetchedDocument => pdf('study_fund_annual', filename, number);

  it('the title in the first file decides the account, and only that file is read', async () => {
    const docs = [account('certificate.pdf'), account('short.pdf')];
    const { text, asked: textAsked } = fakeText({ 'certificate.pdf': HAREL_CERTIFICATE, 'short.pdf': HAREL_SHORT_REPORT });
    const { read, asked } = fakeReader({ 'certificate.pdf': 'study_fund', 'short.pdf': 'study_fund' });
    const out = await resolveFetchedKinds(harel, docs, read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'pension_annual']);
    assert.deepEqual(textAsked, ['certificate.pdf']);
    assert.deepEqual(asked, []);
  });

  it('the title in the second file decides the account, and the model is never asked', async () => {
    const docs = [account('short.pdf'), account('certificate.pdf')];
    const { text, asked: textAsked } = fakeText({ 'certificate.pdf': HAREL_CERTIFICATE, 'short.pdf': HAREL_SHORT_REPORT });
    const { read, asked } = fakeReader({ 'short.pdf': 'study_fund' });
    const out = await resolveFetchedKinds(harel, docs, read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'pension_annual']);
    assert.deepEqual(textAsked, ['short.pdf', 'certificate.pdf']);
    assert.deepEqual(asked, []);
    assert.deepEqual(
      { decidedBy: out.accounts[0]!.decidedBy, decidedFrom: out.accounts[0]!.decidedFrom, title: out.accounts[0]!.title },
      { decidedBy: 'certificate.pdf', decidedFrom: 'file_text', title: 'קופת גמל' },
    );
    // Every file of the account carries what the deciding file showed.
    assert.deepEqual(out.docs.map((d) => d.productRead?.title), ['קופת גמל', 'קופת גמל']);
  });

  it('no file of the account holds a title: the model reads file by file, as before', async () => {
    const docs = [account('short.pdf'), account('other.pdf')];
    const { text } = fakeText({ 'short.pdf': HAREL_SHORT_REPORT, 'other.pdf': HAREL_SHORT_REPORT });
    const { read, asked } = fakeReader({ 'short.pdf': 'other', 'other.pdf': 'pension_provident' });
    const out = await resolveFetchedKinds(harel, docs, read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'pension_annual']);
    assert.deepEqual(asked, ['short.pdf', 'other.pdf']);
    assert.equal(out.accounts[0]!.decidedFrom, 'model');
  });

  it('the item the model matched reaches every file of the account', async () => {
    const docs = [account('a.pdf'), account('b.pdf'), account('c.pdf')];
    const { read } = fakeReader({ 'a.pdf': { documentType: 'pension_provident', matchedDocumentId: 'row-gemel' } });
    const out = await resolveFetchedKinds(harel, docs, read, undefined, fakeText({}).text);
    assert.deepEqual(out.docs.map((d) => d.productRead), [
      { source: 'model', title: null, matchedDocumentId: 'row-gemel' },
      { source: 'model', title: null, matchedDocumentId: 'row-gemel' },
      { source: 'model', title: null, matchedDocumentId: 'row-gemel' },
    ]);
  });

  it('one account is decided from its text and another is kept as before', async () => {
    const docs = [account('certificate.pdf', 'A'), account('short.pdf', 'B')];
    const { text } = fakeText({ 'certificate.pdf': HAREL_CERTIFICATE, 'short.pdf': HAREL_SHORT_REPORT });
    const { read } = fakeReader({ 'short.pdf': new Error('model down') });
    const out = await resolveFetchedKinds(harel, docs, read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'study_fund_annual']);
    assert.deepEqual(out.accounts.map((a) => [a.accountNumber, a.decidedFrom]), [['A', 'file_text'], ['B', null]]);
  });

  it('with no text reader the account is read by the model only', async () => {
    const { read, asked } = fakeReader({ 'certificate.pdf': 'pension_provident' });
    const out = await resolveFetchedKinds(harel, [account('certificate.pdf')], read);
    assert.deepEqual(asked, ['certificate.pdf']);
    assert.equal(out.accounts[0]!.decidedFrom, 'model');
  });
});
