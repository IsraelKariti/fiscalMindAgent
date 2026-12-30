import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyAltshulerFiles } from '../src/agents/declarationOfCapital/documentFetch/classifiers/altshulerShaham.js';
import { classifyHarelFiles } from '../src/agents/declarationOfCapital/documentFetch/classifiers/harel.js';
import { SITE_CLASSIFIERS } from '../src/agents/declarationOfCapital/documentFetch/classifiers/index.js';
import { classifyMeitavFiles } from '../src/agents/declarationOfCapital/documentFetch/classifiers/meitav.js';
import { classifyMenoraFiles } from '../src/agents/declarationOfCapital/documentFetch/classifiers/menoraMivtachim.js';
import { classifyMigdalFiles } from '../src/agents/declarationOfCapital/documentFetch/classifiers/migdal.js';
import { classifyPhoenixFiles } from '../src/agents/declarationOfCapital/documentFetch/classifiers/phoenix.js';
import type { ClassifierAnswer, ClassifierFile, FetchedClassifier } from '../src/agents/declarationOfCapital/documentFetch/classifiers/types.js';

// The classification rules of each fund site (openspec `document-fetch`, "What
// a downloaded file is, is decided from the file when its place does not
// say"). Hand-written text only, with the lines the real files print; every
// personal detail of a real file is replaced.
//
// The cases of the old readers are here: tests/productOfText.test.ts and
// tests/fundProductTitle.test.ts (Phoenix and Harel). Cases whose expected
// answer changed with `classify-fetched-files-by-content`:
// - an investment provident fund title is now its own product
//   (`investment_provident_fund`), not `provident_fund`: one product list for
//   every site;
// - the title "אישור מס עבור קרן פנסיה" now decides a pension fund (it named
//   no product before);
// - the words of a managers insurance decision are the fixed words of the one
//   mark that decided ("שם חברת הביטוח"), not two marks joined.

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

/** A file of the given pages; a string is a file of one page. */
const file = (pages: string | string[], accountNumber: string | null = null, pageCount?: number): ClassifierFile => {
  const list = typeof pages === 'string' ? [pages] : pages;
  return { pages: list, pageCount: pageCount ?? list.length, accountNumber };
};
const one = (classify: FetchedClassifier, pages: string | string[]): ClassifierAnswer => classify([file(pages)])[0]!;
const found = (answer: ClassifierAnswer): string[] => answer.marks.filter((m) => m.found).map((m) => m.key);

const STUDY_FUND = ['הפניקס פנסיה וגמל', 'תשלומים צפויים מקופת הגמל', 'אישור מס עבור קרן השתלמות:', 'אישור מס להצהרת הון:'].join('\n');
const PROVIDENT_FUND = ['הראל פנסיה וגמל', 'אישור מס עבור קופת גמל:', 'אישור מס להצהרת הון:'].join('\n');
const INVESTMENT_PROVIDENT_FUND = ['אישור מס עבור קופת גמל להשקעה:', 'אישור מס להצהרת הון:'].join('\n');
const PENSION_FUND = ['דוח שנתי לעמית בקרן הפנסיה לשנת 2025', 'שם קרן הפנסיה: הפניקס פנסיה מקיפה', 'אישור מס להצהרת הון:'].join('\n');
const PENSION_FUND_BY_TITLE = ['דוח שנתי לעמית בקרן הפנסיה החדשה לשנת 2025', 'תשלומים צפויים מקרן הפנסיה'].join('\n');
const MANAGERS_INSURANCE = ['דוח שנתי מקוצר למבוטח', 'שם חברת הביטוח: הפניקס חברה לביטוח', 'שם המבוטח: ישראל ישראלי', 'אישור מס להצהרת הון:'].join('\n');
const MANAGERS_INSURANCE_BY_WORDS = ['סך ההפקדות לפוליסות ביטוח חיים הכוללות חיסכון עד ליום 31.12.2025'].join('\n');
const NO_SAVINGS_BY_WORDS = ['דוח שנתי למבוטח בביטוח חיים/אבדן כושר עבודה (ללא מרכיב חיסכון)', 'שם חברת הביטוח: הפניקס חברה לביטוח'].join('\n');
const NO_SAVINGS_BY_TITLE = ['אישור מס על תשלום פרמיה לשנת 2025', 'שם חברת הביטוח: הפניקס חברה לביטוח', 'פרמיה ששולמה: 2,140'].join('\n');

