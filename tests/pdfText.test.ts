import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_PDF_BYTES, linesOfItems, pdfPageTexts, pdfText, type PlacedText } from '../src/agents/shared/pdfText.js';
import { classifyHarelFiles } from '../src/agents/declarationOfCapital/documentFetch/classifiers/harel.js';
import { classifyPhoenixFiles } from '../src/agents/declarationOfCapital/documentFetch/classifiers/phoenix.js';
import type { FetchedClassifier } from '../src/agents/declarationOfCapital/documentFetch/classifiers/types.js';
import { holdsCapitalDeclarationCertificate } from '../src/agents/declarationOfCapital/documentFetch/capitalDeclarationText.js';
import { pensionFundOfText } from '../src/agents/declarationOfCapital/documentFetch/pensionFundOfText.js';

// The text of a PDF, read in code, so a fixed rule can find the title of a
// fund's tax certificate with no model (openspec `phoenix-provident-fund-kind`).
const FILES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'evals', 'files');
const file = (name: string): Buffer => readFileSync(path.join(FILES, name));
const reversed = (text: string): string => [...text].reverse().join('');
/** True when the text holds the words in one of the two letter orders a PDF can give. */
const holds = (text: string, words: string): boolean => text.includes(words) || text.includes(reversed(words));
/** What the rules of a site answer for one PDF, read page by page as the delivery reads it. */
const classify = async (rules: FetchedClassifier, name: string) => {
  const pages = await pdfPageTexts(file(name));
  return rules([{ pages: pages.texts, pageCount: pages.pageCount, accountNumber: null }])[0]!;
};

describe('linesOfItems', () => {
  const at = (str: string, x: number, y: number, width = 5): PlacedText => ({ str, x, y, width, height: 10 });

  it('letters that touch are one word, a wide gap is a space, a new height is a new line', () => {
    // Hebrew is written right to left: each letter sits to the left of the one before it.
    const items = [at('ג', 100, 700), at('מ', 95, 700), at('ל', 90, 700), at('ל', 75, 700), at('ה', 70, 700), at('x', 100, 680)];
    assert.equal(linesOfItems(items), 'גמל לה\nx');
  });

  it('left-to-right runs are joined the same way', () => {
    assert.equal(linesOfItems([at('20', 10, 500, 10), at('25', 20, 500, 10), at('NIS', 40, 500, 15)]), '2025 NIS');
  });

  it('empty runs are skipped', () => {
    assert.equal(linesOfItems([at('a', 10, 500), at('', 15, 500), at('b', 15, 500)]), 'ab');
  });
});

// openspec `pension-all-year-files`: the three synthetic files of a place that
// does not say what its files are (evals/make-files.ts). Read with the real
// reader, the text rules give the three products, and only the two savings
// products hold the capital declaration certificate.
describe('pdfText — a pension fund, managers insurance and a risk policy', () => {
  const read = async (name: string) => {
    const text = await pdfText(file(name));
    const product = (await classify(classifyHarelFiles, name)).product ?? null;
    return { product, certificate: holdsCapitalDeclarationCertificate(text), fund: pensionFundOfText(text) };
  };

  it('the pension fund short report', async () => {
    assert.deepEqual(await read('harel_pension_short_report_2025.pdf'), { product: 'pension_fund', certificate: true, fund: 'comprehensive' });
  });

  it('the managers insurance short report', async () => {
    assert.deepEqual(await read('harel_managers_insurance_2025.pdf'), { product: 'managers_insurance', certificate: true, fund: null });
  });

  it('the risk policy report: no savings, and no certificate', async () => {
    assert.deepEqual(await read('harel_risk_policy_2025.pdf'), { product: 'life_insurance_no_savings', certificate: false, fund: null });
  });
});

describe('pdfText', () => {
  it('the synthetic Phoenix provident fund report: the title is in the text, and the rule reads it', async () => {
    const text = await pdfText(file('phoenix_provident_fund_2025.pdf'));
    assert.ok(holds(text, 'אישור מס עבור קופת גמל להשקעה'));
    // The words that must not decide are in the file too, as in a real report.
    assert.ok(holds(text, 'הפניקס פנסיה וגמל'));
    assert.ok(holds(text, 'קופת הגמל'));
    const answer = await classify(classifyPhoenixFiles, 'phoenix_provident_fund_2025.pdf');
    assert.deepEqual([answer.product, answer.words], ['investment_provident_fund', 'קופת גמל להשקעה']);
  });

  it('the synthetic Harel provident fund certificate: the title is in the text, and the rule reads it', async () => {
    const text = await pdfText(file('harel_provident_fund_2025.pdf'));
    assert.ok(holds(text, 'אישור מס עבור קופת גמל'));
    const answer = await classify(classifyHarelFiles, 'harel_provident_fund_2025.pdf');
    assert.deepEqual([answer.product, answer.words], ['provident_fund', 'קופת גמל']);
  });

  it('the caller keeps its buffer', async () => {
    const bytes = file('harel_provident_fund_2025.pdf');
    const before = bytes.length;
    await pdfText(bytes);
    assert.equal(bytes.length, before);
    assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-');
  });

  it('a buffer that is not a PDF throws', async () => {
    await assert.rejects(pdfText(Buffer.from('PK\u0003\u0004 not a pdf at all')), /not a PDF/);
  });

  it('a broken PDF throws', async () => {
    await assert.rejects(pdfText(Buffer.from('%PDF-1.7\nthis is not a real document body')));
  });

  it('a file over the size cap throws before it is parsed', async () => {
    const big = Buffer.alloc(MAX_PDF_BYTES + 1);
    big.write('%PDF-1.7');
    await assert.rejects(pdfText(big), /size cap/);
  });
});

describe('pdfPageTexts', () => {
  it('one text per page, and the join of them is the text of pdfText', async () => {
    const bytes = file('altshuler_pension_tab_2025.pdf');
    const { texts, pageCount } = await pdfPageTexts(bytes);
    assert.equal(pageCount, 3);
    assert.equal(texts.length, 3);
    assert.equal(texts.join('\n'), await pdfText(bytes));
  });

  it('the page cap cuts the read and still tells the page count', async () => {
    const { texts, pageCount } = await pdfPageTexts(file('altshuler_gemel_tab_2025.pdf'), 2);
    assert.equal(pageCount, 7);
    assert.equal(texts.length, 2);
  });
});
