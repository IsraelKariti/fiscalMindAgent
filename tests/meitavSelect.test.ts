import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MEITAV_PHONE_PREFIXES,
  chooseMeitavRows,
  meitavKindOf,
  meitavSiteLists,
  normalizeMeitavTitle,
  selectMeitavRows,
  skippedDetailedMeitavTitles,
  splitMeitavPhone,
  type MeitavRow,
} from '../src/browserRunner/meitav.js';

// Meitav phone split and row selection (openspec `meitav-fetch`). Row titles
// below are the owner's real rows as seen live 2026-11-24.
const row = (index: number, title: string): MeitavRow => ({ index, title });

describe('meitav phone split', () => {
  it('converts the international form and strips spaces and dashes', () => {
    assert.deepEqual(splitMeitavPhone('972501234567'), { prefix: '050', digits: '1234567' });
    assert.deepEqual(splitMeitavPhone('+972-50-123 4567'), { prefix: '050', digits: '1234567' });
    assert.deepEqual(splitMeitavPhone('050-1234567'), { prefix: '050', digits: '1234567' });
  });

  it('accepts every prefix the form offers', () => {
    for (const prefix of MEITAV_PHONE_PREFIXES) {
      assert.deepEqual(splitMeitavPhone(`${prefix}7654321`), { prefix, digits: '7654321' });
    }
  });

  it('rejects a landline prefix and a wrong length before the site is touched', () => {
    assert.throws(() => splitMeitavPhone('035551234'), /prefix/);
    assert.throws(() => splitMeitavPhone('0561234567'), /prefix/);
    assert.throws(() => splitMeitavPhone('050123456'), /7 digits/);
    assert.throws(() => splitMeitavPhone('05012345678'), /7 digits/);
  });
});

describe('meitav card kinds', () => {
  it('reads the kind from the card header, never from the row title', () => {
    assert.equal(meitavKindOf('פנסיה'), 'pension_annual');
    assert.equal(meitavKindOf('קופת גמל להשקעה'), 'pension_annual');
    assert.equal(meitavKindOf('קרן השתלמות'), 'study_fund_annual');
    assert.equal(meitavKindOf('השתלמות'), 'study_fund_annual');
    // A card with a header nobody has seen is downloaded, never skipped: the worker reads its files.
    assert.equal(meitavKindOf('חיסכון לכל ילד'), 'other');
    assert.equal(meitavKindOf(''), 'other');
    // A health or dental card is never downloaded.
    assert.equal(meitavKindOf('ביטוח בריאות'), null);
  });
});

