import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MIGDAL_REPORT_TYPES,
  chooseMigdalRows,
  chooseYearOption,
  failureKeepsFiles,
  isMigdalFormPost,
  listOutcomeOf,
  migdalKindOfProduct,
  migdalProducts,
  migdalReportTypes,
  normalizeMigdalTitle,
  productListName,
  productListsText,
  selectMigdalRows,
  shouldPressSubmit,
  titleCarriesYear,
  type MigdalRow,
} from '../src/browserRunner/migdal.js';
import { getProviderSpec } from '../src/agents/declarationOfCapital/documentFetch/providers.js';

// Migdal row selection (openspec `migdal-fetch`): the kind comes from the
// round, the title must carry the year, and a title never drops a row (two
// rows with one title are two files). Titles below are the owner's real rows as seen live 2026-11-24
// (note the site's double space in "מקפת  אישית"). The selection itself does
// not look at the report type: the full report ("דוח שנתי …") is kept out by
// the rounds, which search the short report type only.
const row = (index: number, title: string): MigdalRow => ({ index, title });

// One report type by its exact label, every product except health (openspec
// `migdal-fetch`, "Migdal documents are taken for the short annual report,
// with every product except health"; owner, 2026-12-26). The twelve types are
// the ones seen on the site on 2026-11-24.
const TWELVE_TYPES = [
  'אישור על ניכוי מס במקור',
  'דוח עזר ל161',
  'דוח פירוט זכויות פנסיה',
  'אישור מס',
  'הצהרת הון',
  'דוח שנתי',
  'דוח שנתי מקוצר',
  'דוח רבעוני',
  'דוח פירוט בגין חוב',
  'דוח ערכי פדיון',
  'דוח פירוט הפקדות ותשלומים',
  'פירוט הפקדות לפי סיווג תשלומים',
];

describe('migdal report types', () => {
  it('searches one of the twelve types seen: the short annual report', () => {
    assert.deepEqual(migdalReportTypes(TWELVE_TYPES), { searched: ['דוח שנתי מקוצר'], missing: [] });
    assert.deepEqual([...MIGDAL_REPORT_TYPES], ['דוח שנתי מקוצר']);
  });

  it('never searches the full report, the quarterly report, the capital declaration type or the tax certificate type', () => {
    const { searched } = migdalReportTypes(TWELVE_TYPES);
    assert.equal(searched.includes('דוח שנתי'), false);
    assert.equal(searched.includes('דוח רבעוני'), false);
    assert.equal(searched.includes('הצהרת הון'), false);
    assert.equal(searched.includes('אישור מס'), false);
  });

  it('does not need the capital declaration type or the tax certificate type in the list', () => {
    assert.deepEqual(migdalReportTypes(['דוח שנתי', 'דוח שנתי מקוצר']), { searched: ['דוח שנתי מקוצר'], missing: [] });
  });

  it('fails, naming the labels seen, when the list has no short report type', () => {
    assert.throws(
      () => migdalReportTypes(['דוח שנתי', 'הצהרת הון', 'אישור מס']),
      (err: Error) => /דוח שנתי מקוצר/.test(err.message) && /דוח שנתי \| הצהרת הון \| אישור מס/.test(err.message),
    );
  });
});

