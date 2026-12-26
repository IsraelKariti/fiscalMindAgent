import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cutFetchedByFund,
  fileSplitDetail,
  fileSplitIsWarning,
  readFetchedFunds,
  readUntitledByModel,
  type FetchedCutter,
  type FetchedPagesReader,
} from '../src/agents/declarationOfCapital/documentFetch/fundParts.js';
import { fundPartTargetRow, modelNamedFundRow, planFundPartRows } from '../src/agents/declarationOfCapital/documentFetch/fetchedRows.js';
import { fundProductOfItemName, type FundProduct } from '../src/agents/declarationOfCapital/documentFetch/fundProduct.js';
import { altshulerItemProduct, getProviderSpec } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import type { FetchedDocument } from '../src/agents/declarationOfCapital/documentFetch/types.js';
import { pageRunsText } from '../src/agents/declarationOfCapital/pageRuns.js';
import type { ClientDocumentRow, DocumentStatus } from '../src/db/types.js';

// The fund parts of an Altshuler Shaham download (openspec
// `altshuler-file-split-by-fund`): each file is read page by page, a file of
// several fund products is cut into one part per product, and each part is
// filed under the list item of its own product.
const altshuler = getProviderSpec('altshuler_shaham');

const STUDY_ANNUAL = 'דוח שנתי לעמית בקרן השתלמות "אלטשולר שחם השתלמות" לשנת 2025';
const INVEST_ANNUAL = 'דוח שנתי לעמית בקופת הגמל להשקעה "אלטשולר שחם חיסכון פלוס" לשנת 2025';
const PROVIDENT_ANNUAL = 'דוח שנתי לעמית בקופת הגמל "אלטשולר שחם גמל" לשנת 2025';
const PENSION_ANNUAL = 'דוח שנתי לעמית בקרן הפנסיה החדשה "אלטשולר שחם פנסיה מקיפה" לשנת 2025';
const GEMEL_PAGES = [
  STUDY_ANNUAL,
  STUDY_ANNUAL,
  INVEST_ANNUAL,
  PROVIDENT_ANNUAL,
  'אישור מס עבור קרן השתלמות',
  'אישור מס עבור קופת גמל להשקעה',
  'אישור מס עבור קופת גמל',
];
const PENSION_PAGES = [PENSION_ANNUAL, 'המשך פירוט ההפקדות', 'אישור מס עבור קרן פנסיה חדשה'];

const REPORT = 'דוח שנתי מקוצר ואישורי מס.pdf';
const file = (kind: string): FetchedDocument => ({ buffer: Buffer.from(`%PDF-${kind}`), filename: REPORT, contentType: 'application/pdf', kind });
const GEMEL_FILE = (): FetchedDocument => file('study_fund_annual');
const PENSION_FILE = (): FetchedDocument => file('pension_annual');

/** A page reader that answers the given pages per file kind, and counts its calls. */
const pagesReader = (byKind: Record<string, string[] | Error>): FetchedPagesReader => {
  return async (doc) => {
    const pages = byKind[doc.kind ?? ''];
    if (!pages || pages instanceof Error) throw pages ?? new Error('no text');
    return { texts: pages, pageCount: pages.length };
  };
};
/** A cutter that answers one marker buffer per page list. */
const cutter: FetchedCutter = async (_doc, pageLists) => pageLists.map((pages) => Buffer.from(`cut:${pages.join(',')}`));
const runs = (pages: readonly number[]): string => pageRunsText(pages, '_');

const deliveryOf = async (docs: FetchedDocument[], byKind: Record<string, string[] | Error>, cut: FetchedCutter = cutter) =>
  cutFetchedByFund(docs, await readFetchedFunds(docs, pagesReader(byKind)), cut, runs);

