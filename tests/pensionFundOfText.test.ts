import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { namesSupplementaryFund, pensionFundOfText } from '../src/agents/declarationOfCapital/documentFetch/pensionFundOfText.js';

// Which of a client's two pension funds a file is (openspec `document-fetch`,
// "A pension fund file goes to the item of its own fund when the list holds
// two"): the comprehensive fund ("מקיפה") or the supplementary one ("משלימה",
// also printed "כללית"). Hand-written text only.
const lettersReversed = (text: string): string =>
  text
    .split('\n')
    .map((line) => [...line].reverse().join(''))
    .join('\n');
const wordsReversed = (text: string): string =>
  text
    .split('\n')
    .map((line) => line.split(' ').reverse().join(' '))
    .join('\n');
const threeWays = (text: string): string[] => [text, wordsReversed(text), lettersReversed(text)];

describe('pensionFundOfText', () => {
  it('a fund name with "משלימה" is the supplementary fund', () => {
    for (const text of threeWays('דוח שנתי מקוצר\nשם קרן הפנסיה: הפניקס פנסיה משלימה')) assert.equal(pensionFundOfText(text), 'supplementary');
  });

  it('the Menora name: a new general fund, "מנורה מבטחים משלימה"', () => {
    for (const text of threeWays('שם קרן הפנסיה: קרן הפנסיה חדשה כללית - "מנורה מבטחים משלימה"')) {
      assert.equal(pensionFundOfText(text), 'supplementary');
    }
  });

  it('a comprehensive fund name', () => {
    for (const text of threeWays('שם קרן הפנסיה: הפניקס פנסיה מקיפה\nאישור מס להצהרת הון:')) assert.equal(pensionFundOfText(text), 'comprehensive');
  });

  it('a fund name with no word of either kind is the comprehensive fund', () => {
    assert.equal(pensionFundOfText('שם קרן הפנסיה: מנורה מבטחים פנסיה'), 'comprehensive');
  });

  it('no fund name line: the title of the annual report names the fund by a known word', () => {
    assert.equal(pensionFundOfText('דוח שנתי מקוצר לעמית -מקפת משלימה - לשנת 2024'), 'supplementary');
    assert.equal(pensionFundOfText('דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024'), 'comprehensive');
    assert.equal(pensionFundOfText('דוח שנתי לעמית בקרן הפנסיה מקיפה לשנת 2025'), 'comprehensive');
    // A title that names no known word gives no answer: the name of the fund is not known.
    assert.equal(pensionFundOfText('דו"ח שנתי לעמית בקרן הפנסיה החדשה לשנת 2025'), null);
  });

  it('the fund name line decides before the title', () => {
    assert.equal(pensionFundOfText('דוח שנתי לעמית בקרן הפנסיה מקיפה\nשם קרן הפנסיה: הראל פנסיה כללית'), 'supplementary');
  });

  it('two fund name lines of two kinds give no answer', () => {
    assert.equal(pensionFundOfText('שם קרן הפנסיה: הראל פנסיה מקיפה\nשם קרן הפנסיה: הראל פנסיה משלימה'), null);
  });

  it('a file with no fund line, and an empty text, give no answer', () => {
    assert.equal(pensionFundOfText('שם חברת הביטוח: הפניקס חברה לביטוח\nאישור מס להצהרת הון:'), null);
    assert.equal(pensionFundOfText(''), null);
  });
});

describe('namesSupplementaryFund', () => {
  it('a list item name with "משלימה" or "כללית" names the supplementary fund', () => {
    assert.equal(namesSupplementaryFund('קרן פנסיה משלימה — מגדל'), true);
    assert.equal(namesSupplementaryFund('קרן פנסיה כללית — הראל'), true);
    assert.equal(namesSupplementaryFund('קרן פנסיה מקיפה — מגדל'), false);
    assert.equal(namesSupplementaryFund('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — מגדל'), false);
  });
});
