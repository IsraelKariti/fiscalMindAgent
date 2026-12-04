/**
 * The direction of a text that mixes Hebrew and English (openspec
 * `llm-call-modal-card-text-direction`). The browser rule (`dir="auto"`) takes
 * the first letter of a whole text; a line that opens with `[id: …]` then lays
 * its Hebrew out left to right. Here each line gets its own direction from its
 * words, and each piece in the other direction is marked so the screen can
 * isolate it. No character is added, removed or moved.
 */

export type Direction = 'ltr' | 'rtl';

/** One piece of a line. `isolate`: the piece reads in this direction as one unit (`<bdi dir>`). */
export interface DirectionRun {
  text: string;
  isolate?: Direction;
}

export interface DirectedLine {
  dir: Direction;
  runs: DirectionRun[];
}

const HEBREW = /[֐-׿]/;
const LATIN = /[A-Za-z]/;
/** A bracket piece with no Hebrew in it (`[id: …]`, `[#3]`), or else a word. */
const WORDS = /\[[^\]֐-׿]*\]|\S+/g;
/** A line is right to left above this share of Hebrew words (the threshold of Closure's `estimateDirection`). */
const RTL_WORD_SHARE = 0.4;
/** Field separators the builders write between the parts of a line: never inside an isolated piece. */
const SEPARATORS: ReadonlySet<string> = new Set(['|', '—']);
const SENTENCE_END = '.,;:!?';
const BRACKET_PAIRS: readonly (readonly [string, string])[] = [
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
];

type WordKind = 'hebrew' | 'english' | 'none';

interface Word {
  text: string;
  start: number;
  end: number;
  kind: WordKind;
  /** A whole `[…]` piece with no Hebrew: machine text, left to right even when it holds only digits. */
  bracket: boolean;
}

function wordsOf(line: string): Word[] {
  return [...line.matchAll(WORDS)].map((m) => {
    const text = m[0];
    const bracket = text.startsWith('[') && text.endsWith(']') && !HEBREW.test(text);
    const kind: WordKind = HEBREW.test(text) ? 'hebrew' : bracket || LATIN.test(text) ? 'english' : 'none';
    return { text, start: m.index, end: m.index + text.length, kind, bracket };
  });
}

/**
 * The direction of one line, by its words: right to left when more than 40%
 * of the words with letters are Hebrew. Bracket pieces with no Hebrew are not
 * counted. A line with no counted word takes `previous` (the line before it
 * in the same box), right to left when there is none.
 */
export function lineDirectionOf(line: string, previous?: Direction): Direction {
  let hebrew = 0;
  let english = 0;
  for (const word of wordsOf(line)) {
    if (word.bracket) continue;
    if (word.kind === 'hebrew') hebrew++;
    else if (word.kind === 'english') english++;
  }
  if (hebrew + english === 0) return previous ?? 'rtl';
  return hebrew / (hebrew + english) > RTL_WORD_SHARE ? 'rtl' : 'ltr';
}

const countOf = (text: string, char: string): number => text.split(char).length - 1;

/**
 * The piece without the punctuation that belongs to the sentence around it:
 * a closing `.,;:!?` and a bracket whose pair is outside the piece. Left
 * inside, they would show on the wrong side of the piece.
 */
function trimToUnit(line: string, start: number, end: number): [number, number] {
  for (;;) {
    const piece = line.slice(start, end);
    if (piece.length <= 1) return [start, end];
    const last = piece[piece.length - 1]!;
    const first = piece[0]!;
    const closes = BRACKET_PAIRS.find(([, close]) => close === last);
    const opens = BRACKET_PAIRS.find(([open]) => open === first);
    if (SENTENCE_END.includes(last)) end--;
    else if (closes && countOf(piece, closes[1]) > countOf(piece, closes[0])) end--;
    else if (opens && countOf(piece, opens[0]) > countOf(piece, opens[1])) start++;
    else return [start, end];
  }
}

/**
 * The line as ordered runs; joined, their texts give the line unchanged. A
 * run of the other direction goes from its first word to its last one, and
 * never crosses a word of the line's own direction or a `|` / `—` separator.
 * Digits and punctuation between two of its words stay in it; a value after
 * a `key:` word stays with its key.
 */
export function directionRunsOf(line: string, dir: Direction): DirectionRun[] {
  const other: WordKind = dir === 'rtl' ? 'english' : 'hebrew';
  const isolate: Direction = dir === 'rtl' ? 'ltr' : 'rtl';
  const words = wordsOf(line);
  const runs: DirectionRun[] = [];
  let done = 0;
  let i = 0;
  while (i < words.length) {
    if (words[i]!.kind !== other) {
      i++;
      continue;
    }
    let last = i;
    for (let k = i + 1; k < words.length; k++) {
      const word = words[k]!;
      if (SEPARATORS.has(word.text) || (word.kind !== other && word.kind !== 'none')) break;
      const afterKey = k === last + 1 && words[last]!.text.endsWith(':');
      if (word.kind === other || afterKey) last = k;
    }
    const [start, end] = trimToUnit(line, words[i]!.start, words[last]!.end);
    if (start > done) runs.push({ text: line.slice(done, start) });
    runs.push({ text: line.slice(start, end), isolate });
    done = end;
    i = last + 1;
  }
  if (done < line.length || runs.length === 0) runs.push({ text: line.slice(done) });
  return runs;
}

/** A text as lines, each with its direction and its runs. A blank line keeps the direction of the line before it. */
export function directedLinesOf(text: string): DirectedLine[] {
  let previous: Direction | undefined;
  return text.split('\n').map((raw) => {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    const dir = lineDirectionOf(line, previous);
    previous = dir;
    return { dir, runs: directionRunsOf(line, dir) };
  });
}
