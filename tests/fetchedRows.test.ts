import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  effectiveFetchKeys,
  fetchedTargetRow,
  owningType,
  pensionFundTargetRow,
  planFetchedRows,
  readNamedRow,
} from '../src/agents/declarationOfCapital/documentFetch/fetchedRows.js';
import { pensionFundOfText } from '../src/agents/declarationOfCapital/documentFetch/pensionFundOfText.js';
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
    assert.deepEqual(planFetchedRows({ ...altshuler, takesAllDocuments: false }, DOCS, [STUDY_OPEN()], 2024), []);
  });
});

describe('effectiveFetchKeys', () => {
  it('Phoenix always covers every kind it offers, whatever is pending or agreed', () => {
    assert.deepEqual(effectiveFetchKeys(['pension_annual'], ['pension_annual'], phoenix), ['pension_annual', 'study_fund_annual', 'life_insurance_annual', 'other']);
    assert.deepEqual(effectiveFetchKeys(null, ['study_fund_annual'], phoenix), ['pension_annual', 'study_fund_annual', 'life_insurance_annual', 'other']);
  });

  it('Altshuler always covers every tab, whatever the client declared or agreed to', () => {
    // A client who declared a study fund only: the "פנסיה" tab is walked too (owner, 2026-12-26).
    const all = ['pension_annual', 'study_fund_annual', 'other'];
    assert.deepEqual(effectiveFetchKeys(null, ['study_fund_annual'], altshuler), all);
    assert.deepEqual(effectiveFetchKeys(['pension_annual'], ['pension_annual', 'study_fund_annual'], altshuler), all);
    assert.deepEqual(effectiveFetchKeys(['study_fund_annual'], ['pension_annual'], altshuler), all);
  });

  it('a provider with per-document consent keeps the agreed keys within the pending set', () => {
    const perDocument = { documents: altshuler.documents, takesAllDocuments: false };
    // The key `other` is always sent: no list item stands for a place nobody mapped, so it is never pending.
    assert.deepEqual(effectiveFetchKeys(['pension_annual'], ['pension_annual', 'study_fund_annual'], perDocument), ['pension_annual', 'other']);
    assert.deepEqual(effectiveFetchKeys(null, ['study_fund_annual'], perDocument), ['study_fund_annual', 'other']);
    assert.deepEqual(effectiveFetchKeys(['study_fund_annual'], ['pension_annual'], perDocument), ['pension_annual', 'other']);
    // Nothing pending: nothing is sent, `other` neither.
    assert.deepEqual(effectiveFetchKeys(null, [], perDocument), []);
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

  it('Harel always covers every kind it offers', () => {
    assert.deepEqual(effectiveFetchKeys(['study_fund_annual'], ['study_fund_annual'], harel), ['pension_annual', 'study_fund_annual', 'life_insurance_annual', 'other']);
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

// openspec `pension-all-year-files`. The item of a file, chosen in the order
// the delivery uses (deliver.ts · targetDocIdFor): the item the product read
// named, then the item of the file's own pension fund, then the choice by kind.
const itemOf = (spec: ReturnType<typeof getProviderSpec>, doc: FetchedDocument, rows: ClientDocumentRow[]): string | null => {
  const type = owningType(spec, doc);
  if (!type) return null;
  return (readNamedRow(type, doc, rows) ?? pensionFundTargetRow(type, doc, rows) ?? fetchedTargetRow(type, doc, rows))?.id ?? null;
};

describe('managers insurance is a product of a download', () => {
  const harelSpec = getProviderSpec('harel');
  const PENSION_FILE = () => pdf('pension_annual', 'דוח תקופתי מקוצר — פנסיה');
  const MANAGERS_FILE = () => pdf('life_insurance_annual', 'דוח תקופתי מקוצר — פוליסה');
  const PENSION_ITEM = () => row('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — הראל', 'pension_provident', 'pending');
  const MANAGERS_ITEM = () => row('אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025 — הראל', 'life_insurance_savings', 'pending');
  const MANAGERS_OPEN = () => row('אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025', 'life_insurance_savings', 'unresolved');

  it('a pension fund item and a managers insurance item: each file goes to its own item, and nothing is planned', () => {
    const pension = PENSION_ITEM();
    const managers = MANAGERS_ITEM();
    const docs = [PENSION_FILE(), PENSION_FILE(), MANAGERS_FILE()];
    assert.deepEqual(planFetchedRows(harelSpec, docs, [pension, managers], 2025), []);
    assert.deepEqual(docs.map((d) => itemOf(harelSpec, d, [pension, managers])), [pension.id, pension.id, managers.id]);
  });

  it('managers insurance that was not on the list: one item is planned, named "— הראל", for that file only', () => {
    const pension = PENSION_ITEM();
    const open = MANAGERS_OPEN();
    const docs = [PENSION_FILE(), MANAGERS_FILE()];
    const plans = planFetchedRows(harelSpec, docs, [pension, open], 2025);
    assert.deepEqual(plans.map((p) => [p.kind, p.action, p.targetRowId, p.catalogTypeKey, p.docIndexes]), [
      ['life_insurance_annual', 'resolve', open.id, 'life_insurance_savings', [1]],
    ]);
    assert.equal(plans[0]!.name, 'אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025 — הראל');
    // The pension fund item gets only the pension fund file.
    assert.equal(itemOf(harelSpec, docs[0]!, [pension, open]), pension.id);
    assert.equal(itemOf(harelSpec, docs[1]!, [pension, open]), null);
    assert.match(harelSpec.delivery.waConfirmation(docs, false, plans.map((p) => p.kind)), /מצאתי שם גם את ביטוח המנהלים שלך — הוספתי אותו לרשימת המסמכים\./);
  });

  it('a managers insurance file never goes to a pension fund item, also when the list has no item of its type at all', () => {
    const pension = PENSION_ITEM();
    assert.deepEqual(planFetchedRows(harelSpec, [MANAGERS_FILE()], [pension], 2025), []);
    assert.equal(itemOf(harelSpec, MANAGERS_FILE(), [pension]), null);
  });

  it('an item that names managers insurance is no pension item of the site', () => {
    const managers = MANAGERS_ITEM();
    assert.equal(itemOf(harelSpec, PENSION_FILE(), [managers]), null);
  });

  it('Meitav: a managers insurance item makes no Meitav type wait', () => {
    const meitav = getProviderSpec('meitav');
    assert.deepEqual(meitav.documents.filter((t) => t.matchesRequiredDocument({ name: 'ביטוח מנהלים — מיטב' })).map((t) => t.key), []);
  });
});

describe('a downloaded file that is no document of the list is left out', () => {
  const harelSpec = getProviderSpec('harel');
  const leftOut = (reason: 'no_savings' | 'not_a_list_document' | 'could_not_be_read'): FetchedDocument => ({
    ...pdf('other', 'אישור מס על תשלום פרמיה'),
    productRead: { source: 'file_text', title: null, matchedDocumentId: null, fromKind: 'other', leftOut: reason },
  });

  it('a file of an unmapped place plans no item and has no item of its own', () => {
    const pension = row('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — הראל', 'pension_provident', 'pending');
    const open = row('אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025', 'life_insurance_savings', 'unresolved');
    for (const reason of ['no_savings', 'not_a_list_document', 'could_not_be_read'] as const) {
      assert.deepEqual(planFetchedRows(harelSpec, [leftOut(reason)], [pension, open], 2025), []);
      assert.equal(itemOf(harelSpec, leftOut(reason), [pension, open]), null);
    }
  });

  it('a savings policy and a risk policy: the first plans its item, the second plans nothing', () => {
    const open = row('אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025', 'life_insurance_savings', 'unresolved');
    const docs = [pdf('life_insurance_annual', 'דוח תקופתי מקוצר'), leftOut('no_savings')];
    assert.deepEqual(planFetchedRows(harelSpec, docs, [open], 2025).map((p) => [p.kind, p.docIndexes]), [['life_insurance_annual', [0]]]);
  });
});

describe('pensionFundTargetRow — a pension fund file goes to the item of its own fund', () => {
  const migdal = getProviderSpec('migdal');
  const menora = getProviderSpec('menora_mivtachim');
  const pensionType = (spec: ReturnType<typeof getProviderSpec>) => spec.documents.find((t) => t.key === 'pension_annual')!;
  const fundFile = (pensionFund: 'comprehensive' | 'supplementary' | null): FetchedDocument => ({ ...pdf('pension_annual', 'דוח שנתי מקוצר'), pensionFund });
  const item = (name: string, status: DocumentStatus = 'pending') => row(name, 'pension_provident', status);

  it('two items and two files: each file goes to the item of its fund', () => {
    const comprehensive = item('קרן פנסיה מקיפה — מגדל');
    const supplementary = item('קרן פנסיה משלימה — מגדל');
    const rows = [comprehensive, supplementary];
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile('supplementary'), rows), supplementary);
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile('comprehensive'), rows), comprehensive);
    // The whole choice, in the order of the delivery.
    assert.deepEqual([fundFile('supplementary'), fundFile('comprehensive')].map((d) => itemOf(migdal, d, rows)), [supplementary.id, comprehensive.id]);
  });

  it('the fund is printed as "כללית": the file goes to the item that names "משלימה"', () => {
    const plain = item('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — מנורה מבטחים');
    const supplementary = item('קרן פנסיה משלימה — מנורה מבטחים');
    const fund = pensionFundOfText('שם קרן הפנסיה: קרן הפנסיה חדשה כללית - "מנורה מבטחים משלימה"');
    assert.equal(fund, 'supplementary');
    assert.equal(pensionFundTargetRow(pensionType(menora), fundFile(fund), [plain, supplementary]), supplementary);
    // The comprehensive fund file goes to the one item that names a pension fund and not the supplementary fund.
    assert.equal(pensionFundTargetRow(pensionType(menora), fundFile('comprehensive'), [plain, supplementary]), plain);
  });

  it('the words of the fund name line in the opposite order', () => {
    const comprehensive = item('קרן פנסיה מקיפה — מגדל');
    const supplementary = item('קרן פנסיה משלימה — מגדל');
    const fund = pensionFundOfText('משלימה מקפת מגדל :הפנסיה קרן שם');
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile(fund), [comprehensive, supplementary]), supplementary);
  });

  it('one pension fund item for the company: the rule gives no answer, and both files go to that item', () => {
    const only = item('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — מגדל');
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile('supplementary'), [only]), null);
    assert.deepEqual([fundFile('supplementary'), fundFile('comprehensive')].map((d) => itemOf(migdal, d, [only])), [only.id, only.id]);
    assert.deepEqual(planFetchedRows(migdal, [fundFile('supplementary'), fundFile('comprehensive')], [only], 2025), []);
  });

  it('a file with no readable text, or that names no fund: no answer, the item is chosen as before', () => {
    const comprehensive = item('קרן פנסיה מקיפה — מגדל');
    const supplementary = item('קרן פנסיה משלימה — מגדל');
    assert.equal(pensionFundOfText(''), null);
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile(null), [comprehensive, supplementary]), null);
    assert.equal(itemOf(migdal, fundFile(null), [comprehensive, supplementary]), comprehensive.id);
  });

  it('no item names the supplementary fund, or two items name it: no answer', () => {
    const first = item('קרן פנסיה — מגדל');
    const second = item('קרן פנסיה מקיפה — מגדל');
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile('supplementary'), [first, second]), null);
    const supplementaryA = item('קרן פנסיה משלימה — מגדל');
    const supplementaryB = item('קרן פנסיה כללית — מגדל');
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile('supplementary'), [supplementaryA, supplementaryB]), null);
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile('comprehensive'), [supplementaryA, supplementaryB]), null);
  });

  it('two items that could be the comprehensive fund: a comprehensive file gets no answer, a supplementary file still does', () => {
    const rows = [item('קרן פנסיה מקיפה — מגדל'), item('קרן פנסיה — מגדל'), item('קרן פנסיה משלימה — מגדל')];
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile('comprehensive'), rows), null);
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile('supplementary'), rows), rows[2]);
  });

  it('a retired item, and an item marked as not needed, are never chosen and never counted', () => {
    const comprehensive = item('קרן פנסיה מקיפה — מגדל');
    const retired = item('קרן פנסיה משלימה — מגדל', 'retired');
    const notNeeded = item('קרן פנסיה כללית — מגדל', 'not_required');
    const live = item('קרן פנסיה משלימה (חדשה) — מגדל');
    // Only one live item is left: the rule gives no answer.
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile('supplementary'), [comprehensive, retired, notNeeded]), null);
    // The live supplementary item is the one, whatever the dead ones name.
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile('supplementary'), [comprehensive, retired, notNeeded, live]), live);
  });

  it('an item of another company is not counted', () => {
    const comprehensive = item('קרן פנסיה מקיפה — מגדל');
    const otherCompany = item('קרן פנסיה משלימה — הראל');
    assert.equal(pensionFundTargetRow(pensionType(migdal), fundFile('supplementary'), [comprehensive, otherCompany]), null);
  });
});
