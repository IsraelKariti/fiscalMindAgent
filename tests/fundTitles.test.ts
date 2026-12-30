import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fundKindsOfPages, fundPartsOfPages, fundTitleOfPage } from '../src/agents/declarationOfCapital/documentFetch/classifiers/marks/fundTitles.js';
import { pdfPageTexts } from '../src/agents/shared/pdfText.js';

// The fund of every page of a downloaded Altshuler Shaham file, read in code
// from the title of the page (openspec `altshuler-file-split-by-fund`). The
// titles below are the ones the real files of 2026-12-25 print.
const STUDY_ANNUAL = 'דוח שנתי לעמית בקרן השתלמות "אלטשולר שחם השתלמות" לשנת 2025';
const INVEST_ANNUAL = 'דוח שנתי לעמית בקופת הגמל להשקעה "אלטשולר שחם חיסכון פלוס" לשנת 2025';
const PROVIDENT_ANNUAL = 'דוח שנתי לעמית בקופת הגמל "אלטשולר שחם גמל" לשנת 2025';
const PENSION_ANNUAL = 'דוח שנתי לעמית בקרן הפנסיה החדשה "אלטשולר שחם פנסיה מקיפה" לשנת 2025';
const STUDY_TAX = 'אישור מס עבור קרן השתלמות';
const INVEST_TAX = 'אישור מס עבור קופת גמל להשקעה';
const PROVIDENT_TAX = 'אישור מס עבור קופת גמל';
const PENSION_TAX = 'אישור מס עבור קרן פנסיה חדשה';

const body = 'אלטשולר שחם גמל ופנסיה בע"מ\nיתרת הכספים בחשבון בסוף השנה\nאישור מס להצהרת הון';
const pageOf = (title: string | null): string => (title ? `${title}\n${body}` : body);
const reversedLines = (text: string): string =>
  text
    .split('\n')
    .map((line) => [...line].reverse().join(''))
    .join('\n');

describe('fundTitleOfPage', () => {
  it('an annual report page of the investment provident fund', () => {
    assert.deepEqual(fundTitleOfPage(pageOf(INVEST_ANNUAL)), {
      product: 'investment_provident_fund',
      titleKind: 'annual_report',
      title: 'קופת הגמל להשקעה',
    });
  });

  it('an annual report page of the provident fund: the fund name in quotation marks does not decide', () => {
    assert.deepEqual(fundTitleOfPage(pageOf(PROVIDENT_ANNUAL)), { product: 'provident_fund', titleKind: 'annual_report', title: 'קופת הגמל' });
  });

  it('a study fund page whose body prints "קופת הגמל" is a study fund page', () => {
    const page = `${STUDY_ANNUAL}\nלמידע על קופת הגמל שלך פנה לאזור האישי\n${body}`;
    assert.deepEqual(fundTitleOfPage(page), { product: 'study_fund', titleKind: 'annual_report', title: 'קרן השתלמות' });
  });

  it('a tax certificate page of the pension fund', () => {
    assert.deepEqual(fundTitleOfPage(pageOf(PENSION_TAX)), { product: 'pension_fund', titleKind: 'tax_certificate', title: 'קרן פנסיה חדשה' });
  });

  it('the second title of a tax certificate page ("אישור מס על הפקדות…") is not a fund title', () => {
    const page = `${STUDY_TAX}\nאישור מס להצהרת הון\nאישור מס על הפקדות העמית לקרן השתלמות עבור שנת המס 2025`;
    assert.deepEqual(fundTitleOfPage(page), { product: 'study_fund', titleKind: 'tax_certificate', title: 'קרן השתלמות' });
  });

  // Changed by `classify-fetched-files-by-content`: the title kept is the
  // product words only (it is shown in the trace step), not the fund's name.
  it('an annual report title with no quotation mark keeps only the product words', () => {
    assert.deepEqual(fundTitleOfPage('דוח שנתי לעמית בקופת הגמל להשקעה אלטשולר שחם חיסכון פלוס לשנת 2025'), {
      product: 'investment_provident_fund',
      titleKind: 'annual_report',
      title: 'קופת הגמל להשקעה',
    });
    // The Menora provident fund file (production, 2026-12-30): no quotation mark and no year.
    assert.deepEqual(fundTitleOfPage('דוח שנתי לעמית בקופת הגמל מנורה מבטחים תגמולים ופיצויים'), {
      product: 'provident_fund',
      titleKind: 'annual_report',
      title: 'קופת הגמל',
    });
  });

  it('a title line that goes on with a year and a name keeps only the product words', () => {
    assert.deepEqual(fundTitleOfPage('אישור מס עבור קרן השתלמות 2025 ישראל ישראלי'), {
      product: 'study_fund',
      titleKind: 'tax_certificate',
      title: 'קרן השתלמות',
    });
  });

  it('a title with the words of the line in the opposite order', () => {
    assert.deepEqual(fundTitleOfPage('להשקעה גמל קופת עבור מס אישור'), {
      product: 'investment_provident_fund',
      titleKind: 'tax_certificate',
      title: 'קופת גמל להשקעה',
    });
  });

  it('the same titles with the letters of each line in the opposite order', () => {
    assert.equal((fundTitleOfPage(reversedLines(pageOf(PROVIDENT_ANNUAL))) as { product: string }).product, 'provident_fund');
    assert.equal((fundTitleOfPage(reversedLines(pageOf(PENSION_TAX))) as { product: string }).product, 'pension_fund');
  });

  it('a page with no title', () => {
    assert.equal(fundTitleOfPage(body), null);
  });

  it('a page that prints titles of two products', () => {
    assert.equal(fundTitleOfPage(`${STUDY_TAX}\n${PROVIDENT_TAX}`), 'conflict');
  });

  it('two titles of one product on a page are one answer', () => {
    assert.deepEqual(fundTitleOfPage(`${PENSION_ANNUAL}\n${PENSION_TAX}`), {
      product: 'pension_fund',
      titleKind: 'annual_report',
      title: 'קרן הפנסיה החדשה',
    });
  });
});

