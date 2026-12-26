import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { productOfText } from '../src/agents/declarationOfCapital/documentFetch/productOfText.js';

// The product of a downloaded file, read from its text (openspec
// `document-fetch`, "What a downloaded file is, is decided from the file when
// its place does not say"; `phoenix-fetch`, "The product of a Phoenix file of
// the pension sector is read from the file"). Hand-written text only, with the
// marks the real reports print.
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
/** The same text the three ways a PDF can give it. */
const threeWays = (text: string): string[] => [text, wordsReversed(text), lettersReversed(text)];

const STUDY_FUND = ['הפניקס פנסיה וגמל', 'תשלומים צפויים מקופת הגמל', 'אישור מס עבור קרן השתלמות:', 'אישור מס להצהרת הון:'].join('\n');
const PROVIDENT_FUND = ['הראל פנסיה וגמל', 'אישור מס עבור קופת גמל:', 'אישור מס להצהרת הון:'].join('\n');
const INVESTMENT_PROVIDENT_FUND = ['אישור מס עבור קופת גמל להשקעה:', 'אישור מס להצהרת הון:'].join('\n');
const PENSION_FUND = ['דוח שנתי לעמית בקרן הפנסיה לשנת 2025', 'שם קרן הפנסיה: הפניקס פנסיה מקיפה', 'אישור מס להצהרת הון:'].join('\n');
const PENSION_FUND_BY_TITLE = ['דוח שנתי לעמית בקרן הפנסיה החדשה לשנת 2025', 'תשלומים צפויים מקרן הפנסיה'].join('\n');
const MANAGERS_INSURANCE = ['דוח שנתי מקוצר למבוטח', 'שם חברת הביטוח: הפניקס חברה לביטוח', 'שם המבוטח: ישראל ישראלי', 'אישור מס להצהרת הון:'].join('\n');
const MANAGERS_INSURANCE_BY_WORDS = ['סך ההפקדות לפוליסות ביטוח חיים הכוללות חיסכון עד ליום 31.12.2025'].join('\n');
const NO_SAVINGS_BY_WORDS = ['דוח שנתי למבוטח בביטוח חיים/אבדן כושר עבודה (ללא מרכיב חיסכון)', 'שם חברת הביטוח: הפניקס חברה לביטוח'].join('\n');
const NO_SAVINGS_BY_TITLE = ['אישור מס על תשלום פרמיה לשנת 2025', 'שם חברת הביטוח: הפניקס חברה לביטוח', 'פרמיה ששולמה: 2,140'].join('\n');