describe('migdal products', () => {
  it('searches every product except "all products" and health', () => {
    const { searched, leftOut } = migdalProducts(['כל המוצרים', 'פנסיה', 'בריאות', 'ביטוח חיים']);
    assert.deepEqual(searched, [
      { label: 'פנסיה', kind: 'pension_annual' },
      { label: 'ביטוח חיים', kind: 'other' },
    ]);
    assert.deepEqual(leftOut, [
      { label: 'כל המוצרים', reason: 'all_products' },
      { label: 'בריאות', reason: 'health' },
    ]);
  });

  it('leaves out the placeholder and a dental product, and searches a product nobody mapped', () => {
    const { searched, leftOut } = migdalProducts(['בחר מוצר', 'השתלמות', 'ביטוח שיניים', 'מגדל גמל להשקעה']);
    assert.deepEqual(searched.map((p) => p.label), ['השתלמות', 'מגדל גמל להשקעה']);
    assert.deepEqual(leftOut.map((p) => p.reason), ['placeholder', 'health']);
  });

  it('gives no product when the dropdown offers none to search', () => {
    assert.deepEqual(migdalProducts(['כל המוצרים', 'בריאות']).searched, []);
  });

  it('guesses the kind from the product label', () => {
    assert.equal(migdalKindOfProduct('השתלמות'), 'study_fund_annual');
    assert.equal(migdalKindOfProduct('פנסיה'), 'pension_annual');
    assert.equal(migdalKindOfProduct('מקפת אישית'), 'pension_annual');
    assert.equal(migdalKindOfProduct('ביטוח חיים'), 'other');
    assert.equal(migdalKindOfProduct('ביטוח מנהלים'), 'other');
  });
});

// The rule for a failed search. One report type is searched today, so every
// search has the index 0 and a failure always fails the download.
describe('migdal failed search', () => {
  it('fails the download for every search of the one report type searched today', () => {
    for (const index of MIGDAL_REPORT_TYPES.keys()) assert.equal(failureKeepsFiles(index, 3), false);
  });

  it('keeps the files when a search of a later report type fails', () => {
    assert.equal(failureKeepsFiles(1, 2), true);
    assert.equal(failureKeepsFiles(2, 1), true);
  });

  it('fails the download when the first report type fails, or when no file was downloaded yet', () => {
    assert.equal(failureKeepsFiles(0, 0), false);
    assert.equal(failureKeepsFiles(0, 2), false);
    assert.equal(failureKeepsFiles(1, 0), false);
  });
});

describe('migdal row selection', () => {
  it('keeps the short pension report of the year, tagged by the round', () => {
    const short = selectMigdalRows([row(0, 'דוח שנתי מקוצר לעמית -מקפת  אישית - לשנת 2024')], 2024, 'pension_annual');
    assert.deepEqual(short, [{ index: 0, title: 'דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024', kind: 'pension_annual' }]);
  });

  it('skips a title that does not carry the tax year', () => {
    const rows = [row(0, 'דוח שנתי - בריאות - לשנת 2020'), row(2, 'דוח שנתי לעמית- מקפת  אישית - לשנת 2016')];
    assert.deepEqual(
      selectMigdalRows(rows, 2016, 'pension_annual').map((r) => r.index),
      [2],
    );
    assert.equal(selectMigdalRows(rows, 2024, 'pension_annual').length, 0);
  });

  it('downloads two rows with the same title: a title never drops a row', () => {
    const rows = [row(0, 'דוח שנתי לעמית - לשנת 2024'), row(2, 'דוח שנתי לעמית - לשנת 2024')];
    assert.deepEqual(
      selectMigdalRows(rows, 2024, 'pension_annual').map((r) => r.index),
      [0, 2],
    );
    // A later search of the same login that lists the title again takes it again: the choice remembers nothing.
    assert.equal(selectMigdalRows(rows, 2024, 'pension_annual').length, 2);
    assert.equal(selectMigdalRows(rows, 2024, 'other').length, 2);
  });

  it('takes the reports of two pension funds', () => {
    const rows = [row(0, 'דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2025'), row(2, 'דוח שנתי מקוצר לעמית -מקפת משלימה - לשנת 2025')];
    assert.deepEqual(
      selectMigdalRows(rows, 2025, 'pension_annual').map((r) => [r.index, r.kind]),
      [
        [0, 'pension_annual'],
        [2, 'pension_annual'],
      ],
    );
  });

  it('answers a row with no year, or of another year, as dropped with the reason', () => {
    const rows = [row(0, 'אישור מס'), row(2, 'הצהרת הון - לשנת 2024'), row(4, 'הצהרת הון - לשנת 2025')];
    const { taken, dropped } = chooseMigdalRows(rows, 2025, 'pension_annual');
    assert.deepEqual(taken.map((r) => r.index), [4]);
    assert.deepEqual(dropped, [
      { title: 'אישור מס', reason: 'other_year' },
      { title: 'הצהרת הון - לשנת 2024', reason: 'other_year' },
    ]);
  });

  it('normalizes the title whitespace and keeps the link index for the click', () => {
    assert.equal(normalizeMigdalTitle('  דוח שנתי לעמית- מקפת  אישית - לשנת 2016 '), 'דוח שנתי לעמית- מקפת אישית - לשנת 2016');
    const picked = selectMigdalRows([row(4, ' דוח שנתי לעמית- מקפת  אישית - לשנת 2016 ')], 2016, 'pension_annual');
    assert.deepEqual(picked, [{ index: 4, title: 'דוח שנתי לעמית- מקפת אישית - לשנת 2016', kind: 'pension_annual' }]);
  });
});

