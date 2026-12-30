import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ClassifierAnswer, FetchedClassifier } from '../src/agents/declarationOfCapital/documentFetch/classifiers/types.js';
import { classifyFetchedFiles, kindOfProduct, type FetchedCutter } from '../src/agents/declarationOfCapital/documentFetch/classifyFetchedFiles.js';
import { classificationStepDetail, cutPartStepDetail } from '../src/agents/declarationOfCapital/documentFetch/fetchedClassificationDetail.js';
import { getProviderSpec, specForProfile } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import type { FetchedDocument } from '../src/agents/declarationOfCapital/documentFetch/types.js';

// The second stage of a download from a fund site (openspec `document-fetch`):
// the one driver every site shares. The rules of a site are replaced here by
// fakes, so each outcome is tested alone; the rules themselves are tested in
// tests/siteClassifiers.test.ts.

const harel = getProviderSpec('harel');
const altshuler = getProviderSpec('altshuler_shaham');

const pdf = (filename: string, kind: string, extra: Partial<FetchedDocument> = {}): FetchedDocument => ({
  buffer: Buffer.from(`%PDF-${filename}`),
  filename,
  contentType: 'application/pdf',
  title: 'דוח שנתי מקוצר',
  siteGroup: 'גמל והשתלמות',
  kind,
  ...extra,
});
const readPages = async (doc: FetchedDocument) => ({ texts: [`text of ${doc.filename}`], pageCount: 4 });
const neverCut: FetchedCutter = async () => {
  throw new Error('this file must not be cut');
};
const pagesText = (pages: readonly number[]): string => pages.join('_');
const answers =
  (...list: Partial<ClassifierAnswer>[]): FetchedClassifier =>
  () =>
    list.map((answer) => ({ marks: [], pages: [], ...answer }));
const withRules = (spec: typeof harel, classifyFiles: FetchedClassifier) => ({ documents: spec.documents, classifyFiles });

