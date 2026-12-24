import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  effectiveFetchKeys,
  fetchedTargetRow,
  owningType,
  planFetchedRows,
  readNamedRow,
} from '../src/agents/declarationOfCapital/documentFetch/fetchedRows.js';
import { resolveFetchedKinds, type FetchedProductAnswer } from '../src/agents/declarationOfCapital/documentFetch/fetchedKinds.js';
import { getProviderSpec } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import type { FetchedDocument, FetchedProductRead } from '../src/agents/declarationOfCapital/documentFetch/types.js';
import type { ClientDocumentRow, DocumentStatus } from '../src/db/types.js';

// A Phoenix fetch brings everything it finds; a kind the list lacks gets its
// own row at delivery (openspec `phoenix-fetch`).
const phoenix = getProviderSpec('phoenix');
const altshuler = getProviderSpec('altshuler_shaham');

const pdf = (kind: string, title: string): FetchedDocument => ({
  buffer: Buffer.from('%PDF-'),
  filename: `${title}.pdf`,
  contentType: 'application/pdf',
  title,
  kind,
});
// Two study funds (the same short report name, one row per fund) and one
// pension; detailed reports are never downloaded (openspec `document-fetch`).
const DOCS: FetchedDocument[] = [
  pdf('study_fund_annual', 'דוח שנתי מקוצר ואישור מס 2024'),
  pdf('study_fund_annual', 'דוח שנתי מקוצר ואישור מס 2024'),
  pdf('pension_annual', 'דוח מקוצר לשנת 2024'),
];

