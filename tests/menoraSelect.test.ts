import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseMenoraRows,
  menoraKindOf,
  menoraSectorsToTick,
  normalizeMenoraPhone,
  parseMenoraRowLabel,
  selectMenoraRows,
  type MenoraRow,
} from '../src/browserRunner/menora.js';

// Menora phone normalization and row selection (openspec `menora-fetch`). The
// pension label below is the owner's real row as seen live 2026-11-24; the
// study-fund and insurance labels are invented in the same shape.
const row = (index: number, label: string): MenoraRow => ({ index, label });
const PENSION_2018 = 'סוג הדוח: דוח שנתי מקוצר שנה: 2018 מוצר: מנורה מבטחים פנסיה מקיפה תחום פנסיה';
const STUDY_2018 = 'סוג הדוח: דוח שנתי מקוצר שנה: 2018 מוצר: מנורה מבטחים השתלמות תחום גמל והשתלמות';
const LIFE_2018 = 'סוג הדוח: דוח שנתי מקוצר שנה: 2018 מוצר: מנורה מבטחים ביטוח מנהלים תחום ביטוח חיים';

describe('menora phone normalization', () => {
  it('converts the international form and strips spaces, dashes and a plus', () => {
    assert.equal(normalizeMenoraPhone('972501234567'), '0501234567');
    assert.equal(normalizeMenoraPhone('+972-50-123 4567'), '0501234567');
    assert.equal(normalizeMenoraPhone('050-1234567'), '0501234567');
  });

  it('leaves a local number unchanged', () => {
    assert.equal(normalizeMenoraPhone('0501234567'), '0501234567');
  });
});

describe('menora row label', () => {
  it('splits the aria-label into type, year, product and sector', () => {
    assert.deepEqual(parseMenoraRowLabel(PENSION_2018), {
      type: 'דוח שנתי מקוצר',
      year: '2018',
      product: 'מנורה מבטחים פנסיה מקיפה',
      sector: 'פנסיה',
    });
    assert.equal(parseMenoraRowLabel('דוח צבירות פנסיה מנורה מבטחים פנסיה מקיפה'), null);
  });

  it('reads the kind from the sector, never from the title', () => {
    assert.equal(menoraKindOf('פנסיה'), 'pension_annual');
    assert.equal(menoraKindOf('גמל והשתלמות'), 'study_fund_annual');
    // "ביטוח חיים" does not say what a file is: the worker reads the file.
    assert.equal(menoraKindOf('ביטוח חיים'), 'other');
    // A sector nobody mapped is downloaded too, never dropped.
    assert.equal(menoraKindOf('חיסכון ארוך טווח'), 'other');
    // Health and dental rows are never downloaded.
    assert.equal(menoraKindOf('ביטוח בריאות'), null);
    assert.equal(menoraKindOf('שיניים'), null);
  });
});

// One filter, three sectors by name (openspec `menora-fetch`; owner, 2026-12-26).
describe('menora sectors to tick', () => {
  const FIVE_SEEN = ['כל התחומים', 'פנסיה', 'גמל והשתלמות', 'ביטוח חיים', 'ביטוח בריאות'];

  it('ticks three of the five sectors seen on the site', () => {
    assert.deepEqual(menoraSectorsToTick(FIVE_SEEN), { ticked: ['פנסיה', 'גמל והשתלמות', 'ביטוח חיים'], missing: [] });
  });

  it('ticks two and reports the missing one when the list has no life insurance sector', () => {
    assert.deepEqual(menoraSectorsToTick(['כל התחומים', 'פנסיה', 'גמל והשתלמות', 'ביטוח בריאות']), {
      ticked: ['פנסיה', 'גמל והשתלמות'],
      missing: ['ביטוח חיים'],
    });
  });

  it('fails, naming the labels seen, when a required sector is missing', () => {
    assert.throws(
      () => menoraSectorsToTick(['כל התחומים', 'גמל והשתלמות', 'ביטוח חיים']),
      (err: Error) => /פנסיה/.test(err.message) && /כל התחומים, גמל והשתלמות, ביטוח חיים/.test(err.message),
    );
  });
});

describe('menora row selection', () => {
  it('keeps the pension row of the year, titled by its type, year and product', () => {
    assert.deepEqual(selectMenoraRows([row(0, PENSION_2018)], 2018), [
      { index: 0, title: 'דוח שנתי מקוצר 2018 — מנורה מבטחים פנסיה מקיפה', kind: 'pension_annual', sector: 'פנסיה' },
    ]);
  });

  it('takes a life insurance row of the year with the kind "other", and skips a row of another year', () => {
    const rows = [row(0, PENSION_2018), row(1, STUDY_2018), row(2, LIFE_2018)];
    assert.deepEqual(
      selectMenoraRows(rows, 2018).map((r) => [r.index, r.kind, r.sector]),
      [
        [0, 'pension_annual', 'פנסיה'],
        [1, 'study_fund_annual', 'גמל והשתלמות'],
        [2, 'other', 'ביטוח חיים'],
      ],
    );
    assert.equal(selectMenoraRows(rows, 2019).length, 0);
  });

  it('takes two pension rows with different products', () => {
    const SUPPLEMENTARY_2018 = 'סוג הדוח: דוח שנתי מקוצר שנה: 2018 מוצר: מנורה מבטחים משלימה תחום פנסיה';
    assert.deepEqual(
      selectMenoraRows([row(0, PENSION_2018), row(1, SUPPLEMENTARY_2018)], 2018).map((r) => [r.index, r.kind]),
      [
        [0, 'pension_annual'],
        [1, 'pension_annual'],
      ],
    );
  });

  it('answers the dropped rows with their reasons', () => {
    const HEALTH_2018 = 'סוג הדוח: דוח שנתי מקוצר שנה: 2018 מוצר: מנורה מבטחים בריאות תחום ביטוח בריאות';
    const PENSION_2017 = PENSION_2018.replace('2018', '2017');
    const { taken, dropped } = chooseMenoraRows([row(0, PENSION_2018), row(1, HEALTH_2018), row(2, PENSION_2017)], 2018);
    assert.deepEqual(taken.map((r) => r.index), [0]);
    assert.deepEqual(dropped.map((r) => r.reason), ['health', 'other_year']);
  });

  it('downloads two rows with the same title: a title never drops a row', () => {
    assert.deepEqual(
      selectMenoraRows([row(0, PENSION_2018), row(3, PENSION_2018)], 2018).map((r) => r.index),
      [0, 3],
    );
    // The same rows read again give the same answer: the choice remembers nothing.
    assert.equal(selectMenoraRows([row(0, PENSION_2018), row(3, PENSION_2018)], 2018).length, 2);
  });
});