describe('classifyFetchedFiles', () => {
  it('a file whose kind from the download code is wrong gets the kind of its product', async () => {
    // The case of 2026-12-30: the download code wrote "study fund" for a provident fund report.
    const spec = withRules(harel, answers({ product: 'provident_fund', words: 'קופת הגמל', byTitle: true }));
    const { docs, files } = await classifyFetchedFiles(spec, [pdf('a.pdf', 'study_fund_annual')], readPages, neverCut, pagesText);
    assert.equal(docs.length, 1);
    assert.equal(docs[0]!.kind, 'pension_annual');
    assert.equal(docs[0]!.fundProduct, 'provident_fund');
    assert.deepEqual(docs[0]!.productRead, { product: 'provident_fund', title: 'קופת גמל' });
    assert.deepEqual(
      [files[0]!.outcome, files[0]!.product, files[0]!.kind, files[0]!.documentType, files[0]!.decidedFrom, files[0]!.pageCount],
      ['classified', 'provident_fund', 'pension_annual', 'pension_provident', 'own_marks', 4],
    );
    assert.deepEqual(files[0]!.partIndexes, [0]);
  });

  it('the rules are given the text and the account number, and nothing of the place', async () => {
    let seen: unknown = null;
    const spec = withRules(harel, (files) => {
      seen = files;
      return files.map(() => ({ marks: [], pages: [], noAnswer: 'no_mark' as const }));
    });
    await classifyFetchedFiles(spec, [pdf('a.pdf', 'study_fund_annual', { accountNumber: ' 71265130 ' })], readPages, neverCut, pagesText);
    assert.deepEqual(seen, [{ pages: ['text of a.pdf'], pageCount: 4, accountNumber: '71265130' }]);
  });

  it('a file decided by a mark that is no title carries no title words', async () => {
    const spec = withRules(harel, answers({ product: 'pension_fund', words: 'שם קרן הפנסיה' }));
    const { docs } = await classifyFetchedFiles(spec, [pdf('a.pdf', 'other')], readPages, neverCut, pagesText);
    assert.deepEqual(docs[0]!.productRead, { product: 'pension_fund', title: null });
    assert.equal(docs[0]!.kind, 'pension_annual');
  });

  it('managers insurance is its own kind, with no fund product', async () => {
    const spec = withRules(harel, answers({ product: 'managers_insurance', words: 'שם חברת הביטוח' }));
    const { docs, files } = await classifyFetchedFiles(spec, [pdf('a.pdf', 'pension_annual')], readPages, neverCut, pagesText);
    assert.equal(docs[0]!.kind, 'life_insurance_annual');
    assert.equal(docs[0]!.fundProduct, null);
    assert.equal(files[0]!.documentType, 'life_insurance_savings');
  });

  it('managers insurance for a list with no such type is left out', async () => {
    // The annual report agent has no managers insurance type: the provider is described without it.
    const narrowed = specForProfile(harel, { catalog: [], fetchTypeKey: (key: string) => key } as never);
    assert.equal(narrowed.documents.some((t) => t.key === 'life_insurance_annual'), false);
    const spec = withRules(narrowed as typeof harel, answers({ product: 'managers_insurance', words: 'שם חברת הביטוח' }));
    const { docs, files } = await classifyFetchedFiles(spec, [pdf('a.pdf', 'other')], readPages, neverCut, pagesText);
    assert.equal(docs.length, 0);
    assert.deepEqual([files[0]!.outcome, files[0]!.leftOut, files[0]!.product], ['left_out', 'not_a_list_document', 'managers_insurance']);
  });

  it('life insurance with no savings is left out, on every site', async () => {
    const spec = withRules(harel, answers({ product: 'life_insurance_no_savings', words: 'ללא מרכיב חיסכון' }));
    const { docs, files } = await classifyFetchedFiles(spec, [pdf('a.pdf', 'pension_annual')], readPages, neverCut, pagesText);
    assert.equal(docs.length, 0);
    assert.deepEqual([files[0]!.outcome, files[0]!.leftOut, files[0]!.kind], ['left_out', 'no_savings', null]);
    assert.deepEqual(files[0]!.partIndexes, []);
  });

  it('a file with no answer is not recognised: it keeps no kind and gives no document', async () => {
    const spec = withRules(harel, answers({ noAnswer: 'no_mark' }, { noAnswer: 'two_products' }, { product: 'study_fund', words: 'קרן השתלמות', byTitle: true }));
    const fetched = [pdf('a.pdf', 'study_fund_annual'), pdf('b.pdf', 'pension_annual'), pdf('c.pdf', 'other')];
    const { docs, files } = await classifyFetchedFiles(spec, fetched, readPages, neverCut, pagesText);
    assert.deepEqual(
      files.map((f) => [f.outcome, f.notRecognised, f.kind]),
      [
        ['not_recognised', 'no_mark', null],
        ['not_recognised', 'two_products', null],
        ['classified', null, 'study_fund_annual'],
      ],
    );
    // Only the recognised file goes on, and it knows its place in the download.
    assert.deepEqual(docs.map((d) => d.filename), ['c.pdf']);
    assert.deepEqual(files[2]!.partIndexes, [0]);
    assert.equal(files[2]!.fileIndex, 2);
  });

  it('a file answered with parts is cut into one file per product', async () => {
    const parts = [
      { product: 'study_fund' as const, pages: [1, 2, 5] },
      { product: 'provident_fund' as const, pages: [3, 4] },
    ];
    const spec = withRules(altshuler, answers({ parts }, { product: 'pension_fund', words: 'קרן הפנסיה', byTitle: true }));
    const cuts: number[][][] = [];
    const cut: FetchedCutter = async (_doc, pageLists) => {
      cuts.push(pageLists);
      return pageLists.map((pages) => Buffer.from(`part ${pages.join(',')}`));
    };
    const { docs, files } = await classifyFetchedFiles(spec, [pdf('gemel.pdf', 'pension_annual'), pdf('pension.pdf', 'study_fund_annual')], readPages, cut, pagesText);
    assert.deepEqual(cuts, [[[1, 2, 5], [3, 4]]]);
    assert.deepEqual(
      docs.map((d) => [d.filename, d.kind, d.fundProduct, d.cutFrom ?? null]),
      [
        ['gemel-p1_2_5.pdf', 'study_fund_annual', 'study_fund', { fileIndex: 0, pages: [1, 2, 5] }],
        ['gemel-p3_4.pdf', 'pension_annual', 'provident_fund', { fileIndex: 0, pages: [3, 4] }],
        ['pension.pdf', 'pension_annual', 'pension_fund', null],
      ],
    );
    assert.equal(docs[0]!.buffer.toString(), 'part 1,2,5');
    assert.deepEqual([files[0]!.outcome, files[0]!.partIndexes, files[0]!.product], ['cut', [0, 1], null]);
    assert.deepEqual([files[1]!.outcome, files[1]!.partIndexes], ['classified', [2]]);
  });

  it('a cut that throws, or gives another number of parts, makes the file not recognised and leaves no part', async () => {
    const parts = [
      { product: 'study_fund' as const, pages: [1] },
      { product: 'provident_fund' as const, pages: [2] },
    ];
    const spec = withRules(altshuler, answers({ parts }));
    for (const cut of [neverCut, (async () => [Buffer.from('one')]) as FetchedCutter]) {
      const { docs, files } = await classifyFetchedFiles(spec, [pdf('gemel.pdf', 'pension_annual')], readPages, cut, pagesText);
      assert.equal(docs.length, 0);
      assert.deepEqual([files[0]!.outcome, files[0]!.notRecognised, files[0]!.partIndexes], ['not_recognised', 'cut_failed', []]);
    }
  });

  it('rules that throw, or answer for another number of files, recognise nothing and throw nothing', async () => {
    const fetched = [pdf('a.pdf', 'study_fund_annual'), pdf('b.pdf', 'pension_annual')];
    const throwing = withRules(harel, () => {
      throw new Error('a bug in the rules');
    });
    const short = withRules(harel, answers({ product: 'study_fund' }));
    for (const spec of [throwing, short]) {
      const { docs, files } = await classifyFetchedFiles(spec, fetched, readPages, neverCut, pagesText);
      assert.equal(docs.length, 0);
      assert.deepEqual(files.map((f) => [f.outcome, f.notRecognised]), [
        ['not_recognised', 'no_text'],
        ['not_recognised', 'no_text'],
      ]);
    }
  });

  it('a file whose text cannot be read is given to the rules with no page', async () => {
    let seen: unknown = null;
    const spec = withRules(harel, (files) => {
      seen = files;
      return files.map(() => ({ marks: [], pages: [], noAnswer: 'no_text' as const }));
    });
    const { files } = await classifyFetchedFiles(
      spec,
      [pdf('a.pdf', 'pension_annual')],
      async () => {
        throw new Error('not a PDF');
      },
      neverCut,
      pagesText,
    );
    assert.deepEqual(seen, [{ pages: [], pageCount: null, accountNumber: null }]);
    assert.deepEqual([files[0]!.outcome, files[0]!.notRecognised, files[0]!.pageCount], ['not_recognised', 'no_text', null]);
  });

  it('a file decided by another file of its account names that file', async () => {
    const spec = withRules(harel, answers({ product: 'provident_fund', words: 'קופת גמל', byTitle: true, decidedByFile: 1 }, { product: 'provident_fund', words: 'קופת גמל', byTitle: true }));
    const { files, docs } = await classifyFetchedFiles(spec, [pdf('short.pdf', 'study_fund_annual'), pdf('certificate.pdf', 'study_fund_annual')], readPages, neverCut, pagesText);
    assert.deepEqual([files[0]!.decidedFrom, files[0]!.decidedBy], ['account', 'certificate.pdf']);
    assert.deepEqual([files[1]!.decidedFrom, files[1]!.decidedBy], ['own_marks', null]);
    // Both files carry the title words, so both go to the item the title names.
    assert.deepEqual(docs.map((d) => d.productRead?.title), ['קופת גמל', 'קופת גמל']);
  });

  it('the type of the client catalog is mapped by the profile of the agent', async () => {
    const spec = withRules(harel, answers({ product: 'study_fund', words: 'קרן השתלמות', byTitle: true }));
    const { files } = await classifyFetchedFiles(spec, [pdf('a.pdf', 'other')], readPages, neverCut, pagesText, (key) => `ar_${key}`);
    assert.equal(files[0]!.documentType, 'ar_study_fund');
  });

  it('the kind of each product', () => {
    assert.equal(kindOfProduct('study_fund'), 'study_fund_annual');
    for (const product of ['provident_fund', 'investment_provident_fund', 'pension_fund'] as const) assert.equal(kindOfProduct(product), 'pension_annual');
    assert.equal(kindOfProduct('managers_insurance'), 'life_insurance_annual');
    assert.equal(kindOfProduct('life_insurance_no_savings'), null);
  });
});