describe('readFetchedFunds + cutFetchedByFund', () => {
  it('the download of 2026-12-25: the "גמל" file gives three parts, the pension file one uncut part', async () => {
    const delivery = await deliveryOf([PENSION_FILE(), GEMEL_FILE()], { pension_annual: PENSION_PAGES, study_fund_annual: GEMEL_PAGES });
    assert.deepEqual(
      delivery.parts.map((p) => [p.fundProduct, p.kind, p.cutFrom?.pages ?? null, p.filename]),
      [
        ['pension_fund', 'pension_annual', null, REPORT],
        ['study_fund', 'study_fund_annual', [1, 2, 5], 'דוח שנתי מקוצר ואישורי מס-p1-2_5.pdf'],
        ['investment_provident_fund', 'pension_annual', [3, 6], 'דוח שנתי מקוצר ואישורי מס-p3_6.pdf'],
        ['provident_fund', 'pension_annual', [4, 7], 'דוח שנתי מקוצר ואישורי מס-p4_7.pdf'],
      ],
    );
    assert.deepEqual(
      delivery.files.map((f) => [f.fileIndex, f.outcome, f.pageCount, f.partIndexes]),
      [
        [0, 'one_product', 3, [0]],
        [1, 'cut', 7, [1, 2, 3]],
      ],
    );
    // Each part holds the bytes the cutter gave for its page list; the uncut file keeps its own.
    assert.equal(delivery.parts[1]!.buffer.toString(), 'cut:1,2,5');
    assert.equal(delivery.parts[0]!.buffer.toString(), '%PDF-pension_annual');
    assert.equal(delivery.parts[1]!.cutFrom?.fileIndex, 1);
  });

  it('a file with no title, or whose text cannot be read, stays whole and is marked for the model read', async () => {
    const delivery = await deliveryOf([PENSION_FILE(), GEMEL_FILE()], { pension_annual: ['סריקה'], study_fund_annual: new Error('no text layer') });
    assert.deepEqual(
      delivery.files.map((f) => f.outcome),
      ['no_title', 'no_title'],
    );
    assert.deepEqual(
      delivery.parts.map((p) => [p.fundProduct ?? null, p.kind, p.cutFrom ?? null]),
      [
        [null, 'pension_annual', null],
        [null, 'study_fund_annual', null],
      ],
    );
  });

  // openspec `pension-all-year-files`: every tab the page shows is walked, also
  // one nobody has seen (the kind `other`). Its file is read by its content
  // like the files of the two known tabs: the tab decides nothing.
  it('a file of a third tab is read by its content: cut by fund, or one part with its product', async () => {
    const delivery = await deliveryOf([file('other')], { other: GEMEL_PAGES });
    assert.deepEqual(
      delivery.parts.map((p) => [p.fundProduct, p.cutFrom?.pages ?? null]),
      [
        ['study_fund', [1, 2, 5]],
        ['investment_provident_fund', [3, 6]],
        ['provident_fund', [4, 7]],
      ],
    );
    assert.deepEqual(delivery.files.map((f) => f.outcome), ['cut']);
    const pension = await deliveryOf([file('other')], { other: PENSION_PAGES });
    assert.deepEqual(pension.parts.map((p) => [p.fundProduct, p.kind]), [['pension_fund', 'pension_annual']]);
    assert.deepEqual(pension.files.map((f) => f.outcome), ['one_product']);
  });

  it('two files of one tab (two pension funds), each with its own bytes: two parts, each read on its own', async () => {
    const second: FetchedDocument = { ...PENSION_FILE(), buffer: Buffer.from('%PDF-second fund') };
    const delivery = await deliveryOf([PENSION_FILE(), second], { pension_annual: PENSION_PAGES });
    assert.deepEqual(delivery.parts.map((p) => p.fundProduct), ['pension_fund', 'pension_fund']);
    assert.deepEqual(delivery.files.map((f) => [f.fileIndex, f.outcome, f.partIndexes]), [
      [0, 'one_product', [0]],
      [1, 'one_product', [1]],
    ]);
  });

  it('a file of a third tab with no title stays whole, with the kind `other`', async () => {
    const delivery = await deliveryOf([file('other')], { other: ['מכתב ללקוח'] });
    assert.deepEqual(delivery.files.map((f) => f.outcome), ['no_title']);
    assert.deepEqual(delivery.parts.map((p) => [p.fundProduct ?? null, p.kind]), [[null, 'other']]);
    // Its label names no product, and neither does the confirmation of a delivery that holds another file.
    assert.equal(altshuler.delivery.fileLabel(delivery.parts[0]!, 2025), 'דוח שנתי ואישורי מס — אלטשולר שחם 2025');
    const withPension: FetchedDocument[] = [{ ...PENSION_FILE(), fundProduct: 'pension_fund' }, delivery.parts[0]!];
    assert.doesNotMatch(altshuler.delivery.waConfirmation(withPension, false), /השתלמות|גמל/);
    assert.match(altshuler.delivery.waConfirmation(withPension, false), /קרן הפנסיה/);
  });

  it('a page with titles of two products: the file is never cut', async () => {
    const pages = [STUDY_ANNUAL, 'אישור מס עבור קרן השתלמות\nאישור מס עבור קופת גמל'];
    const delivery = await deliveryOf([GEMEL_FILE()], { study_fund_annual: pages });
    assert.equal(delivery.files[0]!.outcome, 'two_products_on_a_page');
    assert.equal(delivery.parts.length, 1);
    assert.equal(delivery.parts[0]!.fundProduct ?? null, null);
  });

  it('a file longer than the read is never cut', async () => {
    const reader: FetchedPagesReader = async () => ({ texts: GEMEL_PAGES, pageCount: 60 });
    const docs = [GEMEL_FILE()];
    const delivery = await cutFetchedByFund(docs, await readFetchedFunds(docs, reader), cutter, runs);
    assert.equal(delivery.files[0]!.outcome, 'too_many_pages');
    assert.equal(delivery.parts.length, 1);
  });

  it('a cut that fails leaves its file whole, with the kind the runner gave', async () => {
    const failing: FetchedCutter = async () => {
      throw new Error('pdf library failed');
    };
    const delivery = await deliveryOf([GEMEL_FILE()], { study_fund_annual: GEMEL_PAGES }, failing);
    assert.equal(delivery.files[0]!.outcome, 'cut_failed');
    assert.deepEqual(
      delivery.parts.map((p) => [p.fundProduct ?? null, p.kind, p.filename]),
      [[null, 'study_fund_annual', REPORT]],
    );
  });
});