describe('productOfText', () => {
  it('a study fund title', () => {
    for (const text of threeWays(STUDY_FUND)) assert.deepEqual(productOfText(text), { product: 'study_fund', words: 'קרן השתלמות' });
  });

  it('a provident fund title, and an investment provident fund title', () => {
    for (const text of threeWays(PROVIDENT_FUND)) assert.deepEqual(productOfText(text), { product: 'provident_fund', words: 'קופת גמל' });
    for (const text of threeWays(INVESTMENT_PROVIDENT_FUND)) {
      assert.deepEqual(productOfText(text), { product: 'provident_fund', words: 'קופת גמל להשקעה' });
    }
  });

  it('the company name and the words "קופת הגמל" outside the title decide nothing', () => {
    assert.equal(productOfText('הפניקס פנסיה וגמל בע"מ\nתשלומים צפויים מקופת הגמל'), null);
    assert.equal(productOfText(STUDY_FUND)?.product, 'study_fund');
  });

  it('a pension fund file: the fund name line, or the title of its annual report', () => {
    for (const text of threeWays(PENSION_FUND)) assert.deepEqual(productOfText(text), { product: 'pension_fund', words: 'שם קרן הפנסיה' });
    for (const text of threeWays(PENSION_FUND_BY_TITLE)) {
      assert.deepEqual(productOfText(text), { product: 'pension_fund', words: 'דוח שנתי לעמית בקרן הפנסיה' });
    }
    // The line of the spec, as a Phoenix file of the pension sector gives it.
    assert.equal(productOfText('מקיפה פנסיה הפניקס :הפנסיה קרן שם')?.product, 'pension_fund');
  });

  it('a managers insurance file: the insurance company line with the certificate title, or the savings policy words', () => {
    for (const text of threeWays(MANAGERS_INSURANCE)) {
      assert.deepEqual(productOfText(text), { product: 'managers_insurance', words: 'שם חברת הביטוח + אישור מס להצהרת הון' });
    }
    for (const text of threeWays(MANAGERS_INSURANCE_BY_WORDS)) {
      assert.deepEqual(productOfText(text), { product: 'managers_insurance', words: 'ביטוח חיים הכוללות חיסכון' });
    }
  });

  it('an insurance company line with no certificate title decides nothing', () => {
    assert.equal(productOfText('שם חברת הביטוח: הפניקס חברה לביטוח\nדוח שנתי מקוצר'), null);
  });

  it('life insurance with no savings: both marks, decided before anything else', () => {
    for (const text of threeWays(NO_SAVINGS_BY_WORDS)) {
      assert.deepEqual(productOfText(text), { product: 'life_insurance_no_savings', words: 'ללא מרכיב חיסכון' });
    }
    for (const text of threeWays(NO_SAVINGS_BY_TITLE)) {
      assert.deepEqual(productOfText(text), { product: 'life_insurance_no_savings', words: 'אישור מס על תשלום פרמיה' });
    }
    // The words win also over a certificate title and a pension fund line.
    assert.equal(productOfText(`${PENSION_FUND}\nכיסוי ביטוחי ללא מרכיב חיסכון`)?.product, 'life_insurance_no_savings');
  });

  it('a premium certificate title next to the capital declaration title is no risk policy', () => {
    assert.equal(productOfText(`אישור מס על תשלום פרמיה\n${MANAGERS_INSURANCE}`)?.product, 'managers_insurance');
  });

  it('marks of a pension fund and of an insurance company together give no answer', () => {
    for (const text of threeWays(`${PENSION_FUND}\nשם חברת הביטוח: הפניקס חברה לביטוח`)) assert.equal(productOfText(text), null);
  });

  it('two titles that name different products give no answer', () => {
    assert.equal(productOfText(`${STUDY_FUND}\n${INVESTMENT_PROVIDENT_FUND}`), null);
    // Two titles of one product agree.
    assert.equal(productOfText(`${PROVIDENT_FUND}\n${INVESTMENT_PROVIDENT_FUND}`)?.product, 'provident_fund');
  });

  it('a file with no mark, and an empty text, give no answer', () => {
    assert.equal(productOfText('דוח מקוצר לשנת 2025\nיתרת הכספים בחשבונך 41,275.18'), null);
    assert.equal(productOfText(''), null);
    assert.equal(productOfText('  \n '), null);
  });

  it('the same text always gives the same answer', () => {
    assert.deepEqual(productOfText(MANAGERS_INSURANCE), productOfText(MANAGERS_INSURANCE));
  });

  it('the returned words hold no digit and no name of a person', () => {
    const texts = [STUDY_FUND, PROVIDENT_FUND, INVESTMENT_PROVIDENT_FUND, PENSION_FUND, PENSION_FUND_BY_TITLE, MANAGERS_INSURANCE, MANAGERS_INSURANCE_BY_WORDS, NO_SAVINGS_BY_WORDS, NO_SAVINGS_BY_TITLE];
    for (const text of texts.flatMap(threeWays)) {
      const words = productOfText(text)!.words;
      assert.doesNotMatch(words, /\d/, words);
      assert.equal(words.includes('ישראל'), false, words);
    }
    // A title followed by a number and a name keeps only the product words.
    assert.deepEqual(productOfText('אישור מס עבור קרן השתלמות 2025 ישראל ישראלי'), { product: 'study_fund', words: 'קרן השתלמות' });
  });
});