describe('the rules of Phoenix', () => {
  const classify = classifyPhoenixFiles;

  it('a study fund title', () => {
    for (const text of threeWays(STUDY_FUND)) {
      const answer = one(classify, text);
      assert.equal(answer.product, 'study_fund');
      assert.equal(answer.words, 'קרן השתלמות');
      assert.deepEqual(found(answer), ['tax_certificate_title']);
    }
  });

  it('a provident fund title, and an investment provident fund title', () => {
    for (const text of threeWays(PROVIDENT_FUND)) assert.equal(one(classify, text).product, 'provident_fund');
    for (const text of threeWays(INVESTMENT_PROVIDENT_FUND)) {
      const answer = one(classify, text);
      assert.equal(answer.product, 'investment_provident_fund');
      assert.equal(answer.words, 'קופת גמל להשקעה');
    }
  });

  it('the company name and the words "קופת הגמל" outside the title decide nothing', () => {
    assert.equal(one(classify, 'הפניקס פנסיה וגמל בע"מ\nתשלומים צפויים מקופת הגמל').noAnswer, 'no_mark');
    const text = [
      'הפניקס פנסיה וגמל בע"מ',
      'א. תשלומים צפויים מקופת הגמל',
      'באתר האינטרנט של קופת הגמל בכתובת www.fnx.co.il',
      'אישור מס עבור קרן השתלמות:',
      'אישור מס להצהרת הון:',
    ].join('\n');
    assert.equal(one(classify, text).product, 'study_fund');
  });

  it('a pension fund file: the fund name line, or the title of its annual report', () => {
    for (const text of threeWays(PENSION_FUND)) {
      const answer = one(classify, text);
      assert.equal(answer.product, 'pension_fund');
      assert.equal(answer.words, 'שם קרן הפנסיה');
    }
    for (const text of threeWays(PENSION_FUND_BY_TITLE)) {
      const answer = one(classify, text);
      assert.equal(answer.product, 'pension_fund');
      assert.equal(answer.words, 'דוח שנתי לעמית בקרן הפנסיה');
    }
    // The line as a Phoenix file of the pension sector gives it.
    assert.equal(one(classify, 'מקיפה פנסיה הפניקס :הפנסיה קרן שם').product, 'pension_fund');
  });

  it('a managers insurance file: the insurance company line with the certificate title, or the savings policy words', () => {
    for (const text of threeWays(MANAGERS_INSURANCE)) {
      const answer = one(classify, text);
      assert.equal(answer.product, 'managers_insurance');
      assert.equal(answer.words, 'שם חברת הביטוח');
    }
    for (const text of threeWays(MANAGERS_INSURANCE_BY_WORDS)) {
      const answer = one(classify, text);
      assert.equal(answer.product, 'managers_insurance');
      assert.equal(answer.words, 'ביטוח חיים הכוללות חיסכון');
    }
  });

  it('an insurance company line with no certificate title decides nothing', () => {
    const answer = one(classify, 'שם חברת הביטוח: הפניקס חברה לביטוח\nדוח שנתי מקוצר');
    assert.equal(answer.noAnswer, 'no_mark');
    // The line is shown as found, and names no product alone.
    assert.deepEqual(answer.marks.find((m) => m.key === 'insurance_company_line'), {
      key: 'insurance_company_line',
      words: 'שם חברת הביטוח',
      found: true,
      product: null,
      observed: 'שם חברת הביטוח',
    });
  });

  it('life insurance with no savings: both marks, decided before anything else', () => {
    for (const text of threeWays(NO_SAVINGS_BY_WORDS)) {
      const answer = one(classify, text);
      assert.equal(answer.product, 'life_insurance_no_savings');
      assert.equal(answer.words, 'ללא מרכיב חיסכון');
    }
    for (const text of threeWays(NO_SAVINGS_BY_TITLE)) {
      const answer = one(classify, text);
      assert.equal(answer.product, 'life_insurance_no_savings');
      assert.equal(answer.words, 'אישור מס על תשלום פרמיה');
    }
    // The words win also over a certificate title and a pension fund line.
    assert.equal(one(classify, `${PENSION_FUND}\nכיסוי ביטוחי ללא מרכיב חיסכון`).product, 'life_insurance_no_savings');
  });

  it('a premium certificate title next to the capital declaration title is no risk policy', () => {
    assert.equal(one(classify, `אישור מס על תשלום פרמיה\n${MANAGERS_INSURANCE}`).product, 'managers_insurance');
  });

  it('marks of a pension fund and of an insurance company together give no answer', () => {
    for (const text of threeWays(`${PENSION_FUND}\nשם חברת הביטוח: הפניקס חברה לביטוח`)) assert.equal(one(classify, text).noAnswer, 'two_products');
  });

  it('two titles that name different products give no answer, and the file is never cut', () => {
    const answer = one(classify, [STUDY_FUND, INVESTMENT_PROVIDENT_FUND]);
    assert.equal(answer.noAnswer, 'two_products');
    assert.equal(answer.parts, undefined);
    // Two titles of one product agree.
    assert.equal(one(classify, `${INVESTMENT_PROVIDENT_FUND}\nעמוד 2\n${INVESTMENT_PROVIDENT_FUND}`).product, 'investment_provident_fund');
  });

  it('a file with no mark, and an empty text, give no answer', () => {
    const answer = one(classify, 'דוח מקוצר לשנת 2025\nיתרת הכספים בחשבונך 41,275.18');
    assert.equal(answer.noAnswer, 'no_mark');
    assert.deepEqual(found(answer), []);
    // Every mark of the site is listed, also when none is found.
    assert.equal(answer.marks.length, 7);
    assert.equal(one(classify, '').noAnswer, 'no_text');
    assert.equal(one(classify, '  \n ').noAnswer, 'no_text');
    assert.equal(classify([file([])])[0]!.noAnswer, 'no_text');
  });

  it('the same text always gives the same answer', () => {
    assert.deepEqual(one(classify, MANAGERS_INSURANCE), one(classify, MANAGERS_INSURANCE));
  });

  it('the answer holds no digit and no name of a person', () => {
    const texts = [STUDY_FUND, PROVIDENT_FUND, INVESTMENT_PROVIDENT_FUND, PENSION_FUND, PENSION_FUND_BY_TITLE, MANAGERS_INSURANCE, MANAGERS_INSURANCE_BY_WORDS, NO_SAVINGS_BY_WORDS, NO_SAVINGS_BY_TITLE];
    for (const text of [...texts.flatMap(threeWays), 'אישור מס עבור קרן השתלמות 2025 ישראל ישראלי']) {
      const answer = JSON.stringify(one(classify, text));
      assert.doesNotMatch(answer.replace(/"page":\d+/g, ''), /\d/, answer);
      assert.equal(answer.includes('ישראל'), false, answer);
    }
    assert.equal(one(classify, 'אישור מס עבור קרן השתלמות 2025 ישראל ישראלי').words, 'קרן השתלמות');
  });

  it('a title with no colon, with runs of spaces, and next to a title of no product', () => {
    assert.equal(one(classify, 'דף 2\nאישור מס עבור קופת גמל\nאישור מס להצהרת הון').product, 'provident_fund');
    assert.equal(one(classify, 'אישור  מס   עבור  קופת   גמל  להשקעה :').words, 'קופת גמל להשקעה');
    assert.equal(one(classify, 'אישור מס עבור ביטוח חיים:').noAnswer, 'no_mark');
    assert.equal(one(classify, 'אישור מס עבור ביטוח חיים:\nאישור מס עבור קרן השתלמות:').product, 'study_fund');
  });
});