describe('readUntitledByModel', () => {
  it('no model call for a file code could read; one call for a file with no title', async () => {
    const delivery = await deliveryOf([PENSION_FILE(), GEMEL_FILE()], { pension_annual: ['סריקה'], study_fund_annual: GEMEL_PAGES });
    const asked: string[] = [];
    await readUntitledByModel(delivery, async (doc) => {
      asked.push(doc.kind ?? '');
      return { documentType: 'pension_provident', matchedDocumentId: 'row-9' };
    });
    assert.deepEqual(asked, ['pension_annual']);
    assert.deepEqual(delivery.files[0]!.modelRead, { documentType: 'pension_provident', matchedDocumentId: 'row-9' });
    assert.deepEqual(delivery.parts[0]!.productRead, { source: 'model', title: null, matchedDocumentId: 'row-9' });
    assert.equal(delivery.files[1]!.modelRead, null);
  });

  it('a failed model read is no answer, and nothing throws', async () => {
    const delivery = await deliveryOf([GEMEL_FILE()], { study_fund_annual: ['סריקה'] });
    await readUntitledByModel(delivery, async () => {
      throw new Error('provider outage');
    });
    assert.equal(delivery.files[0]!.modelRead, null);
    assert.equal(delivery.parts[0]!.productRead ?? null, null);
  });
});

