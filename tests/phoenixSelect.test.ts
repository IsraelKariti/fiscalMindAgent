import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  choosePhoenixRows,
  pagerOf,
  phoenixKindOfSector,
  phoenixSiteLists,
  phoenixYearsOf,
  selectPhoenixRows,
  skippedDetailedPhoenixRows,
  type PhoenixRow,
} from '../src/browserRunner/phoenix.js';
import { getProviderSpec } from '../src/agents/declarationOfCapital/documentFetch/providers.js';

// Phoenix reports-list selection (openspec `phoenix-fetch`): sector decides the
// kind, the NAME carries the year, quarterly rows and detailed reports ("מפורט"
// / "מלא") are skipped, nothing is deduplicated. Rows below are the owner's
// real list as seen live 2026-11-24.
const row = (dateText: string, name: string, sector: string): PhoenixRow => ({ dateText, name, sector });

const LIST_2024_2023: PhoenixRow[] = [
  row('15.03.2025', 'דוח שנתי מלא 2024', 'גמל והשתלמות'),
  row('15.03.2025', 'דוח שנתי מקוצר ואישור מס 2024', 'גמל והשתלמות'),
  row('15.03.2024', 'דוח שנתי מלא 2023', 'גמל והשתלמות'),
  row('15.03.2024', 'דוח שנתי מקוצר ואישור מס 2023', 'גמל והשתלמות'),
  row('31.12.2023', 'אישור מס ביטוח חיים מקוצר לשנת 2023', 'חיים/פנסיה'),
  row('31.12.2023', 'דוח מפורט לשנת 2023', 'חיים/פנסיה'),
  row('31.12.2023', 'דוח מקוצר לשנת 2023', 'חיים/פנסיה'),
  row('30.09.2023', 'דוח רבעון שלישי לשנת 2023', 'חיים/פנסיה'),
  row('30.06.2023', 'דוח רבעון שני לשנת 2023', 'חיים/פנסיה'),
  row('31.12.2024', 'דוח מפורט לשנת 2024', 'חיים/פנסיה'),
];

describe('phoenix row selection', () => {
  it('maps the sector column to a document kind', () => {
    assert.equal(phoenixKindOfSector('חיים/פנסיה'), 'pension_annual');
    assert.equal(phoenixKindOfSector('גמל והשתלמות'), 'study_fund_annual');
    // The site also has a sector of its own for study funds (seen by the owner on 2026-12-26).
    assert.equal(phoenixKindOfSector('קרן השתלמות'), 'study_fund_annual');
    // A sector with no word the runner knows is downloaded too: the worker reads what the file is.
    assert.equal(phoenixKindOfSector('ביטוח כללי'), 'other');
    // Health and dental sectors are never downloaded.
    assert.equal(phoenixKindOfSector('בריאות'), null);
    assert.equal(phoenixKindOfSector('ביטוח שיניים'), null);
  });

  it('takes a row of any sector except health, and names why each other row is dropped', () => {
    const rows = [
      row('31.12.2025', 'דוח מקוצר לשנת 2025', 'חיים/פנסיה'),
      row('31.12.2025', 'אישור מס פנסיה לשנת 2025', 'חיים/פנסיה'),
      row('31.12.2025', 'אישור שנתי 2025', 'ביטוח כללי'),
      row('31.12.2025', 'דוח שנתי 2025', 'בריאות'),
      row('30.09.2025', 'דוח רבעון שלישי לשנת 2025', 'חיים/פנסיה'),
      row('31.12.2025', 'דוח מפורט לשנת 2025', 'חיים/פנסיה'),
      row('31.12.2024', 'דוח מקוצר לשנת 2024', 'חיים/פנסיה'),
    ];
    const { taken, dropped } = choosePhoenixRows(rows, 2025, ['pension_annual', 'study_fund_annual', 'other']);
    assert.deepEqual(
      taken.map((r) => [r.index, r.kind]),
      [
        [0, 'pension_annual'],
        [1, 'pension_annual'],
        [2, 'other'],
      ],
    );
    assert.deepEqual(
      dropped.map((r) => [r.index, r.reason]),
      [
        [3, 'health'],
        [4, 'part_year'],
        [5, 'detailed'],
        [6, 'other_year'],
      ],
    );
  });

  it('study fund 2024: only the short גמל והשתלמות row named 2024, the full report skipped', () => {
    const picked = selectPhoenixRows(LIST_2024_2023, 2024, ['study_fund_annual']);
    assert.deepEqual(
      picked.map((r) => [r.index, r.name, r.kind]),
      [[1, 'דוח שנתי מקוצר ואישור מס 2024', 'study_fund_annual']],
    );
  });

  it('pension 2023: the short report and the tax certificate; detailed and quarterly rows skipped', () => {
    const picked = selectPhoenixRows(LIST_2024_2023, 2023, ['pension_annual']);
    assert.deepEqual(
      picked.map((r) => r.name),
      ['אישור מס ביטוח חיים מקוצר לשנת 2023', 'דוח מקוצר לשנת 2023'],
    );
    assert.ok(picked.every((r) => r.kind === 'pension_annual'));
  });

  it('a sector whose only annual row is the detailed report delivers nothing', () => {
    // Pension 2024 in the real list: only "דוח מפורט לשנת 2024".
    assert.deepEqual(selectPhoenixRows(LIST_2024_2023, 2024, ['pension_annual']), []);
    // What the log line names: the detailed rows of the tax year only, never a quarterly row.
    assert.deepEqual(
      skippedDetailedPhoenixRows(LIST_2024_2023, 2024, ['pension_annual', 'study_fund_annual']).map((r) => r.name),
      ['דוח שנתי מלא 2024', 'דוח מפורט לשנת 2024'],
    );
    assert.deepEqual(skippedDetailedPhoenixRows(LIST_2024_2023, 2023, ['pension_annual']).map((r) => r.name), ['דוח מפורט לשנת 2023']);
  });

  it('the year comes from the name, never from the date column', () => {
    // Dated 15.03.2025 but named 2024 → taken for 2024, while nothing dated
    // 2024 whose name says 2023 is taken for 2024.
    const picked = selectPhoenixRows(LIST_2024_2023, 2024, ['pension_annual', 'study_fund_annual']);
    assert.deepEqual(picked.map((r) => r.name), ['דוח שנתי מקוצר ואישור מס 2024']);
    assert.equal(picked[0]!.dateText, '15.03.2025');
    // Dated 31.12.2023 and named 2023 → taken for 2023, not for 2024.
    const dated2023 = [row('31.12.2024', 'דוח מקוצר לשנת 2023', 'חיים/פנסיה')];
    assert.equal(selectPhoenixRows(dated2023, 2024, ['pension_annual']).length, 0);
    assert.equal(selectPhoenixRows(dated2023, 2023, ['pension_annual']).length, 1);
  });

  it('both types pending but only one agreed: the other sector is left alone', () => {
    const picked = selectPhoenixRows(LIST_2024_2023, 2023, ['study_fund_annual']);
    assert.deepEqual(picked.map((r) => r.name), ['דוח שנתי מקוצר ואישור מס 2023']);
    assert.equal(selectPhoenixRows(LIST_2024_2023, 2023, []).length, 0);
  });

  it('identical names are kept — one row per policy', () => {
    const twoPolicies = [row('31.12.2016', 'דוח מקוצר לשנת 2016', 'חיים/פנסיה'), row('31.12.2016', 'דוח מקוצר לשנת 2016', 'חיים/פנסיה')];
    assert.equal(selectPhoenixRows(twoPolicies, 2016, ['pension_annual']).length, 2);
  });
});