describe('meitav row selection', () => {
  it('keeps only the short annual report of the year, tagged by the card', () => {
    const rows = [row(0, 'דוח שנתי מפורט דצמבר 2023'), row(1, 'דוח שנתי מקוצר דצמבר 2023')];
    assert.deepEqual(selectMeitavRows(rows, 2023, 'pension_annual'), [
      { index: 1, title: 'דוח שנתי מקוצר דצמבר 2023', kind: 'pension_annual' },
    ]);
  });

  it('never takes the detailed report, also when it is the only annual report of the year', () => {
    const rows = [row(0, ' דוח שנתי  מפורט דצמבר 2023 '), row(1, 'דוח רבעוני ספטמבר 2023'), row(2, 'דוח שנתי מפורט דצמבר 2022')];
    assert.deepEqual(selectMeitavRows(rows, 2023, 'pension_annual'), []);
    // What the log line names: the detailed report of the tax year only.
    assert.deepEqual(skippedDetailedMeitavTitles(rows, 2023), ['דוח שנתי מפורט דצמבר 2023']);
    assert.deepEqual(skippedDetailedMeitavTitles([row(0, 'דוח שנתי מקוצר דצמבר 2023')], 2023), []);
  });

  it('skips quarterly reports and a title that does not carry the tax year', () => {
    const rows = [row(0, 'דוח רבעוני ספטמבר 2026'), row(1, 'דוח שנתי מפורט דצמבר 2022'), row(2, 'דוח שנתי מקוצר דצמבר 2023')];
    assert.deepEqual(
      selectMeitavRows(rows, 2023, 'pension_annual').map((r) => r.index),
      [2],
    );
    assert.equal(selectMeitavRows([row(0, 'דוח רבעוני יוני 2023')], 2023, 'pension_annual').length, 0);
  });

  it('downloads two rows with the same title inside one card: a title never drops a row', () => {
    // Two pension funds (comprehensive and supplementary) can stand in one card, each with its own short report.
    const rows = [row(0, 'דוח שנתי מקוצר דצמבר 2023'), row(3, 'דוח שנתי מקוצר דצמבר 2023')];
    assert.deepEqual(
      selectMeitavRows(rows, 2023, 'pension_annual').map((r) => r.index),
      [0, 3],
    );
    // The same rows read again give the same answer: the choice remembers nothing.
    assert.equal(selectMeitavRows(rows, 2023, 'pension_annual').length, 2);
  });

  it('gives each of two cards with the same title its own file', () => {
    // Two pension funds, one card each.
    const first = selectMeitavRows([row(0, 'דוח שנתי מקוצר דצמבר 2025')], 2025, 'pension_annual');
    const second = selectMeitavRows([row(4, 'דוח שנתי מקוצר דצמבר 2025')], 2025, 'pension_annual');
    assert.deepEqual([...first, ...second].map((r) => r.index), [0, 4]);
  });

  it('takes a row with another name, and drops the detailed and the quarterly rows with their reasons', () => {
    const rows = [
      row(0, 'דוח שנתי מפורט דצמבר 2025'),
      row(1, 'דוח שנתי מקוצר דצמבר 2025'),
      row(2, 'אישור מס 2025'),
      row(3, 'דוח רבעוני ספטמבר 2025'),
      row(4, 'דוח שנתי מקוצר דצמבר 2024'),
    ];
    const { taken, dropped } = chooseMeitavRows(rows, 2025, 'pension_annual');
    assert.deepEqual(taken.map((r) => r.title), ['דוח שנתי מקוצר דצמבר 2025', 'אישור מס 2025']);
    assert.deepEqual(dropped, [
      { title: 'דוח שנתי מפורט דצמבר 2025', reason: 'detailed' },
      { title: 'דוח רבעוני ספטמבר 2025', reason: 'part_year' },
      { title: 'דוח שנתי מקוצר דצמבר 2024', reason: 'other_year' },
    ]);
  });

  it('gives the rows of a card with an unknown header the kind "other"', () => {
    const kind = meitavKindOf('חיסכון לכל ילד')!;
    assert.deepEqual(selectMeitavRows([row(0, 'דוח שנתי מקוצר דצמבר 2025')], 2025, kind), [
      { index: 0, title: 'דוח שנתי מקוצר דצמבר 2025', kind: 'other' },
    ]);
  });

  it('normalizes the title whitespace and keeps the row index for the click', () => {
    assert.equal(normalizeMeitavTitle('  דוח שנתי  מקוצר דצמבר 2023 '), 'דוח שנתי מקוצר דצמבר 2023');
    const picked = selectMeitavRows([row(4, ' דוח שנתי  מקוצר דצמבר 2023 ')], 2023, 'study_fund_annual');
    assert.deepEqual(picked, [{ index: 4, title: 'דוח שנתי מקוצר דצמבר 2023', kind: 'study_fund_annual' }]);
  });
});

// openspec `document-fetch`, "the lists a site showed stay in the trace": the
// years and every card of the page with the reports it lists, also the cards
// and the reports the download never takes.
describe('meitav lists of the reports page', () => {
  it('lists the years, then every card with its header and the name of every report', () => {
    const lists = meitavSiteLists(['2026', '2025'], 2025, [
      { header: 'קרן השתלמות', rows: [{ index: 0, title: 'דוח שנתי מקוצר  2025' }, { index: 1, title: 'דוח רבעוני יוני 2025' }] },
      { header: 'פנסיה', rows: [{ index: 2, title: 'דוח שנתי מפורט 2025' }] },
    ]);
    assert.deepEqual(lists, [
      { list: 'שנה', options: ['2026', '2025'] },
      { list: 'כרטיס 1 של 2025: קרן השתלמות', options: ['דוח שנתי מקוצר 2025', 'דוח רבעוני יוני 2025'] },
      { list: 'כרטיס 2 של 2025: פנסיה', options: ['דוח שנתי מפורט 2025'] },
    ]);
  });

  it('still lists a card with no report, and a card with no header', () => {
    const lists = meitavSiteLists(['2025'], 2025, [
      { header: 'קופת גמל להשקעה', rows: [] },
      { header: '', rows: [{ index: 0, title: 'דוח שנתי מקוצר 2025' }] },
    ]);
    assert.deepEqual(lists.slice(1), [
      { list: 'כרטיס 1 של 2025: קופת גמל להשקעה', options: ['אין דוחות בכרטיס'] },
      { list: 'כרטיס 2 של 2025: בלי כותרת', options: ['דוח שנתי מקוצר 2025'] },
    ]);
  });
});