let seq = 0;
const row = (name: string, typeKey: string | null, status: DocumentStatus = 'pending'): ClientDocumentRow => ({
  id: `row-${++seq}`,
  client_id: 'c1',
  name,
  description: null,
  status,
  type_key: typeKey,
  paper_key: null,
  verification: null,
  resolution_evidence: null,
  replaced_by: null,
  created_at: new Date(),
  updated_at: new Date(),
});
const STUDY_ITEM = () => row('קרן השתלמות באלטשולר שחם', 'study_fund');
const PROVIDENT_ITEM = () => row('קופת גמל באלטשולר שחם', 'pension_provident');
const PENSION_ITEM = () => row('אישור מס להצהרת הון — קרן פנסיה אלטשולר שחם ליום 31.12.2025', 'pension_provident');
const GENERAL_ITEM = () => row('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — אלטשולר שחם', 'pension_provident');
const part = (fundProduct: FundProduct): FetchedDocument => ({ ...file(fundProduct === 'study_fund' ? 'study_fund_annual' : 'pension_annual'), fundProduct });
const target = (p: FetchedDocument, all: FetchedDocument[], rows: ClientDocumentRow[]): string | null =>
  fundPartTargetRow(p, all, rows, altshulerItemProduct)?.id ?? null;

describe('fundPartTargetRow', () => {
  it('the download of 2026-12-25: every part goes to the item of its own product', () => {
    const [study, provident, pension] = [STUDY_ITEM(), PROVIDENT_ITEM(), PENSION_ITEM()];
    const rows = [study, provident, pension];
    const all = [part('pension_fund'), part('study_fund'), part('investment_provident_fund'), part('provident_fund')];
    assert.equal(target(all[0]!, all, rows), pension.id);
    assert.equal(target(all[1]!, all, rows), study.id);
    assert.equal(target(all[3]!, all, rows), provident.id);
    // The investment provident fund is not on the list: no item, and never the "קופת גמל" item.
    assert.equal(target(all[2]!, all, rows), null);
  });

  it('the provident fund item stands before the pension fund item: the pension file still goes to the pension item', () => {
    const [provident, pension] = [PROVIDENT_ITEM(), PENSION_ITEM()];
    const all = [part('pension_fund')];
    assert.equal(target(all[0]!, all, [provident, pension]), pension.id);
  });

  it('a pension part never goes to a provident fund item', () => {
    const all = [part('pension_fund')];
    assert.equal(target(all[0]!, all, [PROVIDENT_ITEM()]), null);
  });

  it('the client called an investment provident fund a provident fund: the only provident part takes that item', () => {
    const provident = PROVIDENT_ITEM();
    const all = [part('investment_provident_fund')];
    assert.equal(target(all[0]!, all, [provident]), provident.id);
  });

  it('a study fund part goes only to a study fund item', () => {
    const all = [part('study_fund')];
    assert.equal(target(all[0]!, all, [PROVIDENT_ITEM(), PENSION_ITEM(), GENERAL_ITEM()]), null);
  });

  it('a general item takes a pension part and a provident part when no item names the product', () => {
    const general = GENERAL_ITEM();
    const all = [part('pension_fund'), part('provident_fund')];
    assert.equal(target(all[0]!, all, [general]), general.id);
    assert.equal(target(all[1]!, all, [general]), general.id);
  });

  it('an item that names the product wins over a general item', () => {
    const [general, pension] = [GENERAL_ITEM(), PENSION_ITEM()];
    const all = [part('pension_fund')];
    assert.equal(target(all[0]!, all, [general, pension]), pension.id);
  });

  it('a replaced item, an item marked as not needed, and an item of another company are never chosen', () => {
    const all = [part('pension_fund')];
    const rows = [
      row('קרן פנסיה אלטשולר שחם', 'pension_provident', 'retired'),
      row('קרן פנסיה אלטשולר שחם', 'pension_provident', 'not_required'),
      row('קרן פנסיה הראל', 'pension_provident'),
    ];
    assert.equal(target(all[0]!, all, rows), null);
  });

  it('a part whose product code did not read has no item by this rule', () => {
    assert.equal(target(file('pension_annual'), [], [PENSION_ITEM()]), null);
  });
});