describe('migdal provider spec', () => {
  const spec = getProviderSpec('migdal');
  const type = (key: string) => spec.documents.find((d) => d.key === key)!;

  it('is an id-only SMS login that takes every document', () => {
    assert.equal(spec.siteNameHe, 'מגדל');
    assert.equal(spec.otpChannel, 'sms');
    assert.equal(spec.takesAllDocuments, true);
    assert.match(spec.messages.otpSent, /מגדל/);
    assert.match(spec.messages.otpSent, /הרשום/);
  });

  it('matches Migdal checklist rows by name and tells pension from study fund', () => {
    assert.ok(type('pension_annual').matchesRequiredDocument({ name: 'אישור יתרה בקופת גמל / קרן פנסיה ליום 31.12.2025 — מגדל מקפת' }));
    assert.ok(!type('study_fund_annual').matchesRequiredDocument({ name: 'אישור יתרה בקופת גמל / קרן פנסיה ליום 31.12.2025 — מגדל מקפת' }));
    assert.ok(type('study_fund_annual').matchesRequiredDocument({ name: 'אישור יתרת קרן השתלמות ליום 31.12.2025 — מגדל' }));
    assert.ok(!type('pension_annual').matchesRequiredDocument({ name: 'אישור יתרת קרן השתלמות ליום 31.12.2025 — מגדל' }));
    assert.ok(!type('study_fund_annual').matchesRequiredDocument({ name: 'אישור יתרת קרן השתלמות ליום 31.12.2025 — הראל' }));
    assert.ok(!type('pension_annual').matchesRequiredDocument({ name: 'אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — הפניקס' }));
  });

  it('labels and wording carry the on-site title and the products', () => {
    const docs = [
      { buffer: Buffer.alloc(0), filename: 'a.pdf', contentType: 'application/pdf', title: 'דוח שנתי מקוצר לעמית -מקפת משלימה - לשנת 2024', kind: 'pension_annual' },
      { buffer: Buffer.alloc(0), filename: 'b.pdf', contentType: 'application/pdf', title: 'דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024', kind: 'pension_annual' },
    ];
    assert.equal(spec.delivery.fileLabel(docs[0]!, 2024), 'דוח שנתי מקוצר לעמית -מקפת משלימה - לשנת 2024 — מגדל 2024');
    assert.match(spec.delivery.waConfirmation(docs, true), /2 דוחות שנתיים של הפנסיה שלך ממגדל/);
    assert.match(spec.delivery.emailSubject(docs, 2024), /פנסיה.*מגדל.*2024/);
    const body = spec.delivery.emailBodyLines(docs, 2024);
    assert.ok(body.some((l) => l.includes('דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024')));
    const mixed = [docs[0]!, { ...docs[1]!, title: 'דוח שנתי מקוצר לעמית - קרן השתלמות - לשנת 2024', kind: 'study_fund_annual' }];
    assert.match(spec.delivery.waConfirmation(mixed, false, ['study_fund_annual']), /הפנסיה וקרן ההשתלמות/);
    assert.match(spec.delivery.waConfirmation(mixed, false, ['study_fund_annual']), /מצאתי שם גם את קרן ההשתלמות שלך/);
  });
});