describe('the rules of Harel', () => {
  const classify = classifyHarelFiles;
  const CERTIFICATE = ['אישור מס עבור קופת גמל', 'אישור מס להצהרת הון:', 'הראל קופת גמל שם קופת הגמל'].join('\n');
  const SHORT_REPORT = ['תאריך הדוח: 31/12/2025', 'דוח שנתי בקופת הגמל הראל קופת גמל לשנת 2025', 'א. תשלומים צפויים מקופת הגמל'].join('\n');

  it('the tax certificate of an account names the product', () => {
    assert.equal(one(classify, CERTIFICATE).product, 'provident_fund');
    assert.equal(one(classify, 'אישור מס עבור קרן השתלמות\nהראל קרן השתלמות שם קרן ההשתלמות').product, 'study_fund');
  });

  it('the short report has a heading and no title line: no answer on its own', () => {
    assert.equal(one(classify, SHORT_REPORT).noAnswer, 'no_mark');
  });

  it('the full report heading names three products and is not a title line: no answer', () => {
    const text = ['דוח שנתי מפורט בקופת גמל, בקרן השתלמות ובקופת גמל להשקעה', 'דוח שנתי מרכז לגבי כל החשבונות של העמית/ה בקופת הגמל'].join('\n');
    assert.equal(one(classify, text).noAnswer, 'no_mark');
  });

  it('other certificate lines of the same file are not the title', () => {
    const text = ['אישור מס להצהרת הון:', ':2025  אישור מס על הפקדות העמית/ה לקופת גמל עבור שנת המס'].join('\n');
    assert.equal(one(classify, text).noAnswer, 'no_mark');
  });

  it('the pension fund report of the search "פנסיה": the fund name line', () => {
    const text = ['דוח שנתי בקרן הפנסיה החדשה הראל פנסיה לשנת 2025', 'אישור מס להצהרת הון', 'הראל פנסיה שם קרן הפנסיה'].join('\n');
    const answer = one(classify, text);
    assert.equal(answer.product, 'pension_fund');
    assert.deepEqual(found(answer), ['pension_fund_line']);
  });

  it('a file with no mark takes the product of the other file of its account', () => {
    const answers = classify([file(SHORT_REPORT, '71265130'), file(CERTIFICATE, '71265130')]);
    assert.equal(answers[0]!.product, 'provident_fund');
    assert.equal(answers[0]!.decidedByFile, 1);
    // The marks of the file itself are still shown as not found.
    assert.deepEqual(found(answers[0]!), []);
    assert.equal(answers[1]!.product, 'provident_fund');
    assert.equal(answers[1]!.decidedByFile, undefined);
  });

  it('two accounts in one download are decided each by its own files', () => {
    const study = 'אישור מס עבור קרן השתלמות';
    const answers = classify([file(SHORT_REPORT, '111'), file(study, '111'), file(SHORT_REPORT, '222'), file(CERTIFICATE, '222')]);
    assert.deepEqual(
      answers.map((a) => a.product),
      ['study_fund', 'study_fund', 'provident_fund', 'provident_fund'],
    );
  });

  it('a file with no number, and an account whose files name two products, stay with no answer', () => {
    assert.equal(classify([file(SHORT_REPORT), file(CERTIFICATE, '71265130')])[0]!.noAnswer, 'no_mark');
    const answers = classify([file(SHORT_REPORT, '5'), file(CERTIFICATE, '5'), file('אישור מס עבור קרן השתלמות', '5')]);
    assert.equal(answers[0]!.noAnswer, 'no_mark');
  });

  it('a file with marks of its own is never changed by its account', () => {
    const answers = classify([file(`${CERTIFICATE}\nאישור מס עבור קרן השתלמות`, '9'), file(CERTIFICATE, '9')]);
    assert.equal(answers[0]!.noAnswer, 'two_products');
  });
});

