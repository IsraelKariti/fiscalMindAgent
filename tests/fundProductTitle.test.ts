import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fundProductOfTitle } from '../src/agents/declarationOfCapital/documentFetch/fundProductTitle.js';

// Phoenix and Harel list provident funds and study funds in one group, so the
// product of a downloaded file is read in code from the title of its tax
// certificate, "אישור מס עבור <product>:" (openspec
// `phoenix-provident-fund-kind`). The lines below are the ones the real files
// of 2026-12-24 print.
const reversedLines = (text: string): string =>
  text
    .split('\n')
    .map((line) => [...line].reverse().join(''))
    .join('\n');

describe('fundProductOfTitle', () => {
  it('a study fund title', () => {
    assert.deepEqual(fundProductOfTitle('אישור מס עבור קרן השתלמות:'), { kind: 'study_fund_annual', title: 'קרן השתלמות' });
  });

  it('an investment provident fund title', () => {
    assert.deepEqual(fundProductOfTitle('אישור מס עבור קופת גמל להשקעה:'), { kind: 'pension_annual', title: 'קופת גמל להשקעה' });
  });

  it('a provident fund title', () => {
    assert.deepEqual(fundProductOfTitle('אישור מס עבור קופת גמל:'), { kind: 'pension_annual', title: 'קופת גמל' });
  });

  it('a title with no colon ends at the end of its line', () => {
    assert.deepEqual(fundProductOfTitle('דף 2\nאישור מס עבור קופת גמל\nאישור מס להצהרת הון'), { kind: 'pension_annual', title: 'קופת גמל' });
  });

  it('the same titles with the letters of the line in the opposite order', () => {
    assert.deepEqual(fundProductOfTitle(reversedLines('אישור מס עבור קרן השתלמות:')), { kind: 'study_fund_annual', title: 'קרן השתלמות' });
    assert.deepEqual(fundProductOfTitle(reversedLines('שורה ראשונה\nאישור מס עבור קופת גמל להשקעה:')), {
      kind: 'pension_annual',
      title: 'קופת גמל להשקעה',
    });
  });

  it('runs of spaces inside the title are one space', () => {
    assert.deepEqual(fundProductOfTitle('אישור  מס   עבור  קופת   גמל  להשקעה :'), { kind: 'pension_annual', title: 'קופת גמל להשקעה' });
  });

  it('a study fund file: the company name and "קופת הגמל" elsewhere do not decide', () => {
    const text = [
      'הפניקס פנסיה וגמל בע"מ',
      'א. תשלומים צפויים מקופת הגמל',
      'באתר האינטרנט של קופת הגמל בכתובת www.fnx.co.il',
      'אישור מס עבור קרן השתלמות:',
      'אישור מס להצהרת הון:',
    ].join('\n');
    assert.deepEqual(fundProductOfTitle(text), { kind: 'study_fund_annual', title: 'קרן השתלמות' });
  });

  it('the Harel short report has a heading and no title line: no answer', () => {
    const text = ['תאריך הדוח: 31/12/2025', 'דוח שנתי בקופת הגמל הראל קופת גמל לשנת 2025', 'א. תשלומים צפויים מקופת הגמל'].join('\n');
    assert.equal(fundProductOfTitle(text), null);
  });

  it('the Harel full report heading names three products and is not a title line: no answer', () => {
    const text = ['דוח שנתי מפורט בקופת גמל, בקרן השתלמות ובקופת גמל להשקעה', 'דוח שנתי מרכז לגבי כל החשבונות של העמית/ה בקופת הגמל'].join('\n');
    assert.equal(fundProductOfTitle(text), null);
  });

  it('other certificate lines of the same file are not the title', () => {
    // The Harel certificate also prints "אישור מס להצהרת הון" and "אישור מס על הפקדות … לקופת גמל".
    const text = ['אישור מס להצהרת הון:', ':2025  אישור מס על הפקדות העמית/ה לקופת גמל עבור שנת המס'].join('\n');
    assert.equal(fundProductOfTitle(text), null);
  });

  it('a title that names neither product: no answer', () => {
    assert.equal(fundProductOfTitle('אישור מס עבור ביטוח חיים:'), null);
  });

  it('two titles that agree give that product', () => {
    const text = 'אישור מס עבור קופת גמל להשקעה:\nעמוד 2\nאישור מס עבור קופת גמל להשקעה:';
    assert.deepEqual(fundProductOfTitle(text), { kind: 'pension_annual', title: 'קופת גמל להשקעה' });
  });

  it('two titles that disagree: no answer', () => {
    assert.equal(fundProductOfTitle('אישור מס עבור קרן השתלמות:\nאישור מס עבור קופת גמל להשקעה:'), null);
  });

  it('a title of another product next to a product title does not hide it', () => {
    assert.deepEqual(fundProductOfTitle('אישור מס עבור ביטוח חיים:\nאישור מס עבור קרן השתלמות:'), { kind: 'study_fund_annual', title: 'קרן השתלמות' });
  });

  it('no text at all: no answer', () => {
    assert.equal(fundProductOfTitle(''), null);
  });
});