// The code step (production 2026-11-28): the site sends the code by itself on
// the sixth digit, so the button is pressed only when the site did not.
describe('migdal code step', () => {
  it('presses the button only when the site did not submit and the button is on the code screen', () => {
    assert.equal(shouldPressSubmit({ siteSubmitted: false, onCodeScreen: true, buttonVisible: true }), true);
    assert.equal(shouldPressSubmit({ siteSubmitted: true, onCodeScreen: true, buttonVisible: true }), false);
    assert.equal(shouldPressSubmit({ siteSubmitted: false, onCodeScreen: false, buttonVisible: true }), false);
    assert.equal(shouldPressSubmit({ siteSubmitted: false, onCodeScreen: true, buttonVisible: false }), false);
  });

  it('counts only a POST to the site itself as its own submit', () => {
    assert.equal(isMigdalFormPost('POST', 'https://my.migdal.co.il/mymigdal/api/login'), true);
    assert.equal(isMigdalFormPost('GET', 'https://my.migdal.co.il/mymigdal/api/login'), false);
    assert.equal(isMigdalFormPost('POST', 'https://analytics.google.com/g/collect'), false);
    assert.equal(isMigdalFormPost('POST', 'https://notmigdal.co.il/x'), false);
    assert.equal(isMigdalFormPost('POST', 'not a url'), false);
  });
});

// The result list (seen live 2026-11-28): one result shows a success line and
// no "נמצאו N תוצאות" heading, so rows are read from the row links alone.
describe('migdal list outcome', () => {
  it('reads rows from the row links, with or without the results heading', () => {
    assert.equal(listOutcomeOf('תהליך הפקת האישור הסתיים בהצלחה דוח שנתי לעמית- מקפת אישית - לשנת 2016', 2), 'rows');
    assert.equal(listOutcomeOf('נמצאו 6 תוצאות דוח שנתי - בריאות - לשנת 2020', 12), 'rows');
  });

  it('answers empty on the no-data text and nothing while the page shows neither', () => {
    assert.equal(listOutcomeOf('לא מצאנו נתונים לתצוגה. נסה לשנות את בחירתך', 0), 'empty');
    assert.equal(listOutcomeOf('הצג אישור', 0), null);
  });
});

// The year rule (openspec `migdal-fetch`, dropdowns as seen live 2026-11-28):
// the year when offered, else "כל השנים", where only the title tells the year.
describe('migdal year rule', () => {
  const ANNUAL_YEARS = ['כל השנים', '2026', '2025', '2024', '2023', '2022', '2021', '2020', '2019'];
  const TAX_YEARS = ['2025', '2024', '2023', '2022', '2021', '2020', '2019'];

  it('selects the tax year when the dropdown offers it', () => {
    assert.deepEqual(chooseYearOption(ANNUAL_YEARS, 2024), { label: '2024', mode: 'year' });
  });

  it('falls back to all years when the year is not offered', () => {
    assert.deepEqual(chooseYearOption(ANNUAL_YEARS, 2016), { label: 'כל השנים', mode: 'all_years' });
  });

  it('chooses nothing when neither the year nor all years is offered', () => {
    assert.equal(chooseYearOption(TAX_YEARS, 2016), null);
    assert.equal(chooseYearOption([], 2024), null);
  });

  it('takes only the rows titled for the tax year from an all-years list', () => {
    const rows = [
      row(0, 'דוח שנתי - בריאות - לשנת 2020'),
      row(2, 'דוח שנתי - בריאות - לשנת 2017'),
      row(4, 'דוח שנתי לעמית- מקפת  אישית - לשנת 2016'),
    ];
    assert.deepEqual(
      selectMigdalRows(rows, 2016, 'pension_annual').map((r) => r.index),
      [4],
    );
    assert.equal(selectMigdalRows(rows, 2012, 'pension_annual').length, 0);
  });

  it('finds the year anywhere in the title, whatever the wording around it', () => {
    assert.equal(titleCarriesYear('דוח שנתי לעמית - לשנת 2016', 2016), true);
    assert.equal(titleCarriesYear('דוח שנתי מקוצר לשנת 2016 עבור מקפת אישית', 2016), true);
    assert.equal(titleCarriesYear('דוח שנתי 2016 לעמית - מקפת אישית', 2016), true);
    assert.equal(titleCarriesYear('2016 - דוח שנתי לעמית', 2016), true);
    assert.equal(titleCarriesYear('דוח ליום 31.12.2016', 2016), true);
    assert.equal(titleCarriesYear('דוח שנתי - בריאות - לשנת 2020', 2016), false);
    assert.equal(titleCarriesYear('דוח שנתי לעמית', 2016), false);
  });

  it('does not count the four digits inside a longer number', () => {
    assert.equal(titleCarriesYear('דוח 120165 לעמית', 2016), false);
    assert.equal(titleCarriesYear('דוח שנתי לעמית - לשנת 20161', 2016), false);
    assert.equal(titleCarriesYear('פוליסה 120165 - לשנת 2016', 2016), true);
  });
});