// The trace step of each file (openspec `document-fetch`, "The trace shows
// every downloaded file and what was decided for it").
describe('the detail of the step classify_fetched_file', () => {
  const MARKS = [
    { key: 'tax_certificate_title', words: 'אישור מס עבור', found: true, product: 'provident_fund' as const, observed: 'קופת גמל' },
    { key: 'pension_fund_line', words: 'שם קרן הפנסיה', found: false, product: null, observed: null },
  ];
  const classify = async (spec: ReturnType<typeof withRules>, fetched: FetchedDocument[], cut: FetchedCutter = neverCut) =>
    classifyFetchedFiles(spec, fetched, readPages, cut, pagesText);

  it('a file attached to an item: the marks as checks, the product, the place and the item', async () => {
    const spec = withRules(harel, answers({ marks: MARKS, product: 'provident_fund', words: 'קופת גמל', byTitle: true }));
    const { files, docs } = await classify(spec, [pdf('a.pdf', 'study_fund_annual')]);
    const detail = classificationStepDetail('harel', 'ישראל ישראלי', files[0]!, [docs[0]!], () => ({ name: 'הראל קופת גמל', created: false }));
    assert.deepEqual(detail, {
      clientName: 'ישראל ישראלי',
      provider: 'harel',
      filename: 'a.pdf',
      place: 'גמל והשתלמות',
      rowName: 'דוח שנתי מקוצר',
      result: true,
      reason: 'decided provident_fund by the words "קופת גמל"',
      pageCount: 4,
      pages: [],
      product: 'provident_fund',
      kind: 'pension_annual',
      documentType: 'pension_provident',
      decidedFrom: 'own_marks',
      decidedBy: null,
      outcome: 'classified',
      leftOut: null,
      notRecognised: null,
      cut: false,
      parts: [],
      item: 'הראל קופת גמל',
      created: false,
      checks: [
        { key: 'tax_certificate_title', passed: true, observed: 'קופת גמל', expected: 'אישור מס עבור', note: 'provident_fund' },
        { key: 'pension_fund_line', passed: false, observed: null, expected: 'שם קרן הפנסיה', note: null },
      ],
    });
    // A step with a `tool` key leaves the block of its file in the trace.
    assert.equal('tool' in detail, false);
  });

  it('a file that was not recognised: result false, every mark not found, no item', async () => {
    const marks = MARKS.map((m) => ({ ...m, found: false, product: null, observed: null }));
    const spec = withRules(harel, answers({ marks, noAnswer: 'no_mark' }));
    const { files } = await classify(spec, [pdf('a.pdf', 'study_fund_annual')]);
    const detail = classificationStepDetail('harel', null, files[0]!, [], () => null);
    assert.equal(detail.result, false);
    assert.equal(detail.outcome, 'not_recognised');
    assert.equal(detail.notRecognised, 'no_mark');
    assert.equal(detail.reason, 'not recognised: the file holds no mark of the rules of this site');
    assert.deepEqual([detail.product, detail.kind, detail.item], [null, null, null]);
    assert.deepEqual(detail.checks?.map((c) => c.passed), [false, false]);
  });

  it('a file that is left out says why', async () => {
    const spec = withRules(harel, answers({ product: 'life_insurance_no_savings', words: 'ללא מרכיב חיסכון' }));
    const { files } = await classify(spec, [pdf('a.pdf', 'pension_annual')]);
    const detail = classificationStepDetail('harel', null, files[0]!, [], () => null);
    assert.deepEqual([detail.result, detail.outcome, detail.leftOut, detail.item], [true, 'left_out', 'no_savings', null]);
    assert.match(detail.reason, /left out: life insurance with no savings/);
  });

  it('a file decided by its account names the file that decided', async () => {
    const spec = withRules(harel, answers({ product: 'provident_fund', words: 'קופת גמל', byTitle: true, decidedByFile: 1 }, { product: 'provident_fund', words: 'קופת גמל', byTitle: true }));
    const { files, docs } = await classify(spec, [pdf('short.pdf', 'study_fund_annual'), pdf('certificate.pdf', 'study_fund_annual')]);
    const detail = classificationStepDetail('harel', null, files[0]!, [docs[0]!], () => null);
    assert.deepEqual([detail.decidedFrom, detail.decidedBy], ['account', 'certificate.pdf']);
    assert.equal(detail.reason, 'decided provident_fund by another file of the same account');
  });

  it('a cut original lists its parts with their items, and each cut file names its original', async () => {
    const pages = [
      { page: 1, product: 'study_fund' as const, titleKind: 'annual_report' as const, title: 'קרן השתלמות' },
      { page: 2, product: 'provident_fund' as const, titleKind: 'annual_report' as const, title: 'קופת הגמל' },
      { page: 3, product: 'study_fund' as const, titleKind: 'tax_certificate' as const, title: 'קרן השתלמות' },
    ];
    const parts = [
      { product: 'study_fund' as const, pages: [1, 3] },
      { product: 'provident_fund' as const, pages: [2] },
    ];
    const spec = withRules(altshuler, answers({ marks: MARKS, pages, parts }));
    const cut: FetchedCutter = async (_doc, lists) => lists.map(() => Buffer.from('part'));
    const { files, docs } = await classify(spec, [pdf('gemel.pdf', 'pension_annual', { siteGroup: 'גמל' })], cut);
    const items = new Map([[docs[0]!, { name: 'קרן השתלמות — אלטשולר שחם', created: false }], [docs[1]!, { name: 'קופת גמל — אלטשולר שחם', created: true }]]);
    const itemOf = (doc: FetchedDocument) => items.get(doc) ?? null;

    const original = classificationStepDetail('altshuler_shaham', null, files[0]!, docs, itemOf);
    assert.deepEqual([original.result, original.outcome, original.cut, original.item, original.product], [true, 'cut', true, null, null]);
    assert.equal(original.reason, 'cut into 2 files, one per product, by the titles of its pages');
    assert.deepEqual(original.parts, [
      { product: 'study_fund', pages: [1, 3], filename: 'gemel-p1_3.pdf', item: 'קרן השתלמות — אלטשולר שחם', created: false },
      { product: 'provident_fund', pages: [2], filename: 'gemel-p2.pdf', item: 'קופת גמל — אלטשולר שחם', created: true },
    ]);
    assert.equal(original.pages.length, 3);

    const child = cutPartStepDetail('altshuler_shaham', null, files[0]!, docs[1]!, itemOf(docs[1]!));
    assert.deepEqual(
      [child.filename, child.result, child.decidedFrom, child.product, child.kind, child.item, child.created, child.cut],
      ['gemel-p2.pdf', true, 'cut', 'provident_fund', 'pension_annual', 'קופת גמל — אלטשולר שחם', true, false],
    );
    assert.deepEqual(child.cutFrom, { filename: 'gemel.pdf', pages: [2] });
    // The pages of the cut file only, and no checks: its original holds them.
    assert.deepEqual(child.pages.map((p) => p.page), [2]);
    assert.equal('checks' in child, false);
    assert.equal(child.place, 'גמל');
  });

  it('no value of a step holds a line of the file', async () => {
    // The rules answer with fixed mark words and product words only; the text of the file never enters the detail.
    const spec = withRules(harel, answers({ marks: MARKS, product: 'provident_fund', words: 'קופת גמל', byTitle: true }));
    const { files, docs } = await classify(spec, [pdf('a.pdf', 'study_fund_annual')]);
    const detail = JSON.stringify(classificationStepDetail('harel', null, files[0]!, [docs[0]!], () => null));
    assert.equal(detail.includes('text of a.pdf'), false);
  });
});