describe('fundPartsOfPages', () => {
  it('the "גמל" file of 2026-12-25: annual reports first, then the tax certificates', () => {
    const read = fundPartsOfPages(
      [STUDY_ANNUAL, STUDY_ANNUAL, INVEST_ANNUAL, PROVIDENT_ANNUAL, STUDY_TAX, INVEST_TAX, PROVIDENT_TAX].map(pageOf),
    );
    assert.deepEqual(read.parts, [
      { product: 'study_fund', pages: [1, 2, 5] },
      { product: 'investment_provident_fund', pages: [3, 6] },
      { product: 'provident_fund', pages: [4, 7] },
    ]);
    assert.equal(read.titled, true);
    assert.equal(read.conflict, false);
    assert.deepEqual(
      read.pages.map((p) => p.titleKind),
      ['annual_report', 'annual_report', 'annual_report', 'annual_report', 'tax_certificate', 'tax_certificate', 'tax_certificate'],
    );
  });

  it('another page order: each report followed by its certificate', () => {
    const read = fundPartsOfPages([STUDY_ANNUAL, STUDY_TAX, PROVIDENT_ANNUAL, PROVIDENT_TAX].map(pageOf));
    assert.deepEqual(read.parts, [
      { product: 'study_fund', pages: [1, 2] },
      { product: 'provident_fund', pages: [3, 4] },
    ]);
  });

  it('the pension file: the page with no title belongs to the page before it', () => {
    const read = fundPartsOfPages([PENSION_ANNUAL, null, PENSION_TAX].map(pageOf));
    assert.deepEqual(read.parts, [{ product: 'pension_fund', pages: [1, 2, 3] }]);
    assert.deepEqual(read.pages[1], { page: 2, product: 'pension_fund', titleKind: null, title: null });
  });

  it('pages with no title at the start belong to the first page that has one', () => {
    const read = fundPartsOfPages([null, STUDY_ANNUAL, PROVIDENT_ANNUAL].map(pageOf));
    assert.deepEqual(read.parts, [
      { product: 'study_fund', pages: [1, 2] },
      { product: 'provident_fund', pages: [3] },
    ]);
  });

  it('a page with two products: no parts, the file is never cut', () => {
    const read = fundPartsOfPages([pageOf(STUDY_ANNUAL), `${STUDY_TAX}\n${PROVIDENT_TAX}`]);
    assert.deepEqual(read.parts, []);
    assert.equal(read.conflict, true);
    assert.equal(read.titled, true);
  });

  it('no title on any page', () => {
    const read = fundPartsOfPages([body, body]);
    assert.deepEqual(read.parts, []);
    assert.equal(read.titled, false);
    assert.equal(read.conflict, false);
  });
});

describe('the synthetic Altshuler files, read from their PDF text', () => {
  const FILES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'evals', 'files');
  const partsOf = async (name: string) => {
    const { texts, pageCount } = await pdfPageTexts(readFileSync(path.join(FILES, name)), 40);
    return { pageCount, parts: fundPartsOfPages(texts).parts };
  };

  it('the "גמל" file: seven pages, three parts', async () => {
    assert.deepEqual(await partsOf('altshuler_gemel_tab_2025.pdf'), {
      pageCount: 7,
      parts: [
        { product: 'study_fund', pages: [1, 2, 5] },
        { product: 'investment_provident_fund', pages: [3, 6] },
        { product: 'provident_fund', pages: [4, 7] },
      ],
    });
  });

  it('the "פנסיה" file: three pages, one part', async () => {
    assert.deepEqual(await partsOf('altshuler_pension_tab_2025.pdf'), {
      pageCount: 3,
      parts: [{ product: 'pension_fund', pages: [1, 2, 3] }],
    });
  });
});

describe('fundKindsOfPages', () => {
  it('every kind the file prints, each once, in the order of the file', () => {
    const pages = [
      'דוח שנתי לעמית בקרן השתלמות "אלטשולר שחם השתלמות" לשנת 2025',
      'דוח שנתי לעמית בקופת הגמל להשקעה "אלטשולר שחם חיסכון פלוס" לשנת 2025',
      'דוח שנתי לעמית בקופת הגמל "אלטשולר שחם גמל" לשנת 2025',
      'אישור מס עבור קרן השתלמות',
    ];
    assert.deepEqual(fundKindsOfPages(pages), ['study', 'provident']);
  });

  it('a page that prints titles of two kinds gives both', () => {
    assert.deepEqual(fundKindsOfPages(['אישור מס עבור קרן פנסיה חדשה\nאישור מס עבור קופת גמל']), ['pension', 'provident']);
  });

  it('no fund title: no kind', () => {
    assert.deepEqual(fundKindsOfPages(['אישור יתרות', 'חברת אלטשולר שחם גמל ופנסיה בע"מ']), []);
    assert.deepEqual(fundKindsOfPages([]), []);
  });
});