describe('the rules of Menora Mivtachim', () => {
  const classify = classifyMenoraFiles;
  // The provident fund file of production, 2026-12-30: three report pages with
  // the annual report title, and a certificate page with no title of its own.
  const REPORT_PAGE = ['דוח שנתי לעמית בקופת הגמל מנורה מבטחים תגמולים ופיצויים', 'א. תשלומים צפויים מקופת הגמל'].join('\n');
  const CERTIFICATE_PAGE = [
    'אישור מס להצהרת הון אישור מס על הפקדות העמית לקופת גמל עבור שנת המס 2025',
    'שם קופת הגמל מנורה מבטחים תגמולים ופיצויים',
  ].join('\n');
  const PROVIDENT_FILE = [REPORT_PAGE, REPORT_PAGE, REPORT_PAGE, CERTIFICATE_PAGE];
  const PENSION_2025 = ['דוח מקוצר לשנת 2025', 'אישור מס להצהרת הון\nשם קרן הפנסיה קרן הפנסיה חדשה מקיפה מנורה מבטחים פנסיה'];

  it('the provident fund file of the sector "גמל והשתלמות" is a provident fund', () => {
    const answer = one(classify, PROVIDENT_FILE);
    assert.equal(answer.product, 'provident_fund');
    assert.equal(answer.words, 'קופת הגמל');
    assert.deepEqual(found(answer), ['annual_report_title']);
    assert.equal(answer.parts, undefined);
  });

  it('the rules of Phoenix give no answer for that file: the rules are per site', () => {
    assert.equal(one(classifyPhoenixFiles, PROVIDENT_FILE).noAnswer, 'no_mark');
  });

  it('a study fund file by its annual report title', () => {
    assert.equal(one(classify, 'דוח שנתי לעמית בקרן ההשתלמות מנורה מבטחים השתלמות\nאישור מס להצהרת הון').product, 'study_fund');
  });

  it('a pension fund file of 2025: the fund name line is its only mark', () => {
    const answer = one(classify, PENSION_2025);
    assert.equal(answer.product, 'pension_fund');
    assert.deepEqual(found(answer), ['pension_fund_line']);
  });

  it('a pension fund file of 2018 prints the annual report title too', () => {
    const answer = one(classify, ['דוח שנתי לעמית בקרן הפנסיה מנורה מבטחים פנסיה', PENSION_2025[1]!]);
    assert.equal(answer.product, 'pension_fund');
    assert.deepEqual(found(answer), ['annual_report_title', 'pension_fund_line']);
  });

  it('a tax certificate title is no mark of this site', () => {
    assert.equal(one(classify, 'אישור מס עבור קרן השתלמות').noAnswer, 'no_mark');
    assert.equal(MENORA_KEYS.includes('tax_certificate_title'), false);
  });
});