describe('modelNamedFundRow', () => {
  it('a live Altshuler item of the type the call read is named', () => {
    const pension = PENSION_ITEM();
    assert.equal(modelNamedFundRow({ documentType: 'pension_provident', matchedDocumentId: pension.id }, [pension], altshulerItemProduct)?.id, pension.id);
  });

  it('an item of another company, of another type, a dead item, or no answer: no item', () => {
    const harel = row('קרן פנסיה הראל', 'pension_provident');
    const study = STUDY_ITEM();
    const retired = row('קרן פנסיה אלטשולר שחם', 'pension_provident', 'retired');
    const rows = [harel, study, retired];
    const named = (id: string | null, type: string | null = 'pension_provident') =>
      modelNamedFundRow({ documentType: type, matchedDocumentId: id }, rows, altshulerItemProduct);
    assert.equal(named(harel.id), null);
    assert.equal(named(study.id), null);
    assert.equal(named(retired.id), null);
    assert.equal(named(null), null);
    assert.equal(modelNamedFundRow(null, rows, altshulerItemProduct), null);
  });
});

describe('planFundPartRows', () => {
  const plansOf = (parts: FetchedDocument[], rows: ClientDocumentRow[]) => planFundPartRows(altshuler, parts, rows, 2025, altshulerItemProduct);

  it('the investment provident fund the client did not mention: one item, added next to the provident fund item', () => {
    const [study, provident] = [STUDY_ITEM(), PROVIDENT_ITEM()];
    const parts = [part('study_fund'), part('investment_provident_fund'), part('provident_fund')];
    const plans = plansOf(parts, [study, provident]);
    assert.equal(plans.length, 1);
    assert.deepEqual([plans[0]!.action, plans[0]!.targetRowId, plans[0]!.catalogTypeKey], ['add', provident.id, 'pension_provident']);
    const instance = plans[0]!.instances[0]!;
    assert.equal(instance.name, 'אישור יתרת קופת גמל להשקעה ליום 31.12.2025 — אלטשולר שחם');
    // The new item names its own product by the word rule, so the next download finds it.
    assert.equal(altshulerItemProduct(instance.name), 'investment_provident_fund');
    assert.deepEqual(instance.partIndexes, [1]);
    assert.ok(instance.description.includes('31.12.2025'));
  });

  it('the open catalog row of the type is settled as needed', () => {
    const open = row('אישור יתרת קרן השתלמות ליום 31.12.2025', 'study_fund', 'unresolved');
    const plans = plansOf([part('study_fund')], [open, PENSION_ITEM()]);
    assert.deepEqual(plans.map((p) => [p.action, p.targetRowId, p.instances[0]!.name]), [
      ['resolve', open.id, 'אישור יתרת קרן השתלמות ליום 31.12.2025 — אלטשולר שחם'],
    ]);
  });

  it('two products of one catalog type that the list lacks: one plan with two items', () => {
    const open = row('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025', 'pension_provident', 'unresolved');
    const plans = plansOf([part('pension_fund'), part('investment_provident_fund')], [open]);
    assert.equal(plans.length, 1);
    assert.deepEqual(
      plans[0]!.instances.map((i) => [i.product, fundProductOfItemName(i.name)]),
      [
        ['pension_fund', 'pension_fund'],
        ['investment_provident_fund', 'investment_provident_fund'],
      ],
    );
  });

  it('the annual report agent: the created item keeps the wording of its own catalog and names one product', () => {
    const open = row('אישור מס שנתי על הפקדות — קרן פנסיה / קופת גמל לשנת 2025', 'ar_pension_provident', 'unresolved');
    const studyOpen = row('אישור מס שנתי על הפקדות — קרן השתלמות לשנת 2025', 'ar_study_fund', 'unresolved');
    const plans = planFundPartRows(altshuler, [part('investment_provident_fund'), part('study_fund')], [open, studyOpen], 2025, altshulerItemProduct, (key) => `ar_${key}`);
    assert.deepEqual(
      plans.map((p) => [p.catalogTypeKey, p.action, p.instances[0]!.name]),
      [
        ['ar_pension_provident', 'resolve', 'אישור מס שנתי על הפקדות — קופת גמל להשקעה לשנת 2025 — אלטשולר שחם'],
        ['ar_study_fund', 'resolve', 'אישור מס שנתי על הפקדות — קרן השתלמות לשנת 2025 — אלטשולר שחם'],
      ],
    );
    assert.equal(altshulerItemProduct(plans[0]!.instances[0]!.name), 'investment_provident_fund');
    assert.equal(altshulerItemProduct(plans[1]!.instances[0]!.name), 'study_fund');
  });

  it('the list has no row of the type: nothing is created, the part stays unattached', () => {
    assert.deepEqual(plansOf([part('study_fund')], [PENSION_ITEM()]), []);
  });

  it('every part has its item: nothing is created', () => {
    assert.deepEqual(plansOf([part('study_fund'), part('pension_fund')], [STUDY_ITEM(), PENSION_ITEM()]), []);
  });

  it('a file code could not read creates nothing', () => {
    assert.deepEqual(plansOf([file('study_fund_annual')], [row('אישור יתרת קרן השתלמות', 'study_fund', 'unresolved')]), []);
  });
});

