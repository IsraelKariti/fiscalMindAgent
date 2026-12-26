import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  altshulerKeyOfTab,
  altshulerTabsToWalk,
  chooseAltshulerReports,
  isPsagotAreaName,
} from '../src/browserRunner/altshulerTabs.js';

// The Altshuler Shaham reports page (openspec `document-fetch`, "The Altshuler
// Shaham download takes every report of every tab except quarterly and
// detailed reports"): every product tab the page shows is walked, and in each
// tab every report is downloaded except a quarterly report and the detailed
// annual report. The five names are the ones the saved production pages of
// 2026-12-25 show, in both tabs.
const FIVE_NAMES = ['דוח רבעון 1', 'דוח רבעון 2', 'דוח רבעון 3', 'דוח שנתי מפורט', 'דוח שנתי מקוצר ואישורי מס'];
const ALL_KEYS = ['pension_annual', 'study_fund_annual', 'other'];

describe('altshuler reports of a tab', () => {
  it('the five names seen give one report, and the reason of each dropped one', () => {
    const { taken, dropped } = chooseAltshulerReports(FIVE_NAMES);
    assert.deepEqual(taken, [{ index: 4, name: 'דוח שנתי מקוצר ואישורי מס' }]);
    assert.deepEqual(dropped, [
      { name: 'דוח רבעון 1', reason: 'part_year' },
      { name: 'דוח רבעון 2', reason: 'part_year' },
      { name: 'דוח רבעון 3', reason: 'part_year' },
      { name: 'דוח שנתי מפורט', reason: 'detailed' },
    ]);
  });

  it('a sixth, unknown name is taken too', () => {
    const { taken } = chooseAltshulerReports([...FIVE_NAMES, 'אישור מס שנתי']);
    assert.deepEqual(taken, [
      { index: 4, name: 'דוח שנתי מקוצר ואישורי מס' },
      { index: 5, name: 'אישור מס שנתי' },
    ]);
  });

  it('a tab with only quarterly and detailed reports gives none', () => {
    assert.deepEqual(chooseAltshulerReports(['דוח רבעון 1', 'דוח רבעון 2', 'דוח שנתי מפורט']).taken, []);
    assert.deepEqual(chooseAltshulerReports([]).taken, []);
  });

  it('two reports with the same name give two reports, one per pension fund', () => {
    const { taken } = chooseAltshulerReports(['דוח שנתי מפורט', 'דוח שנתי מקוצר ואישורי מס', ' דוח שנתי  מקוצר ואישורי מס ']);
    assert.deepEqual(taken, [
      { index: 1, name: 'דוח שנתי מקוצר ואישורי מס' },
      { index: 2, name: 'דוח שנתי מקוצר ואישורי מס' },
    ]);
  });

  it('keeps the place of a report in the list for the click, also after a row with no name', () => {
    assert.deepEqual(chooseAltshulerReports(['', 'דוח שנתי מקוצר ואישורי מס']).taken, [{ index: 1, name: 'דוח שנתי מקוצר ואישורי מס' }]);
  });
});

describe('altshuler tabs to walk', () => {
  it('reads the key from the label of the tab', () => {
    assert.equal(altshulerKeyOfTab('פנסיה'), 'pension_annual');
    assert.equal(altshulerKeyOfTab(' גמל '), 'study_fund_annual');
    assert.equal(altshulerKeyOfTab('ביטוח'), 'other');
    assert.equal(altshulerKeyOfTab('קופת גמל להשקעה'), 'other');
  });

  it('walks the two tabs seen, in page order', () => {
    assert.deepEqual(altshulerTabsToWalk(['גמל', 'פנסיה'], ALL_KEYS), [
      { index: 0, label: 'גמל', key: 'study_fund_annual' },
      { index: 1, label: 'פנסיה', key: 'pension_annual' },
    ]);
  });

  it('walks a third tab like the other two', () => {
    assert.deepEqual(
      altshulerTabsToWalk(['גמל', 'פנסיה', 'ביטוח'], ALL_KEYS).map((t) => [t.index, t.label, t.key]),
      [
        [0, 'גמל', 'study_fund_annual'],
        [1, 'פנסיה', 'pension_annual'],
        [2, 'ביטוח', 'other'],
      ],
    );
  });

  it('walks only the tabs of the keys the session holds', () => {
    // The client agreed to the pension tab only; the key `other` is always sent.
    assert.deepEqual(
      altshulerTabsToWalk(['גמל', 'פנסיה', 'ביטוח'], ['pension_annual', 'other']).map((t) => t.label),
      ['פנסיה', 'ביטוח'],
    );
    assert.deepEqual(altshulerTabsToWalk(['גמל', 'פנסיה'], []), []);
  });

  it('never walks the other area of the page', () => {
    assert.equal(isPsagotAreaName('דוחות תקופתיים – פסגות'), true);
    assert.equal(isPsagotAreaName('דוחות תקופתיים ואישורי מס'), false);
    assert.deepEqual(
      altshulerTabsToWalk(['דוחות תקופתיים – פסגות', 'גמל', 'פנסיה'], ALL_KEYS).map((t) => t.index),
      [1, 2],
    );
  });
});
