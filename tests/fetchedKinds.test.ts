import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  accountsNeedingRead,
  isLeftOut,
  kindOfReadType,
  productReadDetail,
  resolveFetchedKinds,
  type AccountProductRead,
  type FetchedProductAnswer,
  type FetchedProductReader,
  type FetchedTextReader,
} from '../src/agents/declarationOfCapital/documentFetch/fetchedKinds.js';
import { getProviderSpec, specForProfile } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import type { FetchedDocument, FetchedProductRead } from '../src/agents/declarationOfCapital/documentFetch/types.js';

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

/**
 * The fields the cases of the first two changes assert, of an account entry,
 * of the read a file carries and of an account of the trace step. The fields
 * added by openspec `pension-all-year-files` (the place on the site, the
 * product, the kind the runner gave, left out, a created item) have their own
 * cases at the end of this file.
 */
const core = ({ docIndexes: _i, fromKind: _f, place: _p, product: _pr, leftOut: _l, ...rest }: AccountProductRead) => rest;
const coreRead = (read: FetchedProductRead | null | undefined) => {
  if (!read) return read;
  const { product: _p, fromKind: _f, leftOut: _l, ...rest } = read;
  return rest;
};
const coreStep = <T extends { created: boolean; fromKind: string; place: string | null; product: string | null; leftOut: string | null }>({
  created: _c,
  fromKind: _f,
  place: _p,
  product: _pr,
  leftOut: _l,
  ...rest
}: T) => rest;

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
    assert.deepEqual(out.accounts.map(core), [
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
    const whole = productReadDetail('harel', 'דני', out.accounts)!;
    assert.deepEqual({ ...whole, accounts: whole.accounts.map(coreStep) }, {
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
    assert.deepEqual(detail!.accounts.map(coreStep), [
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
    assert.deepEqual(out.docs.map((d) => coreRead(d.productRead)), [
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

  // openspec `pension-all-year-files`: a file of the pension sector is read
  // too, by the rule of its own sector. The title rule of the "גמל והשתלמות"
  // sector is not applied to it, and no read can turn it into a study fund.
  it('a file of the pension sector: the title rule is not applied, and it never becomes a study fund', async () => {
    const { text, asked: textAsked } = fakeText({ 'pension.pdf': STUDY_TEXT });
    const { read, asked } = fakeReader({ 'pension.pdf': 'study_fund' });
    const out = await resolveFetchedKinds(phoenix, [pdf('pension_annual', 'pension.pdf', null)], read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual']);
    // Code gave no answer, so the model was asked; its answer is no product of the sector.
    assert.deepEqual([textAsked, asked], [['pension.pdf'], ['pension.pdf']]);
    assert.equal(out.docs[0]!.productRead, undefined);
    assert.deepEqual(
      { read: out.accounts[0]!.read, decidedFrom: out.accounts[0]!.decidedFrom, kind: out.accounts[0]!.kind },
      { read: false, decidedFrom: null, kind: 'pension_annual' },
    );
  });

  it('a file with no title line is read by the model', async () => {
    const { text } = fakeText({ 'one.pdf': 'דוח שנתי מקוצר לשנת 2025\nהפניקס פנסיה וגמל בע"מ' });
    const { read, asked } = fakeReader({ 'one.pdf': { documentType: 'pension_provident', matchedDocumentId: 'row-7' } });
    const out = await resolveFetchedKinds(phoenix, [pdf('study_fund_annual', 'one.pdf', null)], read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual']);
    assert.deepEqual(asked, ['one.pdf']);
    assert.deepEqual(coreRead(out.docs[0]!.productRead), { source: 'model', title: null, matchedDocumentId: 'row-7' });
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
    assert.deepEqual(out.docs.map((d) => coreRead(d.productRead)), [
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

// openspec `pension-all-year-files`. The product of a file whose place on the
// site does not say what it is, is read from the file: the Phoenix sector
// "חיים/פנסיה" (a pension fund, managers insurance or a risk policy under one
// report name) and every place nobody mapped (the kind `other`). Hand-written
// lines only, with the marks the real reports print.
const PENSION_FUND_TEXT = ['דוח שנתי לעמית בקרן הפנסיה לשנת 2025', 'שם קרן הפנסיה: הפניקס פנסיה מקיפה', 'אישור מס להצהרת הון:'].join('\n');
const MANAGERS_TEXT = ['דוח שנתי מקוצר לשנת 2025', 'שם חברת הביטוח: הפניקס חברה לביטוח', 'שם המבוטח: ישראל ישראלי', 'אישור מס להצהרת הון:'].join('\n');
const RISK_TEXT = ['אישור מס על תשלום פרמיה לשנת 2025', 'שם חברת הביטוח: הפניקס חברה לביטוח', 'ביטוח חיים למקרה מוות, ללא מרכיב חיסכון'].join('\n');
/** The words of every line in the opposite order, as the files of the Phoenix pension sector come. */
const wordsReversed = (text: string): string =>
  text
    .split('\n')
    .map((line) => line.split(' ').reverse().join(' '))
    .join('\n');

describe('resolveFetchedKinds — Phoenix: a file of the pension sector is read from the file', () => {
  const sector = (filename: string): FetchedDocument => ({ ...pdf('pension_annual', filename, null), siteGroup: 'חיים/פנסיה' });

  it('a pension fund and managers insurance under one report name: each on its own kind, with no model call', async () => {
    const docs = [sector('pension.pdf'), sector('managers.pdf')];
    const { text } = fakeText({ 'pension.pdf': PENSION_FUND_TEXT, 'managers.pdf': MANAGERS_TEXT });
    const { read, asked } = fakeReader({});
    const out = await resolveFetchedKinds(phoenix, docs, read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'life_insurance_annual']);
    assert.deepEqual(asked, []);
    assert.deepEqual(out.docs.map((d) => [d.productRead?.product, d.productRead?.fromKind, d.productRead?.leftOut]), [
      ['pension_fund', 'pension_annual', null],
      ['managers_insurance', 'pension_annual', null],
    ]);
    assert.deepEqual(out.docs.map(isLeftOut), [false, false]);
  });

  it('the same two files with the words of every line in the opposite order', async () => {
    const docs = [sector('pension.pdf'), sector('managers.pdf')];
    const { text } = fakeText({ 'pension.pdf': wordsReversed(PENSION_FUND_TEXT), 'managers.pdf': wordsReversed(MANAGERS_TEXT) });
    const out = await resolveFetchedKinds(phoenix, docs, fakeReader({}).read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'life_insurance_annual']);
  });

  it('life insurance with no savings is left out, with the reason, and no model call', async () => {
    const { text } = fakeText({ 'risk.pdf': RISK_TEXT });
    const { read, asked } = fakeReader({ 'risk.pdf': 'pension_provident' });
    const out = await resolveFetchedKinds(phoenix, [sector('risk.pdf')], read, undefined, text);
    assert.deepEqual(asked, []);
    assert.equal(isLeftOut(out.docs[0]!), true);
    assert.equal(out.docs[0]!.productRead?.leftOut, 'no_savings');
    assert.deepEqual(
      { leftOut: out.accounts[0]!.leftOut, product: out.accounts[0]!.product, place: out.accounts[0]!.place, title: out.accounts[0]!.title },
      { leftOut: 'no_savings', product: 'life_insurance_no_savings', place: 'חיים/פנסיה', title: 'ללא מרכיב חיסכון' },
    );
  });

  it('marks of a pension fund and of an insurance company together: code gives no answer, the model decides', async () => {
    const { text } = fakeText({ 'both.pdf': `${PENSION_FUND_TEXT}\nשם חברת הביטוח: הפניקס חברה לביטוח` });
    const { read, asked } = fakeReader({ 'both.pdf': 'life_insurance_savings' });
    const out = await resolveFetchedKinds(phoenix, [sector('both.pdf')], read, undefined, text);
    assert.deepEqual(asked, ['both.pdf']);
    assert.deepEqual(out.docs.map((d) => d.kind), ['life_insurance_annual']);
    assert.equal(out.accounts[0]!.decidedFrom, 'model');
  });

  it('no mark and no answer of the model: the file stays a pension fund file, and is not left out', async () => {
    const { text } = fakeText({ 'plain.pdf': 'דוח מקוצר לשנת 2025' });
    const { read } = fakeReader({ 'plain.pdf': new Error('model down') });
    const out = await resolveFetchedKinds(phoenix, [sector('plain.pdf')], read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual']);
    assert.equal(isLeftOut(out.docs[0]!), false);
  });

  it('a client of an agent type with no managers insurance type: the sector is not read at all', async () => {
    // The annual report agent: its catalog has no life_insurance_savings type.
    const annual = specForProfile(phoenix, { catalog: [{ key: 'ar_pension_provident' }, { key: 'ar_study_fund' }], fetchTypeKey: (key) => `ar_${key}` });
    const docs = [sector('pension.pdf'), sector('managers.pdf'), sector('risk.pdf')];
    const { text, asked: textAsked } = fakeText({ 'pension.pdf': PENSION_FUND_TEXT, 'managers.pdf': MANAGERS_TEXT, 'risk.pdf': RISK_TEXT });
    const { read, asked } = fakeReader({});
    const out = await resolveFetchedKinds(annual, docs, read, (key) => `ar_${key}`, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual', 'pension_annual', 'pension_annual']);
    assert.deepEqual([textAsked, asked], [[], []]);
    assert.deepEqual(out.docs.map(isLeftOut), [false, false, false]);
    assert.equal(annual.documents.some((t) => t.key === 'life_insurance_annual'), false);
  });
});

describe('resolveFetchedKinds — a file of a place nobody mapped (the kind "other")', () => {
  const other = (filename: string, accountNumber: string | null = null): FetchedDocument => ({
    ...pdf('other', filename, accountNumber),
    siteGroup: 'פוליסות חיים',
  });

  it('the text of the file names the product: managers insurance, a pension fund, a study fund', async () => {
    const docs = [other('managers.pdf'), other('pension.pdf'), other('study.pdf')];
    const { text } = fakeText({ 'managers.pdf': MANAGERS_TEXT, 'pension.pdf': PENSION_FUND_TEXT, 'study.pdf': STUDY_TEXT });
    const { read, asked } = fakeReader({});
    const out = await resolveFetchedKinds(harel, docs, read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['life_insurance_annual', 'pension_annual', 'study_fund_annual']);
    assert.deepEqual(asked, []);
    assert.deepEqual(out.docs.map((d) => d.productRead?.fromKind), ['other', 'other', 'other']);
    assert.deepEqual(out.accounts.map((a) => a.place), ['פוליסות חיים', 'פוליסות חיים', 'פוליסות חיים']);
  });

  it('life insurance with no savings is left out by code', async () => {
    const { text } = fakeText({ 'risk.pdf': RISK_TEXT });
    const out = await resolveFetchedKinds(harel, [other('risk.pdf')], fakeReader({}).read, undefined, text);
    assert.equal(out.docs[0]!.productRead?.leftOut, 'no_savings');
    assert.equal(out.docs[0]!.kind, 'other');
  });

  it('no mark in the text: the model decides the product', async () => {
    const { text } = fakeText({ 'plain.pdf': 'דוח תקופתי מקוצר' });
    const { read, asked } = fakeReader({ 'plain.pdf': 'life_insurance_savings' });
    const out = await resolveFetchedKinds(harel, [other('plain.pdf')], read, undefined, text);
    assert.deepEqual(asked, ['plain.pdf']);
    assert.deepEqual(out.docs.map((d) => d.kind), ['life_insurance_annual']);
  });

  it('the model names no product of the site: the file is left out as no document of the list', async () => {
    const { text } = fakeText({ 'letter.pdf': 'מכתב ללקוח' });
    const out = await resolveFetchedKinds(harel, [other('letter.pdf')], fakeReader({ 'letter.pdf': 'bank_account' }).read, undefined, text);
    assert.equal(out.docs[0]!.productRead?.leftOut, 'not_a_list_document');
    assert.equal(isLeftOut(out.docs[0]!), true);
    assert.equal(out.accounts[0]!.documentType, 'bank_account');
  });

  it('no text and no answer of the model: the file is left out as one that could not be read', async () => {
    const { text } = fakeText({ 'scan.pdf': new Error('no text') });
    const out = await resolveFetchedKinds(harel, [other('scan.pdf')], fakeReader({ 'scan.pdf': new Error('model down') }).read, undefined, text);
    assert.equal(out.docs[0]!.productRead?.leftOut, 'could_not_be_read');
    assert.equal(out.accounts[0]!.leftOut, 'could_not_be_read');
  });

  it('a site with no managers insurance type: a managers insurance file gets no code answer', async () => {
    // Meitav is no insurance company: its description has no managers insurance type.
    const meitav = getProviderSpec('meitav');
    const { text } = fakeText({ 'managers.pdf': MANAGERS_TEXT });
    const { read, asked } = fakeReader({ 'managers.pdf': 'life_insurance_savings' });
    const out = await resolveFetchedKinds(meitav, [{ ...pdf('other', 'managers.pdf', null), siteGroup: 'כרטיס חדש' }], read, undefined, text);
    assert.deepEqual(asked, ['managers.pdf']);
    assert.equal(out.docs[0]!.productRead?.leftOut, 'not_a_list_document');
  });

  it('for the annual report agent a file decided as managers insurance is left out', async () => {
    const annual = specForProfile(harel, { catalog: [{ key: 'ar_pension_provident' }, { key: 'ar_study_fund' }], fetchTypeKey: (key) => `ar_${key}` });
    const { text } = fakeText({ 'managers.pdf': MANAGERS_TEXT });
    const { read } = fakeReader({ 'managers.pdf': 'other' });
    const out = await resolveFetchedKinds(annual, [other('managers.pdf')], read, (key) => `ar_${key}`, text);
    assert.equal(isLeftOut(out.docs[0]!), true);
  });

  it('two files of one account number share the decision, with one read', async () => {
    const docs = [other('short.pdf', '7741203'), other('certificate.pdf', '7741203')];
    const { text, asked: textAsked } = fakeText({ 'short.pdf': 'דוח תקופתי מקוצר', 'certificate.pdf': MANAGERS_TEXT });
    const { read, asked } = fakeReader({});
    const out = await resolveFetchedKinds(harel, docs, read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['life_insurance_annual', 'life_insurance_annual']);
    // The whole account is tried in code before any model call.
    assert.deepEqual([textAsked, asked], [['short.pdf', 'certificate.pdf'], []]);
    assert.equal(out.accounts.length, 1);
    assert.equal(out.accounts[0]!.decidedBy, 'certificate.pdf');
  });

  it('two files of one account that is no document of the list are both left out', async () => {
    const docs = [other('a.pdf', '6630918'), other('b.pdf', '6630918')];
    const { text } = fakeText({ 'a.pdf': 'מכתב', 'b.pdf': RISK_TEXT });
    const out = await resolveFetchedKinds(harel, docs, fakeReader({}).read, undefined, text);
    assert.deepEqual(out.docs.map(isLeftOut), [true, true]);
  });

  it('a Phoenix provident fund file of the "גמל והשתלמות" sector is read once only', async () => {
    // The title rule turns it into the pension / provident kind; the read of the pension sector must not run on it again.
    const { text, asked: textAsked } = fakeText({ 'gemel.pdf': GEMEL_INVEST_TEXT });
    const { read, asked } = fakeReader({ 'gemel.pdf': 'life_insurance_savings' });
    const out = await resolveFetchedKinds(phoenix, [{ ...pdf('study_fund_annual', 'gemel.pdf', null), siteGroup: 'גמל והשתלמות' }], read, undefined, text);
    assert.deepEqual(out.docs.map((d) => d.kind), ['pension_annual']);
    assert.deepEqual([textAsked, asked], [['gemel.pdf'], []]);
    assert.equal(out.accounts.length, 1);
    assert.equal(out.docs[0]!.productRead?.fromKind, 'study_fund_annual');
  });

  it('an account number of an unmapped place never joins a fund account with the same number', () => {
    const docs = [pdf('study_fund_annual', 'fund.pdf', '555'), other('policy.pdf', '555'), other('policy-2.pdf', '555')];
    assert.deepEqual(accountsNeedingRead(harel, docs), [
      { accountNumber: '555', docIndexes: [0] },
      { accountNumber: '555', docIndexes: [1, 2] },
    ]);
  });
});

describe('productReadDetail — every file that was read, with its place and what happened to it', () => {
  it('a decided file, a file whose item this delivery creates, and a file left out', async () => {
    const docs = [
      { ...pdf('other', 'pension.pdf', null), siteGroup: 'פוליסות חיים' },
      { ...pdf('other', 'managers.pdf', null), siteGroup: 'פוליסות חיים' },
      { ...pdf('other', 'risk.pdf', null), siteGroup: 'פוליסות חיים' },
    ];
    const { text } = fakeText({ 'pension.pdf': PENSION_FUND_TEXT, 'managers.pdf': MANAGERS_TEXT, 'risk.pdf': RISK_TEXT });
    const out = await resolveFetchedKinds(harel, docs, fakeReader({}).read, undefined, text);
    const asked: string[] = [];
    const detail = productReadDetail('harel', 'דני', out.accounts, (account) => {
      asked.push(account.files[0]!);
      return account.kind === 'pension_annual' ? 'קרן פנסיה — הראל' : { name: 'ביטוח מנהלים — הראל', created: true };
    })!;
    assert.deepEqual(
      detail.accounts.map((a) => ({ place: a.place, product: a.product, decidedFrom: a.decidedFrom, title: a.title, kind: a.kind, leftOut: a.leftOut, item: a.item, created: a.created })),
      [
        { place: 'פוליסות חיים', product: 'pension_fund', decidedFrom: 'file_text', title: 'שם קרן הפנסיה', kind: 'pension_annual', leftOut: null, item: 'קרן פנסיה — הראל', created: false },
        {
          place: 'פוליסות חיים',
          product: 'managers_insurance',
          decidedFrom: 'file_text',
          title: 'שם חברת הביטוח + אישור מס להצהרת הון',
          kind: 'life_insurance_annual',
          leftOut: null,
          item: 'ביטוח מנהלים — הראל',
          created: true,
        },
        { place: 'פוליסות חיים', product: 'life_insurance_no_savings', decidedFrom: 'file_text', title: 'ללא מרכיב חיסכון', kind: 'other', leftOut: 'no_savings', item: null, created: false },
      ],
    );
    // The list item is not looked for, for a file that is left out.
    assert.deepEqual(asked, ['pension.pdf', 'managers.pdf']);
    // No line of a file, and no index into the download.
    assert.equal(JSON.stringify(detail).includes('ישראל ישראלי'), false);
    assert.equal('docIndexes' in detail.accounts[0]!, false);
  });
});