describe('the rules of Meitav and of Migdal', () => {
  const STUDY = ['דוח שנתי לעמית בקרן השתלמות מיטב השתלמות לשנת 2025', 'אישור מס עבור קרן השתלמות\nאישור מס להצהרת הון\nשם קופת הגמל מיטב השתלמות'];
  const PENSION = ['דוח שנתי לעמית בקרן הפנסיה החדשה מיטב פנסיה מקיפה לשנת 2025', 'אישור מס עבור קרן פנסיה חדשה\nאישור מס להצהרת הון\nשם קרן הפנסיה מיטב פנסיה מקיפה'];

  it('a Meitav study fund file: the line "שם קופת הגמל" does not make it a provident fund', () => {
    const answer = one(classifyMeitavFiles, STUDY);
    assert.equal(answer.product, 'study_fund');
    assert.deepEqual(found(answer), ['tax_certificate_title', 'annual_report_title']);
  });

  it('a Meitav pension fund file: both titles and the fund name line agree', () => {
    const answer = one(classifyMeitavFiles, PENSION);
    assert.equal(answer.product, 'pension_fund');
    assert.deepEqual(found(answer), ['tax_certificate_title', 'annual_report_title', 'pension_fund_line']);
  });

  it('a Meitav file whose two titles name different products gets no answer', () => {
    assert.equal(one(classifyMeitavFiles, [STUDY[0]!, 'אישור מס עבור קופת גמל']).noAnswer, 'two_products');
  });

  it('a Migdal pension fund file ("מקפת אישית")', () => {
    const text = ['דוח שנתי לעמית בקרן הפנסיה החדשה מגדל מקפת אישית לשנת 2025', 'אישור מס עבור קרן פנסיה\nאישור מס להצהרת הון\nשם קרן הפנסיה מגדל מקפת אישית'];
    const answer = one(classifyMigdalFiles, text);
    assert.equal(answer.product, 'pension_fund');
    assert.deepEqual(found(answer), ['tax_certificate_title', 'annual_report_title', 'pension_fund_line']);
  });

  it('a Migdal file with no mark gets no answer', () => {
    assert.equal(one(classifyMigdalFiles, 'פירוט הפקדות לשנת 2025').noAnswer, 'no_mark');
  });
});