describe('fileSplitDetail', () => {
  it('a file that was cut: the product of each page, three parts with their pages and items', async () => {
    const delivery = await deliveryOf([GEMEL_FILE()], { study_fund_annual: GEMEL_PAGES });
    const items: Record<string, { name: string; created: boolean }> = {
      study_fund: { name: 'קרן השתלמות באלטשולר שחם', created: false },
      investment_provident_fund: { name: 'אישור יתרת קופת גמל להשקעה ליום 31.12.2025 — אלטשולר שחם', created: true },
    };
    const detail = fileSplitDetail('altshuler_shaham', 'ישראל ישראלי', delivery.files[0]!, delivery.parts, (p) => items[p.fundProduct ?? ''] ?? null);
    assert.equal(detail.cut, true);
    assert.equal(detail.notCutBecause, null);
    assert.equal(detail.pageCount, 7);
    assert.deepEqual(
      detail.pages.map((p) => p.product),
      ['study_fund', 'study_fund', 'investment_provident_fund', 'provident_fund', 'study_fund', 'investment_provident_fund', 'provident_fund'],
    );
    assert.deepEqual(detail.parts, [
      { product: 'study_fund', pages: [1, 2, 5], item: 'קרן השתלמות באלטשולר שחם', created: false },
      { product: 'investment_provident_fund', pages: [3, 6], item: 'אישור יתרת קופת גמל להשקעה ליום 31.12.2025 — אלטשולר שחם', created: true },
      { product: 'provident_fund', pages: [4, 7], item: null, created: false },
    ]);
    assert.equal(fileSplitIsWarning(delivery.files[0]!.outcome), false);
  });

  it('a file of one product: not cut, the reason and the item are shown', async () => {
    const delivery = await deliveryOf([PENSION_FILE()], { pension_annual: PENSION_PAGES });
    const detail = fileSplitDetail('altshuler_shaham', null, delivery.files[0]!, delivery.parts, () => ({ name: 'קרן פנסיה', created: false }));
    assert.equal(detail.cut, false);
    assert.equal(detail.notCutBecause, 'one_product');
    assert.deepEqual(detail.parts, [{ product: 'pension_fund', pages: null, item: 'קרן פנסיה', created: false }]);
    assert.equal(fileSplitIsWarning(delivery.files[0]!.outcome), false);
  });

  it('a file read by the model: a warning that says no title was found and which item the model named', async () => {
    const delivery = await deliveryOf([PENSION_FILE()], { pension_annual: ['סריקה'] });
    await readUntitledByModel(delivery, async () => ({ documentType: 'pension_provident', matchedDocumentId: 'row-1' }));
    const detail = fileSplitDetail('altshuler_shaham', null, delivery.files[0]!, delivery.parts, () => null, 'קרן פנסיה אלטשולר שחם');
    assert.equal(detail.notCutBecause, 'no_title');
    assert.deepEqual(detail.modelRead, { documentType: 'pension_provident', item: 'קרן פנסיה אלטשולר שחם' });
    assert.equal(fileSplitIsWarning(delivery.files[0]!.outcome), true);
    assert.equal(fileSplitIsWarning('two_products_on_a_page'), true);
  });
});
