import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { drawableText, lineWidth, oneLine, wrapLines } from '../src/pdf/rtlText.js';

/** Every sign is one unit wide, so a width is a number of signs. */
const measure = (piece: string) => piece.length;
/**
 * What the reader sees, from left to right: the font library turns a piece
 * with Hebrew letters around by itself, so the test does the same.
 */
const seen = (line: readonly string[]) => line.map((p) => (/\p{Script=Hebrew}/u.test(p) ? [...p].reverse().join('') : p)).join('');
/** The line a Hebrew reader reads from right to left, written from left to right. */
const mirror = (text: string) => [...text].reverse().join('');

describe('the order of a right-to-left line', () => {
  test('Hebrew only stays one piece', () => {
    assert.deepEqual(oneLine('שלום עולם'), ['שלום עולם']);
  });

  test('English inside Hebrew keeps its own direction, at its place in the line', () => {
    assert.equal(seen(oneLine('חשבון ב-Interactive Brokers בחו"ל')), `${mirror(' בחו"ל')}Interactive Brokers${mirror('חשבון ב-')}`);
  });

  test('a date, a sum and a percent are read from left to right', () => {
    assert.equal(seen(oneLine('ביום 3.4.2025')), `3.4.2025${mirror('ביום ')}`);
    assert.equal(seen(oneLine('סך 12,500 ש"ח')), `${mirror(' ש"ח')}12,500${mirror('סך ')}`);
    assert.equal(seen(oneLine('קיבלתי $1,200')), `$1,200${mirror('קיבלתי ')}`);
  });

  test('brackets in Hebrew open towards the text they hold', () => {
    // Read from the right: "(" comes first and must be drawn as ")" for the eye that reads leftwards.
    assert.equal(seen(oneLine('חברה (פרטית)')), `(${mirror('פרטית')})${mirror('חברה ')}`);
    assert.equal(seen(oneLine('מטבע (BTC)')), `(BTC)${mirror('מטבע ')}`);
  });

  test('the section number 9(5) reads as it is written', () => {
    assert.equal(seen(oneLine('לפי סעיף 9(5)')), `(5)9${mirror('לפי סעיף ')}`);
  });
});

describe('breaking into lines', () => {
  const texts = (text: string, max: number) => wrapLines(text, measure, max).map((l) => l.join('|'));

  test('a line breaks between words and never passes the width', () => {
    assert.deepEqual(texts('אחת שתיים שלוש ארבע', 10), ['אחת שתיים', 'שלוש ארבע']);
    for (const line of wrapLines('מילה ועוד מילה with English (2025) ועוד', measure, 12)) assert.ok(lineWidth(line, measure) <= 12);
  });

  test('the line breaks of the text are kept, an empty line too', () => {
    assert.deepEqual(texts('א\r\nב\n\nג', 10), ['א', 'ב', '', 'ג']);
  });

  test('a word wider than the line is cut, and nothing of it is lost', () => {
    const word = 'א'.repeat(25);
    assert.deepEqual(wrapLines(word, measure, 10).map((l) => l.join('').length), [10, 10, 5]);
    assert.deepEqual(texts(`אב ${word} גד`, 10).join('').replace(/[ |]/g, '').length, 29);
  });

  test('a width smaller than one letter still ends', () => {
    assert.deepEqual(texts('א ב', 0), ['א', 'ב']);
  });

  test('a long word of thousands of letters is broken quickly', () => {
    const started = Date.now();
    assert.equal(wrapLines('x'.repeat(4000), measure, 80).length, 50);
    assert.ok(Date.now() - started < 2000);
  });

  test('English that goes on to the next line keeps its full stop after the word', () => {
    const [first] = wrapLines('aaaa bbbb. cccc dddd', measure, 10);
    assert.deepEqual(first, ['aaaa bbbb.']);
  });
});

test('signs the font does not hold are left out, spaces and line breaks stay', () => {
  const hebrewOnly = (codePoint: number) => codePoint >= 0x5d0 && codePoint <= 0x5ea;
  assert.equal(drawableText('שלום 😀\nעולם', hebrewOnly), 'שלום \nעולם');
});