describe('the rules of Altshuler Shaham', () => {
  const classify = classifyAltshulerFiles;
  const STUDY_ANNUAL = 'דוח שנתי לעמית בקרן השתלמות "אלטשולר שחם השתלמות" לשנת 2025';
  const INVEST_ANNUAL = 'דוח שנתי לעמית בקופת הגמל להשקעה "אלטשולר שחם חיסכון פלוס" לשנת 2025';
  const PROVIDENT_ANNUAL = 'דוח שנתי לעמית בקופת הגמל "אלטשולר שחם גמל" לשנת 2025';
  const PENSION_ANNUAL = 'דוח שנתי לעמית בקרן הפנסיה החדשה "אלטשולר שחם פנסיה מקיפה" לשנת 2025';
  const STUDY_TAX = 'אישור מס עבור קרן השתלמות';
  const INVEST_TAX = 'אישור מס עבור קופת גמל להשקעה';
  const PROVIDENT_TAX = 'אישור מס עבור קופת גמל';
  const SEVEN_PAGES = [STUDY_ANNUAL, STUDY_ANNUAL, INVEST_ANNUAL, PROVIDENT_ANNUAL, STUDY_TAX, INVEST_TAX, PROVIDENT_TAX];

  it('the seven-page file of the tab "גמל" is answered as three parts', () => {
    const answer = one(classify, SEVEN_PAGES);
    assert.deepEqual(answer.parts, [
      { product: 'study_fund', pages: [1, 2, 5] },
      { product: 'investment_provident_fund', pages: [3, 6] },
      { product: 'provident_fund', pages: [4, 7] },
    ]);
    assert.equal(answer.product, undefined);
    assert.equal(answer.pages.length, 7);
  });

  it('a file whose pages all name the pension fund is one product, whatever its tab was', () => {
    const answer = one(classify, [PENSION_ANNUAL, 'המשך הדוח', 'אישור מס עבור קרן פנסיה חדשה']);
    assert.equal(answer.product, 'pension_fund');
    assert.equal(answer.words, 'קרן הפנסיה החדשה');
    assert.equal(answer.parts, undefined);
  });

  it('a file with no title, and a file with no text, get no answer', () => {
    assert.equal(one(classify, ['פירוט הפקדות', 'עמוד 2']).noAnswer, 'no_mark');
    assert.equal(classify([file([])])[0]!.noAnswer, 'no_text');
  });

  it('one page with titles of two products: no answer, and no parts', () => {
    const answer = one(classify, [`${STUDY_TAX}\n${PROVIDENT_TAX}`, STUDY_ANNUAL]);
    assert.equal(answer.noAnswer, 'two_products_on_a_page');
    assert.equal(answer.parts, undefined);
  });

  it('a file longer than the read is never cut, and is one product when its pages name one', () => {
    assert.equal(classify([file(SEVEN_PAGES, null, 60)])[0]!.noAnswer, 'too_many_pages');
    assert.equal(classify([file([PENSION_ANNUAL, 'המשך'], null, 60)])[0]!.product, 'pension_fund');
  });

  it('the pension fund line is no mark of this site', () => {
    assert.equal(one(classify, 'שם קרן הפנסיה אלטשולר שחם פנסיה מקיפה').noAnswer, 'no_mark');
  });
});

/** The mark keys of the rules of Menora, read from an answer. */
const MENORA_KEYS = classifyMenoraFiles([file('x')])[0]!.marks.map((m) => m.key);

describe('the rules of the sites together', () => {
  it('every fund site has rules, and they answer one answer per file in order', () => {
    assert.deepEqual(Object.keys(SITE_CLASSIFIERS).sort(), ['altshuler_shaham', 'harel', 'meitav', 'menora_mivtachim', 'migdal', 'phoenix']);
    for (const classify of Object.values(SITE_CLASSIFIERS)) {
      const answers = classify([file(''), file('אישור מס עבור קרן השתלמות'), file('x')]);
      assert.equal(answers.length, 3);
      assert.equal(answers[0]!.noAnswer, 'no_text');
      assert.equal(answers[2]!.noAnswer, 'no_mark');
    }
  });

  it('an answer is a product, parts, or a reason: exactly one of the three', () => {
    const texts = [STUDY_FUND, PENSION_FUND, MANAGERS_INSURANCE, NO_SAVINGS_BY_WORDS, 'x', '', `${STUDY_FUND}\n${PROVIDENT_FUND}`];
    for (const classify of Object.values(SITE_CLASSIFIERS)) {
      for (const text of texts) {
        const answer = one(classify, text);
        const given = [answer.product, answer.parts, answer.noAnswer].filter((v) => v !== undefined);
        assert.equal(given.length, 1, JSON.stringify(answer));
      }
    }
  });

  it('every mark key of every site has a Hebrew label in the step window', () => {
    // The step `classify_fetched_file` shows each mark as a check; the window
    // reads its label from `gateCheckLabels` (web/src/i18n.tsx) by the mark key.
    const i18n = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'src', 'i18n.tsx'), 'utf8');
    const start = i18n.indexOf('gateCheckLabels: {');
    assert.ok(start > 0);
    const labels = i18n.slice(start, i18n.indexOf('} as Record<string, string>', start));
    const keys = new Set(Object.values(SITE_CLASSIFIERS).flatMap((classify) => classify([file('x')])[0]!.marks.map((m) => m.key)));
    assert.ok(keys.size >= 8, [...keys].join(', '));
    for (const key of keys) assert.match(labels, new RegExp(`\\n\\s+${key}: '`), `the mark ${key} has no label in gateCheckLabels`);
  });

  it('a classifier is given text only: no place, no row name and no kind', () => {
    // The keys of the input a rule can read. A new key here must not be the
    // place of a file on the site, the name of its row, or the runner's kind.
    const input: ClassifierFile = { pages: [], pageCount: null, accountNumber: null };
    assert.deepEqual(Object.keys(input).sort(), ['accountNumber', 'pageCount', 'pages']);
  });
});