// The tax certificate is a part of the short annual report, never a file of
// its own (openspec `migdal-fetch`): the fetch is the two short-report rounds
// only and the wording always says annual reports.
describe('migdal delivery wording', () => {
  it('describes the two fund document types as the short report, without the full report or a tax certificate', () => {
    for (const doc of getProviderSpec('migdal').documents.filter((d) => d.key === 'pension_annual' || d.key === 'study_fund_annual')) {
      assert.match(doc.documentDescriptionHe, /^דוח שנתי מקוצר — /);
      assert.doesNotMatch(doc.documentDescriptionHe, /מלא/);
      assert.doesNotMatch(doc.documentDescriptionHe, /אישור מס/);
    }
  });

  it('always calls the files annual reports', () => {
    const spec = getProviderSpec('migdal');
    // Two pension accounts, one short report each.
    const first = { buffer: Buffer.alloc(0), filename: 'a.pdf', contentType: 'application/pdf', title: 'דוח שנתי מקוצר לעמית -מקפת משלימה - לשנת 2024', kind: 'pension_annual' };
    const second = { ...first, filename: 'b.pdf', title: 'דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024' };
    assert.match(spec.delivery.waConfirmation([first, second], true), /2 דוחות שנתיים של הפנסיה שלך ממגדל/);
    assert.match(spec.delivery.emailSubject([first, second], 2024), /^דוחות שנתיים \(פנסיה\) - מגדל - 2024$/);
    assert.ok(spec.delivery.emailBodyLines([first, second], 2024)[0]!.includes('2 הדוחות השנתיים של הפנסיה'));
    assert.match(spec.delivery.waConfirmation([first], true), /את הדוח השנתי של הפנסיה שלך ממגדל/);
    assert.match(spec.delivery.emailSubject([first], 2024), /^דוח שנתי \(פנסיה\)/);
  });
});

// openspec `document-fetch`, "the lists a site showed stay in the trace": the
// runner notes every list it reads, and the product list is named by its
// report type, because the site loads another product list for each type.
describe('migdal lists of the reports page', () => {
  it('names the product list by its report type', () => {
    assert.equal(productListName('דוח שנתי מקוצר'), 'מוצר (דוח שנתי מקוצר)');
  });

  it('writes the product lists, and no other list, in the error of a download with no file', () => {
    const text = productListsText([
      { list: 'סוג אישור', options: ['דוח שנתי', 'דוח שנתי מקוצר'] },
      { list: 'מוצר (דוח שנתי מקוצר)', options: ['כל המוצרים', 'פנסיה', 'גמל'] },
      { list: 'שנה', options: ['כל השנים', '2025'] },
    ]);
    assert.equal(text, 'the site offered: מוצר (דוח שנתי מקוצר): כל המוצרים · פנסיה · גמל');
  });

  it('says so when no product list was read', () => {
    assert.equal(productListsText([{ list: 'סוג אישור', options: ['דוח שנתי מקוצר'] }]), 'no product list was read');
  });
});