let seq = 0;
const row = (name: string, typeKey: string | null, status: DocumentStatus): ClientDocumentRow => ({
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
const PENSION_PHOENIX = () => row('אישור יתרות קופות גמל ופנסיה ליום 31.12.2024 — הפניקס', 'pension_provident', 'pending');
const STUDY_OPEN = () => row('אישור יתרת קרן השתלמות ליום 31.12.2024', 'study_fund', 'unresolved');

describe('planFetchedRows', () => {
  it('study fund found that was not on the list: the open catalog row is settled with the Phoenix name', () => {
    const study = STUDY_OPEN();
    const plans = planFetchedRows(phoenix, DOCS, [PENSION_PHOENIX(), study], 2024);
    assert.equal(plans.length, 1);
    const plan = plans[0]!;
    assert.equal(plan.kind, 'study_fund_annual');
    assert.equal(plan.action, 'resolve');
    assert.equal(plan.targetRowId, study.id);
    assert.equal(plan.name, 'אישור יתרת קרן השתלמות ליום 31.12.2024 — הפניקס');
    assert.ok(plan.description.includes('31.12.2024'));
    assert.deepEqual(plan.docIndexes, [0, 1]);
  });

  it('study fund settled as not needed from the questionnaire: reopened as needed', () => {
    const study = row('אישור יתרת קרן השתלמות ליום 31.12.2024', 'study_fund', 'not_required');
    const plans = planFetchedRows(phoenix, DOCS, [PENSION_PHOENIX(), study], 2024);
    assert.deepEqual(plans.map((p) => [p.action, p.targetRowId]), [['resolve', study.id]]);
  });

  it('study fund of another company already on the list: a sibling is added next to it', () => {
    const altshulerRow = row('קרן השתלמות — אלטשולר שחם', 'study_fund', 'pending');
    const plans = planFetchedRows(phoenix, DOCS, [PENSION_PHOENIX(), altshulerRow], 2024);
    assert.deepEqual(plans.map((p) => [p.action, p.targetRowId, p.name]), [
      ['add', altshulerRow.id, 'אישור יתרת קרן השתלמות ליום 31.12.2024 — הפניקס'],
    ]);
  });

  it('Phoenix row already exists: nothing is created', () => {
    const existing = row('אישור יתרת קרן השתלמות ליום 31.12.2024 — הפניקס', 'study_fund', 'pending');
    assert.deepEqual(planFetchedRows(phoenix, DOCS, [PENSION_PHOENIX(), existing], 2024), []);
    const approved = row('קרן השתלמות — הפניקס', 'study_fund', 'approved');
    assert.deepEqual(planFetchedRows(phoenix, DOCS, [PENSION_PHOENIX(), approved], 2024), []);
  });

  it('a retired Phoenix row does not count as existing', () => {
    const retired = row('קרן השתלמות — הפניקס', 'study_fund', 'retired');
    const open = STUDY_OPEN();
    const plans = planFetchedRows(phoenix, DOCS, [PENSION_PHOENIX(), retired, open], 2024);
    assert.deepEqual(plans.map((p) => [p.action, p.targetRowId]), [['resolve', open.id]]);
  });

  it('nothing extra found: no plan', () => {
    const onlyPension = DOCS.filter((d) => d.kind === 'pension_annual');
    assert.deepEqual(planFetchedRows(phoenix, onlyPension, [PENSION_PHOENIX(), STUDY_OPEN()], 2024), []);
  });

  it('both kinds missing: one plan per kind', () => {
    const pensionOpen = row('אישור יתרות קופות גמל ופנסיה ליום 31.12.2024', 'pension_provident', 'unresolved');
    const plans = planFetchedRows(phoenix, DOCS, [pensionOpen, STUDY_OPEN()], 2024);
    assert.deepEqual(plans.map((p) => [p.kind, p.action]), [
      ['pension_annual', 'resolve'],
      ['study_fund_annual', 'resolve'],
    ]);
    assert.equal(plans[0]!.name, 'אישור יתרות קופות גמל ופנסיה ליום 31.12.2024 — הפניקס');
  });

  it('no row of the type at all (ad-hoc list): nothing is created', () => {
    assert.deepEqual(planFetchedRows(phoenix, DOCS, [PENSION_PHOENIX()], 2024), []);
  });

  it('a per-document-consent provider never creates rows', () => {
    assert.deepEqual(planFetchedRows(altshuler, DOCS, [STUDY_OPEN()], 2024), []);
  });
});

describe('effectiveFetchKeys', () => {
  it('Phoenix always covers both kinds, whatever is pending or agreed', () => {
    assert.deepEqual(effectiveFetchKeys(['pension_annual'], ['pension_annual'], phoenix), ['pension_annual', 'study_fund_annual']);
    assert.deepEqual(effectiveFetchKeys(null, ['study_fund_annual'], phoenix), ['pension_annual', 'study_fund_annual']);
  });

  it('Altshuler keeps per-document consent within the pending set', () => {
    assert.deepEqual(effectiveFetchKeys(['pension_annual'], ['pension_annual', 'study_fund_annual'], altshuler), ['pension_annual']);
    assert.deepEqual(effectiveFetchKeys(null, ['study_fund_annual'], altshuler), ['study_fund_annual']);
    assert.deepEqual(effectiveFetchKeys(['study_fund_annual'], ['pension_annual'], altshuler), ['pension_annual']);
  });
});

describe('phoenix confirmation names the kinds added to the list', () => {
  it('adds one sentence per created kind', () => {
    const text = phoenix.delivery.waConfirmation(DOCS, true, ['study_fund_annual']);
    assert.match(text, /מצאתי שם גם את קרן ההשתלמות שלך — הוספתי אותה לרשימת המסמכים\./);
    assert.doesNotMatch(phoenix.delivery.waConfirmation(DOCS, true, []), /מצאתי שם גם/);
    assert.doesNotMatch(phoenix.delivery.waConfirmation(DOCS, true), /מצאתי שם גם/);
  });
});

// Harel brings everything it finds too (openspec `harel-fetch`): the same
// planner, keyed on the provider flag, names the row "— הראל".
describe('harel fetched rows and wording', () => {
  const harel = getProviderSpec('harel');
  const HAREL_DOCS: FetchedDocument[] = [
    pdf('study_fund_annual', 'דוח תקופתי מקוצר — חשבון 111'),
    pdf('study_fund_annual', 'אישור מס דוח שנתי מקוצר — חשבון 222'),
    pdf('pension_annual', 'דוח שנתי — חשבון 333'),
  ];

  it('pension found with no Harel pension row: the open catalog row is settled with the Harel name', () => {
    const studyHarel = row('אישור יתרת קרן השתלמות ליום 31.12.2025 — הראל', 'study_fund', 'pending');
    const pensionOpen = row('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025', 'pension_provident', 'unresolved');
    const plans = planFetchedRows(harel, HAREL_DOCS, [studyHarel, pensionOpen], 2025);
    assert.deepEqual(plans.map((p) => [p.kind, p.action, p.targetRowId, p.name, p.docIndexes]), [
      ['pension_annual', 'resolve', pensionOpen.id, 'אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — הראל', [2]],
    ]);
  });

  it('Harel pension row already exists: nothing is created', () => {
    const studyHarel = row('אישור יתרת קרן השתלמות ליום 31.12.2025 — הראל', 'study_fund', 'pending');
    const pensionHarel = row('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — הראל', 'pension_provident', 'pending');
    assert.deepEqual(planFetchedRows(harel, HAREL_DOCS, [studyHarel, pensionHarel], 2025), []);
  });

  it('Harel always covers both kinds', () => {
    assert.deepEqual(effectiveFetchKeys(['study_fund_annual'], ['study_fund_annual'], harel), ['pension_annual', 'study_fund_annual']);
  });

  it('the Harel name match tells pension from study fund', () => {
    const [pension, study] = harel.documents;
    assert.equal(pension!.matchesRequiredDocument({ name: 'אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — הראל' }), true);
    assert.equal(pension!.matchesRequiredDocument({ name: 'אישור יתרת קרן השתלמות ליום 31.12.2025 — הראל' }), false);
    assert.equal(study!.matchesRequiredDocument({ name: 'אישור יתרת קרן השתלמות ליום 31.12.2025 — הראל' }), true);
    assert.equal(study!.matchesRequiredDocument({ name: 'קרן השתלמות — הפניקס' }), false);
  });

  it('wording names the products fetched and the kinds added', () => {
    const both = harel.delivery.waConfirmation(HAREL_DOCS, true, ['pension_annual']);
    assert.match(both, /3 דוחות שנתיים של קרן ההשתלמות והפנסיה שלך מהראל/);
    assert.match(both, /מצאתי שם גם את הפנסיה שלך — הוספתי אותה לרשימת המסמכים\./);
    const studyOnly = HAREL_DOCS.filter((d) => d.kind === 'study_fund_annual');
    assert.match(harel.delivery.waConfirmation(studyOnly, false), /2 דוחות שנתיים של קרן ההשתלמות שלך מהראל/);
    assert.doesNotMatch(harel.delivery.waConfirmation(studyOnly, false), /מצאתי שם גם/);
    assert.equal(harel.delivery.emailSubject(HAREL_DOCS, 2025), 'דוחות שנתיים קרן ההשתלמות והפנסיה - הראל - 2025');
    assert.equal(harel.delivery.fileLabel(HAREL_DOCS[2]!, 2025), 'דוח שנתי — חשבון 333 — הראל 2025');
  });
});

// The group "גמל והשתלמות" of Harel holds provident funds too: the product of
// each account is read from its files before the rows are planned (openspec
// `harel-provident-fund-kind`). The production case of 2026-12-15: one
// provident fund account, a list with a Harel provident fund item. Its full
// report ("דוחות תקופתיים") is no longer downloaded, so two files arrive.
describe('harel provident fund account filed under the provident fund item', () => {
  const harel = getProviderSpec('harel');
  const account = (title: string): FetchedDocument => ({ ...pdf('study_fund_annual', title), accountNumber: '167211295' });
  const GROUP_DOCS: FetchedDocument[] = [account('אישור מס דוח שנתי מקוצר'), account('דוח תקופתי מקוצר')];
  const readsAsProvidentFund = async (): Promise<FetchedProductAnswer> => ({ documentType: 'pension_provident', matchedDocumentId: null });

  it('the list holds a Harel provident fund item: the files go to it and no row is planned', async () => {
    const gemel = row('הראל קופת גמל (…1295)', 'pension_provident', 'pending');
    const studyNotNeeded = row('אישור יתרת קרן השתלמות ליום 31.12.2025', 'study_fund', 'not_required');
    const list = [gemel, studyNotNeeded];
    const { docs } = await resolveFetchedKinds(harel, GROUP_DOCS, readsAsProvidentFund);

    // No row is created, so the "not needed" study fund item is left alone.
    assert.deepEqual(planFetchedRows(harel, docs, list, 2025), []);
    for (const doc of docs) {
      const type = owningType(harel, doc)!;
      assert.equal(type.key, 'pension_annual');
      assert.equal(fetchedTargetRow(type, doc, list)?.id, gemel.id);
    }
  });

  it('without the read the same files would reopen the study fund item (the bug)', () => {
    const gemel = row('הראל קופת גמל (…1295)', 'pension_provident', 'pending');
    const studyNotNeeded = row('אישור יתרת קרן השתלמות ליום 31.12.2025', 'study_fund', 'not_required');
    const plans = planFetchedRows(harel, GROUP_DOCS, [gemel, studyNotNeeded], 2025);
    assert.deepEqual(plans.map((p) => [p.kind, p.action, p.targetRowId]), [['study_fund_annual', 'resolve', studyNotNeeded.id]]);
  });

  it('the list holds no Harel provident fund item: one is settled as needed, named "— הראל"', async () => {
    const pensionOpen = row('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025', 'pension_provident', 'unresolved');
    const studyNotNeeded = row('אישור יתרת קרן השתלמות ליום 31.12.2025', 'study_fund', 'not_required');
    const { docs } = await resolveFetchedKinds(harel, GROUP_DOCS, readsAsProvidentFund);
    const plans = planFetchedRows(harel, docs, [pensionOpen, studyNotNeeded], 2025);
    assert.deepEqual(plans.map((p) => [p.kind, p.action, p.targetRowId, p.name]), [
      ['pension_annual', 'resolve', pensionOpen.id, 'אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — הראל'],
    ]);
    assert.deepEqual(plans[0]!.docIndexes, [0, 1]);
  });
});

// Two items of one kind can sit at the same site (a pension fund and a קופת
// גמל להשקעה at Phoenix), and the kind alone cannot choose between them. The
// product read can: by the title code found in the file, or by the item the
// model call matched (openspec `document-fetch`, "A downloaded file whose
// product was read goes to the list item the read named").
describe('readNamedRow', () => {
  const harel = getProviderSpec('harel');
  const phoenixPensionType = phoenix.documents.find((t) => t.key === 'pension_annual')!;
  const phoenixStudyType = phoenix.documents.find((t) => t.key === 'study_fund_annual')!;
  const harelPensionType = harel.documents.find((t) => t.key === 'pension_annual')!;
  const fromText = (title: string): Pick<FetchedDocument, 'productRead'> => ({ productRead: { source: 'file_text', title, matchedDocumentId: null } });
  const fromModel = (matchedDocumentId: string | null): Pick<FetchedDocument, 'productRead'> => ({
    productRead: { source: 'model', title: null, matchedDocumentId },
  });

  const PENSION_FUND = () => row('אישור מס להצהרת הון — קרן פנסיה בהפניקס ליום 31.12.2025', 'pension_provident', 'pending');
  const GEMEL_INVEST = () => row('אישור מס להצהרת הון — קופת גמל להשקעה בהפניקס ליום 31.12.2025', 'pension_provident', 'pending');
  const STUDY = () => row('אישור מס להצהרת הון — קרן השתלמות בהפניקס ליום 31.12.2025', 'study_fund', 'pending');

  it('two items of one kind at the same site: the title names the קופת גמל להשקעה item', () => {
    const pension = PENSION_FUND();
    const gemel = GEMEL_INVEST();
    const list = [pension, gemel, STUDY()];
    assert.equal(readNamedRow(phoenixPensionType, fromText('קופת גמל להשקעה'), list)?.id, gemel.id);
    // Without the read the kind alone would take the first item of the kind: the pension fund.
    assert.equal(fetchedTargetRow(phoenixPensionType, {}, list)?.id, pension.id);
  });

  it('the Phoenix study fund title names the study fund item', () => {
    const study = STUDY();
    assert.equal(readNamedRow(phoenixStudyType, fromText('קרן השתלמות'), [PENSION_FUND(), GEMEL_INVEST(), study])?.id, study.id);
  });

  it('the Harel title "קופת גמל" names the Harel קופת גמל item and not the Harel pension fund item', () => {
    const pension = row('אישור מס להצהרת הון — קרן פנסיה בהראל ליום 31.12.2025', 'pension_provident', 'pending');
    const gemel = row('הראל קופת גמל (…1295)', 'pension_provident', 'pending');
    assert.equal(readNamedRow(harelPensionType, fromText('קופת גמל'), [pension, gemel])?.id, gemel.id);
  });

  it('runs of spaces in the item name do not hide the words of the title', () => {
    const gemel = row('קופת  גמל   להשקעה — הפניקס', 'pension_provident', 'pending');
    assert.equal(readNamedRow(phoenixPensionType, fromText('קופת גמל להשקעה'), [PENSION_FUND(), gemel])?.id, gemel.id);
  });

  it('two items hold the words of the title: no item is named', () => {
    const list = [GEMEL_INVEST(), row('קופת גמל להשקעה נוספת בהפניקס', 'pension_provident', 'pending')];
    assert.equal(readNamedRow(phoenixPensionType, fromText('קופת גמל להשקעה'), list), null);
  });

  it('no item holds the words of the title: no item is named', () => {
    assert.equal(readNamedRow(phoenixPensionType, fromText('קופת גמל להשקעה'), [PENSION_FUND(), STUDY()]), null);
  });

  it('the model names an item of the same site and kind: that item', () => {
    const gemel = GEMEL_INVEST();
    assert.equal(readNamedRow(phoenixPensionType, fromModel(gemel.id), [PENSION_FUND(), gemel])?.id, gemel.id);
  });

  it('the read names no item: none', () => {
    assert.equal(readNamedRow(phoenixPensionType, fromModel(null), [PENSION_FUND(), GEMEL_INVEST()]), null);
    assert.equal(readNamedRow(phoenixPensionType, { productRead: { source: 'file_text', title: null, matchedDocumentId: null } }, [GEMEL_INVEST()]), null);
  });

  it('the model names an item of another site: ignored', () => {
    const harelGemel = row('הראל קופת גמל (…1295)', 'pension_provident', 'pending');
    assert.equal(readNamedRow(phoenixPensionType, fromModel(harelGemel.id), [harelGemel, GEMEL_INVEST()]), null);
  });

  it('the model names an item of another kind: ignored', () => {
    const study = STUDY();
    assert.equal(readNamedRow(phoenixPensionType, fromModel(study.id), [study, GEMEL_INVEST()]), null);
  });

  it('an item marked as not needed, or replaced, is never named', () => {
    const notNeeded = row('אישור מס להצהרת הון — קופת גמל להשקעה בהפניקס ליום 31.12.2025', 'pension_provident', 'not_required');
    const retired = row('אישור מס להצהרת הון — קופת גמל להשקעה בהפניקס ליום 31.12.2025', 'pension_provident', 'retired');
    assert.equal(readNamedRow(phoenixPensionType, fromModel(notNeeded.id), [notNeeded]), null);
    assert.equal(readNamedRow(phoenixPensionType, fromText('קופת גמל להשקעה'), [notNeeded, retired]), null);
    // A dead item with the same words does not make the live one ambiguous.
    const live = GEMEL_INVEST();
    assert.equal(readNamedRow(phoenixPensionType, fromText('קופת גמל להשקעה'), [notNeeded, retired, live])?.id, live.id);
  });

  it('a Harel account of three files: every file goes to the item the read of one of them named', () => {
    const pension = row('אישור מס להצהרת הון — קרן פנסיה בהראל ליום 31.12.2025', 'pension_provident', 'pending');
    const gemel = row('הראל קופת גמל (…1295)', 'pension_provident', 'pending');
    const read: FetchedProductRead = { source: 'model', title: null, matchedDocumentId: gemel.id };
    const files: FetchedDocument[] = ['a', 'b', 'c'].map((n) => ({ ...pdf('pension_annual', n), accountNumber: '167211295', productRead: read }));
    for (const file of files) assert.equal(readNamedRow(harelPensionType, file, [pension, gemel])?.id, gemel.id);
  });

  it('a file whose product was not read names no item', () => {
    assert.equal(readNamedRow(phoenixPensionType, pdf('pension_annual', 'דוח מקוצר לשנת 2025'), [PENSION_FUND(), GEMEL_INVEST()]), null);
    const altshulerType = altshuler.documents[0]!;
    assert.equal(readNamedRow(altshulerType, pdf(altshulerType.key, 'דוח שנתי'), [PENSION_FUND()]), null);
  });
});

// The production case of 2026-12-24 (openspec `phoenix-provident-fund-kind`):
// two files with the same report name from the sector "גמל והשתלמות", one a
// study fund and one a קופת גמל להשקעה, and a list with three Phoenix items.
describe('phoenix provident fund file filed under its own item', () => {
  const REPORT = 'דוח שנתי מקוצר ואישור מס 2025';
  const SECTOR_DOCS = (): FetchedDocument[] => [
    { ...pdf('study_fund_annual', REPORT), filename: 'one.pdf' },
    { ...pdf('study_fund_annual', REPORT), filename: 'two.pdf' },
  ];
  const TEXTS: Record<string, string> = {
    'one.pdf': 'הפניקס פנסיה וגמל בע"מ\nאישור מס עבור קרן השתלמות:',
    'two.pdf': 'הפניקס פנסיה וגמל בע"מ\nאישור מס עבור קופת גמל להשקעה:',
  };
  const readText = async (doc: FetchedDocument): Promise<string> => TEXTS[doc.filename] ?? '';
  const modelNeverAsked = async (): Promise<FetchedProductAnswer> => {
    throw new Error('the model must not be asked for a file with a title line');
  };
  const targetOf = (doc: FetchedDocument, list: ClientDocumentRow[]): string | undefined => {
    const type = owningType(phoenix, doc)!;
    return (readNamedRow(type, doc, list) ?? fetchedTargetRow(type, doc, list))?.id;
  };

  it('a study fund item, a pension fund item and a קופת גמל להשקעה item: each file goes to its own item', async () => {
    const study = row('אישור מס להצהרת הון — קרן השתלמות בהפניקס ליום 31.12.2025', 'study_fund', 'pending');
    const pension = row('אישור מס להצהרת הון — קרן פנסיה בהפניקס ליום 31.12.2025', 'pension_provident', 'pending');
    const gemel = row('אישור מס להצהרת הון — קופת גמל להשקעה בהפניקס ליום 31.12.2025', 'pension_provident', 'pending');
    const list = [study, pension, gemel];
    const { docs } = await resolveFetchedKinds(phoenix, SECTOR_DOCS(), modelNeverAsked, undefined, readText);

    assert.deepEqual(planFetchedRows(phoenix, docs, list, 2025), []);
    assert.deepEqual(docs.map((d) => targetOf(d, list)), [study.id, gemel.id]);
    // The confirmation names both products, not two study fund reports.
    assert.match(phoenix.delivery.waConfirmation(docs, false), /2 דוחות שנתיים של קרן ההשתלמות וקופת הגמל שלך מהפניקס/);
  });

  it('without the read both files would sit on the study fund item (the bug)', () => {
    const study = row('אישור מס להצהרת הון — קרן השתלמות בהפניקס ליום 31.12.2025', 'study_fund', 'pending');
    const gemel = row('אישור מס להצהרת הון — קופת גמל להשקעה בהפניקס ליום 31.12.2025', 'pension_provident', 'pending');
    assert.deepEqual(SECTOR_DOCS().map((d) => targetOf(d, [study, gemel])), [study.id, study.id]);
  });

  it('the list holds no Phoenix provident fund item: one is settled as needed, named "— הפניקס"', async () => {
    const study = row('אישור מס להצהרת הון — קרן השתלמות בהפניקס ליום 31.12.2025', 'study_fund', 'pending');
    const pensionOpen = row('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025', 'pension_provident', 'unresolved');
    const { docs } = await resolveFetchedKinds(phoenix, SECTOR_DOCS(), modelNeverAsked, undefined, readText);
    const plans = planFetchedRows(phoenix, docs, [study, pensionOpen], 2025);
    assert.deepEqual(plans.map((p) => [p.kind, p.action, p.targetRowId, p.catalogTypeKey]), [['pension_annual', 'resolve', pensionOpen.id, 'pension_provident']]);
    assert.match(plans[0]!.name, / — הפניקס$/);
    assert.deepEqual(plans[0]!.docIndexes, [1]);
    assert.match(phoenix.delivery.waConfirmation(docs, false, plans.map((p) => p.kind)), /מצאתי שם גם את קופת הגמל שלך — הוספתי אותה לרשימת המסמכים\./);
  });

  it('the client said they have no study fund, and the download brings only a provident fund: the study fund item stays not needed', async () => {
    const studyNotNeeded = row('אישור יתרת קרן השתלמות ליום 31.12.2025', 'study_fund', 'not_required');
    const gemel = row('אישור מס להצהרת הון — קופת גמל להשקעה בהפניקס ליום 31.12.2025', 'pension_provident', 'pending');
    const list = [studyNotNeeded, gemel];
    const { docs } = await resolveFetchedKinds(phoenix, [SECTOR_DOCS()[1]!], modelNeverAsked, undefined, readText);
    assert.deepEqual(planFetchedRows(phoenix, docs, list, 2025), []);
    assert.equal(targetOf(docs[0]!, list), gemel.id);
    // Without the read the same file would reopen the study fund item.
    assert.deepEqual(planFetchedRows(phoenix, [SECTOR_DOCS()[1]!], list, 2025).map((p) => [p.kind, p.targetRowId]), [['study_fund_annual', studyNotNeeded.id]]);
  });
});
