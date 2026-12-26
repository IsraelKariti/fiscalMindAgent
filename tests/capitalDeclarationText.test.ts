import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPITAL_DECLARATION_WORDS,
  holdsCapitalDeclarationCertificate,
  lineReadings,
  textHoldsWords,
  wordsOfLine,
} from '../src/agents/declarationOfCapital/documentFetch/capitalDeclarationText.js';

// The words of the capital declaration certificate (openspec `document-fetch`,
// "A site that keeps only capital declaration files drops every other
// downloaded file"). A PDF can give a Hebrew line three ways, so every line is
// tested as read, with its words reversed and with its letters reversed.
// Hand-written text only.
const lettersReversed = (line: string): string => [...line].reverse().join('');
const wordsReversed = (line: string): string => line.split(' ').reverse().join(' ');

describe('holdsCapitalDeclarationCertificate', () => {
  it('the words as they are read', () => {
    assert.equal(CAPITAL_DECLARATION_WORDS, 'אישור מס להצהרת הון');
    assert.equal(holdsCapitalDeclarationCertificate('דוח שנתי מקוצר\nאישור מס להצהרת הון:\nסך ההפקדות'), true);
  });

  it('the words of the line in the opposite order', () => {
    assert.equal(wordsReversed('אישור מס להצהרת הון'), 'הון להצהרת מס אישור');
    assert.equal(holdsCapitalDeclarationCertificate('הון להצהרת מס אישור'), true);
  });

  it('the letters of the line in the opposite order', () => {
    assert.equal(holdsCapitalDeclarationCertificate(lettersReversed('אישור מס להצהרת הון:')), true);
  });

  it('two spaces between the words, and marks at the edges of a word, do not matter', () => {
    assert.equal(holdsCapitalDeclarationCertificate('אישור  מס   להצהרת  הון'), true);
    assert.equal(holdsCapitalDeclarationCertificate('"אישור מס להצהרת הון" - 2025'), true);
    assert.equal(holdsCapitalDeclarationCertificate('* אישור מס להצהרת הון:'), true);
  });

  it('the words inside a longer line', () => {
    assert.equal(holdsCapitalDeclarationCertificate('ה. אישור מס להצהרת הון ליום 31.12.2025'), true);
  });

  it('a part of the words only is not the certificate', () => {
    assert.equal(holdsCapitalDeclarationCertificate('אישור מס'), false);
    assert.equal(holdsCapitalDeclarationCertificate('אישור מס עבור קרן השתלמות'), false);
    assert.equal(holdsCapitalDeclarationCertificate('הצהרת הון'), false);
    assert.equal(holdsCapitalDeclarationCertificate('האישור מיועד להצהרת הון המוגשת לרשות המסים'), false);
  });

  it('the words cut over two lines are not the certificate', () => {
    assert.equal(holdsCapitalDeclarationCertificate('אישור מס\nלהצהרת הון'), false);
  });

  it('an empty text holds nothing', () => {
    assert.equal(holdsCapitalDeclarationCertificate(''), false);
    assert.equal(holdsCapitalDeclarationCertificate('   \n\n'), false);
  });
});

describe('the three readings of a line', () => {
  it('a line gives itself, its words reversed and its letters reversed', () => {
    assert.deepEqual(lineReadings('שם קרן הפנסיה: מקיפה'), ['שם קרן הפנסיה מקיפה', 'מקיפה הפנסיה קרן שם', lettersReversed('שם קרן הפנסיה מקיפה')]);
    assert.deepEqual(lineReadings('   '), []);
  });

  it('marks are stripped from the edges of a word only', () => {
    assert.deepEqual(wordsOfLine(' (שם) קרן-הפנסיה:  31.12.2025 '), ['שם', 'קרן-הפנסיה', '31.12.2025']);
  });

  it('other words are found the same three ways', () => {
    assert.equal(textHoldsWords('הביטוח חברת שם', 'שם חברת הביטוח'), true);
    assert.equal(textHoldsWords(lettersReversed('שם חברת הביטוח'), 'שם חברת הביטוח'), true);
    assert.equal(textHoldsWords('שם חברת ביטוח', 'שם חברת הביטוח'), false);
  });
});