// The page bar (openspec `phoenix-fetch`): the site marked the current page
// with a border, and marks it with a bold inner element since late 2026. In
// the production download of 2026-12-24 no button had a border, so the walk
// stopped after page 1 of 11.
describe('phoenix page bar', () => {
  const button = (number: number, mark: 'bold' | 'border' | 'none' = 'none') => ({
    number,
    borderWidth: mark === 'border' ? 1 : 0,
    bold: mark === 'bold',
  });

  it('reads the current page from the bold mark, with no border anywhere', () => {
    assert.deepEqual(pagerOf([button(1, 'bold'), button(2), button(3), button(11)]), { current: 1, last: 11 });
    assert.deepEqual(pagerOf([button(1), button(4), button(5, 'bold'), button(6), button(11)]), { current: 5, last: 11 });
  });

  it('reads the current page from the border when no button is bold', () => {
    assert.deepEqual(pagerOf([button(1), button(2, 'border'), button(3)]), { current: 2, last: 3 });
  });

  it('prefers the single bold button over the border', () => {
    assert.deepEqual(pagerOf([button(1, 'border'), button(2, 'bold'), button(3, 'border')]), { current: 2, last: 3 });
  });

  it('gives no current page when no mark names a single button', () => {
    assert.deepEqual(pagerOf([button(1), button(2), button(3)]), { current: null, last: 3 });
    assert.deepEqual(pagerOf([button(1, 'bold'), button(2, 'bold')]), { current: null, last: 2 });
  });

  it('is on the only page of a bar of one number, and has no pages without a bar', () => {
    assert.deepEqual(pagerOf([button(1)]), { current: 1, last: 1 });
    assert.deepEqual(pagerOf([]), { current: null, last: null });
  });
});

