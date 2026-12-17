import bidiFactory, { type Bidi } from 'bidi-js';

/**
 * Lines of Hebrew text for a PDF (openspec `questionnaire-pdf`). A PDF holds
 * drawn signs at fixed places and knows nothing about reading direction, so
 * the order of Hebrew, English, numbers and brackets in a line is worked out
 * here, by the standard algorithm (UAX #9) with right to left as the base.
 * Pure: the caller passes the function that measures a piece of text.
 */

/** One line as pieces from left to right, each written the way the font has to receive it. */
export type VisualLine = readonly string[];

/** The width of a piece of text in the caller's font and size. */
export type Measure = (piece: string) => number;

// The package is CommonJS: the module itself is the factory, which its type file (written for a default export) does not say.
const bidi: Bidi = (bidiFactory as unknown as () => Bidi)();

const LINE_BREAK = /\r\n|[\n\r\v\f]|\p{Zl}|\p{Zp}/u;
/** Hebrew and Arabic letters: the font library turns a piece that holds them around by itself. */
const RTL_LETTER = /\p{Script=Hebrew}|\p{Script=Arabic}/u;

/** The text without the signs the font cannot draw (an emoji, an invisible direction mark). Line breaks and spaces stay. */
export function drawableText(text: string, inFont: (codePoint: number) => boolean): string {
  return [...text.normalize('NFC')].filter((ch) => /\s/.test(ch) || inFont(ch.codePointAt(0)!)).join('');
}

/** The width of a whole line. */
export function lineWidth(line: VisualLine, measure: Measure): number {
  return line.reduce((sum, piece) => sum + measure(piece), 0);
}

/**
 * Breaks a text into lines no wider than `max`: at its own line breaks, then
 * between words, and inside a word only when the word alone is too wide. An
 * empty line of the text stays an empty line.
 */
export function wrapLines(text: string, measure: Measure, max: number): VisualLine[] {
  return text.split(LINE_BREAK).flatMap((paragraph) => wrapParagraph(paragraph.split(/\s+/).filter(Boolean).join(' '), measure, max));
}

/** A text as one line, however wide it is. */
export function oneLine(text: string): VisualLine {
  return wrapLines(text.split(LINE_BREAK).join(' '), () => 0, Infinity)[0] ?? [];
}

function wrapParagraph(text: string, measure: Measure, max: number): VisualLine[] {
  if (text === '') return [[]];
  // The direction is decided on the whole paragraph, so a line keeps it wherever the break falls.
  const { levels } = bidi.getEmbeddingLevels(text, 'rtl');
  const line = (from: number, to: number) => visualLine(text, levels, from, to);
  const fits = (from: number, to: number) => lineWidth(line(from, to), measure) <= max;

  const lines: VisualLine[] = [];
  let start = 0;
  let end = 0; // the end of the last word that fits
  while (start < text.length) {
    const space = text.indexOf(' ', end === start ? start : end + 1);
    const next = space === -1 ? text.length : space;
    if (fits(start, next)) {
      end = next;
      if (next < text.length) continue;
      lines.push(line(start, end));
      break;
    }
    if (end === start) {
      // One word wider than the line: as many of its letters as fit, at least one.
      end = start + 1;
      while (end < next && fits(start, end + 1)) end += 1;
      lines.push(line(start, end));
      start = text[end] === ' ' ? end + 1 : end;
      end = start;
    } else {
      lines.push(line(start, end));
      start = end + 1;
      end = start;
    }
  }
  return lines;
}

/** The letters from `from` up to `to`, as pieces of one direction from left to right. */
function visualLine(text: string, levels: Uint8Array, from: number, to: number): VisualLine {
  const pieces: { level: number; text: string }[] = [];
  for (let i = from; i < to; i += 1) {
    const level = levels[i]!;
    // A bracket in right-to-left text is drawn as its mirror sign.
    const ch = (level % 2 === 1 && bidi.getMirroredCharacter(text[i]!)) || text[i]!;
    const last = pieces[pieces.length - 1];
    if (last && last.level === level) last.text += ch;
    else pieces.push({ level, text: ch });
  }
  // Rule L2: from the highest level down, turn around every stretch at that level or above.
  for (let level = Math.max(...pieces.map((p) => p.level)); level >= 1; level -= 1) {
    for (let i = 0; i < pieces.length; i += 1) {
      if (pieces[i]!.level < level) continue;
      let j = i;
      while (j + 1 < pieces.length && pieces[j + 1]!.level >= level) j += 1;
      pieces.splice(i, j - i + 1, ...pieces.slice(i, j + 1).reverse());
      i = j;
    }
  }
  // Signs alone (no letter) are not turned around by the font library, so a right-to-left piece of them is turned here.
  return pieces.map((p) => (p.level % 2 === 1 && !RTL_LETTER.test(p.text) ? [...p.text].reverse().join('') : p.text));
}
