import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  accountsNeedingRead,
  kindOfReadType,
  productReadDetail,
  resolveFetchedKinds,
  type FetchedProductReader,
} from '../src/agents/declarationOfCapital/documentFetch/fetchedKinds.js';
import { getProviderSpec } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import type { FetchedDocument } from '../src/agents/declarationOfCapital/documentFetch/types.js';

// Harel lists provident funds and study funds in one group ("גמל והשתלמות"),
// so the product of each account is read from its files before the delivery
// files them (openspec `harel-provident-fund-kind`).
const harel = getProviderSpec('harel');

const pdf = (kind: string, filename: string, accountNumber: string | null): FetchedDocument => ({
  buffer: Buffer.from('%PDF-'),
  filename,
  contentType: 'application/pdf',
  title: filename,
  kind,
  accountNumber,
});

/** A reader that answers from a file-name table and records which files it was asked about. */
function fakeReader(answers: Record<string, string | null | Error>): { read: FetchedProductReader; asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    read: async (doc) => {
      asked.push(doc.filename);
      const answer = answers[doc.filename] ?? null;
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
    const phoenix = getProviderSpec('phoenix');
    assert.deepEqual(accountsNeedingRead(phoenix, [pdf('study_fund_annual', 'a.pdf', '1')]), []);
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
        { accountNumber: 'A', files: ['a.pdf'], decidedBy: 'a.pdf', documentType: 'pension_provident', kind: 'pension_annual', read: true },
        { accountNumber: 'B', files: ['b.pdf'], decidedBy: null, documentType: null, kind: 'study_fund_annual', read: false },
      ],
    });
  });
});