// A year choice of the filter panel looks like a page button (a number, the
// same text class, bold when chosen). On the saved page of the production
// download of 2026-12-24 the page read "2026, 2025, 2024, 1, 2, 3, 11", so the
// last page was 2026 and the walk could never end.
describe('phoenix page bar next to the year filter', () => {
  const pageButton = (number: number, bold = false) => ({ number, borderWidth: 0, bold });
  const yearChoice = (number: number, bold = false) => ({ number, borderWidth: 0, bold, inFilter: true });

  it('never counts a year choice as a page', () => {
    const buttons = [yearChoice(2026), yearChoice(2025), yearChoice(2024), pageButton(1, true), pageButton(2), pageButton(3), pageButton(11)];
    assert.deepEqual(pagerOf(buttons), { current: 1, last: 11 });
  });

  it('reads the current page when a year is chosen and bold too', () => {
    const buttons = [yearChoice(2026), yearChoice(2025, true), yearChoice(2024), pageButton(1, true), pageButton(2)];
    assert.deepEqual(pagerOf(buttons), { current: 1, last: 2 });
  });

  it('has no pages when the filtered list has no bar', () => {
    assert.deepEqual(pagerOf([yearChoice(2026), yearChoice(2025, true), yearChoice(2024)]), { current: null, last: null });
  });
});

// The year filter (openspec `phoenix-fetch`): the year group is the group of
// the filter panel whose choices hold a year. The labels below are the saved
// page of the production download of 2026-12-24.
describe('phoenix filter panel', () => {
  const SECTIONS = ['כל התחומים', 'חיים/פנסיה', 'ביטוח בריאות', 'גמל והשתלמות'];
  const TYPES = ['כל הסוגים', 'דוחות', 'אישורי מס'];
  const YEARS = ['כל השנים', '2026', '2025', '2024'];

  it('reads the years of the year group, and none from the other groups', () => {
    assert.deepEqual(phoenixYearsOf(YEARS), [2026, 2025, 2024]);
    assert.deepEqual(phoenixYearsOf(SECTIONS), []);
    assert.deepEqual(phoenixYearsOf(TYPES), []);
  });

  it('takes a label that is exactly four digits, with spaces around it', () => {
    assert.deepEqual(phoenixYearsOf([' 2023 ', 'שנת 2022', '20255', '202', '']), [2023]);
  });

  it('gives one list per group for the trace, named by its title', () => {
    assert.deepEqual(
      phoenixSiteLists([
        { title: 'תחום', labels: SECTIONS },
        { title: 'סוג', labels: TYPES },
        { title: 'שנה', labels: [...YEARS, ''] },
      ]),
      [
        { list: 'תחום', options: SECTIONS },
        { list: 'סוג', options: TYPES },
        { list: 'שנה', options: YEARS },
      ],
    );
  });

  it('names a group with no title by its place', () => {
    assert.deepEqual(phoenixSiteLists([{ title: ' ', labels: ['כל השנים', '2025'] }]), [{ list: 'סינון 1', options: ['כל השנים', '2025'] }]);
  });
});

describe('phoenix provider spec', () => {
  const spec = getProviderSpec('phoenix');
  const type = (key: string) => spec.documents.find((d) => d.key === key)!;

  it('matches Phoenix checklist rows by name and tells pension from study fund', () => {
    assert.ok(type('study_fund_annual').matchesRequiredDocument({ name: 'אישור יתרת קרן השתלמות ליום 31.12.2025 — הפניקס' }));
    assert.ok(!type('pension_annual').matchesRequiredDocument({ name: 'אישור יתרת קרן השתלמות ליום 31.12.2025 — הפניקס' }));
    assert.ok(type('pension_annual').matchesRequiredDocument({ name: 'אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — הפניקס פנסיה וגמל' }));
    assert.ok(!type('study_fund_annual').matchesRequiredDocument({ name: 'אישור יתרת קרן השתלמות ליום 31.12.2025 — הראל' }));
    assert.ok(!type('pension_annual').matchesRequiredDocument({ name: 'אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — אלטשולר שחם' }));
  });

  it('labels and wording carry the on-site report name and the products', () => {
    const docs = [
      // Two study funds, each with the same short report name.
      { buffer: Buffer.alloc(0), filename: 'a.pdf', contentType: 'application/pdf', title: 'דוח שנתי מקוצר ואישור מס 2024', kind: 'study_fund_annual' },
      { buffer: Buffer.alloc(0), filename: 'b.pdf', contentType: 'application/pdf', title: 'דוח שנתי מקוצר ואישור מס 2024', kind: 'study_fund_annual' },
    ];
    assert.equal(spec.delivery.fileLabel(docs[0]!, 2024), 'דוח שנתי מקוצר ואישור מס 2024 — הפניקס 2024');
    assert.match(spec.delivery.waConfirmation(docs, true), /2 דוחות שנתיים של קרן ההשתלמות שלך מהפניקס/);
    assert.match(spec.delivery.emailSubject(docs, 2024), /קרן השתלמות.*הפניקס.*2024/);
    const body = spec.delivery.emailBodyLines(docs, 2024);
    assert.ok(body.some((l) => l.includes('דוח שנתי מקוצר ואישור מס 2024')));
    const mixed = [docs[0]!, { ...docs[1]!, title: 'דוח מקוצר לשנת 2024', kind: 'pension_annual' }];
    assert.match(spec.delivery.waConfirmation(mixed, false), /קרן ההשתלמות והפנסיה/);
  });
});
