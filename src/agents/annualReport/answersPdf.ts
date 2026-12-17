import { readFileSync } from 'node:fs';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import { drawableText, lineWidth, oneLine, wrapLines, type Measure, type VisualLine } from '../../pdf/rtlText.js';
import type { ClientAnswerView } from './answersView.js';
import { QUESTION_TOPICS } from './questions.js';

/**
 * The questionnaire of one client as a designed PDF file (openspec
 * `questionnaire-pdf`). `answersPdfContent` decides every text of the file,
 * `buildAnswersPdf` draws it. Plain data in, bytes out: no request, no database
 * and no stored copy. Texts of the client are drawn as signs, so nothing in
 * them can become a link or markup.
 */

export interface AnswersPdfInput {
  /** The accountant's display name, as the WhatsApp messages say it. */
  office: string;
  clientName: string;
  /** Nine digits, or null when none is on file. */
  idNumber: string | null;
  /** E.164, or null when none is on file. */
  phone: string | null;
  taxYear: number;
  approvedAt: Date | null;
  madeAt: Date;
  answers: readonly ClientAnswerView[];
}

/** One question as the file prints it. */
export interface PdfItem {
  question: string;
  followUp: boolean;
  /** The chosen answers that stand out. */
  chips: string[];
  /** The answer in plain letters beside the question: a "no". */
  plain: string | null;
  open: boolean;
  /** What the client wrote as an answer; '' = nothing. */
  text: string;
  /** The client's own words the chosen answer was read from. */
  quote: string | null;
  /** The note about a change after the approval. */
  changed: string | null;
}

export interface PdfContent {
  office: string;
  title: string;
  taxYear: string;
  clientName: string;
  details: { label: string; value: string }[];
  draft: string | null;
  topics: { title: string; items: PdfItem[] }[];
  footer: string;
}

const TITLE = 'שאלון לדוח השנתי';
const OPEN = 'טרם נענתה';

const israelDate = (date: Date): string =>
  new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', year: 'numeric' }).format(date);

/** An Israeli mobile number the way people write it; any other number as it is stored. */
const localPhone = (phone: string): string => phone.replace(/^\+972(\d{2})(\d{3})(\d{4})$/, '0$1-$2-$3');

/** Every text of the file, in its order. Pure. */
export function answersPdfContent(input: AnswersPdfInput): PdfContent {
  const { approvedAt } = input;
  const item = (view: ClientAnswerView): PdfItem => {
    // An answer from before the questions had options holds only its text.
    const text = view.freeText || (view.options.length === 0 ? (view.answer ?? '') : '');
    const readFromText = view.source === 'text' && view.options.length > 0 && view.quote !== null && view.quote !== text;
    const changedAt = approvedAt && view.answeredAt && new Date(view.answeredAt) > approvedAt ? new Date(view.answeredAt) : null;
    return {
      question: view.question,
      followUp: view.parentKey !== null,
      chips: view.negative ? [] : view.options,
      plain: view.negative ? view.options.join(', ') : null,
      open: view.answer === null,
      text,
      quote: readFromText ? `בדברי הלקוח: "${view.quote}"` : null,
      changed: changedAt ? `התשובה עודכנה אחרי אישור הלקוח, ב-${israelDate(changedAt)}.` : null,
    };
  };
  return {
    office: /^משרד(\s|$)/.test(input.office) ? input.office : `משרד ${input.office}`,
    title: TITLE,
    taxYear: String(input.taxYear),
    clientName: input.clientName,
    details: [
      { label: 'שם הלקוח', value: input.clientName },
      { label: 'תעודת זהות', value: input.idNumber || 'לא רשומה' },
      { label: 'טלפון', value: input.phone ? localPhone(input.phone) : 'לא רשום' },
      { label: 'אישור הלקוח', value: approvedAt ? israelDate(approvedAt) : 'טרם אושר' },
    ],
    draft: approvedAt ? null : 'טיוטה: הלקוח עוד לא אישר את התשובות, והן יכולות להשתנות.',
    topics: QUESTION_TOPICS.map((topic) => ({
      title: topic.titleHe,
      items: input.answers.filter((a) => topic.keys.includes(a.key)).map(item),
    })).filter((topic) => topic.items.length > 0),
    footer: `התשובות נאספו בשיחת וואטסאפ. הקובץ הופק ב-${israelDate(input.madeAt)}.`,
  };
}

const ILLEGAL_IN_FILENAME = /[\\/:*?"<>|]|\p{Cc}/gu;

/** The name the file saves under. */
export function answersPdfName(clientName: string, taxYear: number): string {
  return `${clientName.replace(ILLEGAL_IN_FILENAME, '-').trim() || 'לקוח'} - שאלון דוח שנתי ${taxYear}.pdf`;
}

// --- Drawing -------------------------------------------------------------

const hex = (value: string): RGB => {
  const part = (at: number) => parseInt(value.slice(at, at + 2), 16) / 255;
  return rgb(part(1), part(3), part(5));
};
const COLOR = {
  ink: hex('#1b2733'),
  navy: hex('#1f3f66'),
  tint: hex('#e4ecf6'),
  muted: hex('#5f6c7a'),
  line: hex('#dde3ea'),
  panel: hex('#f5f7fa'),
  warn: hex('#8a4b00'),
  warnTint: hex('#fdf0dc'),
};

// A4 in points. Every `top` below is measured from the top of the page.
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const LEFT = 46;
const RIGHT = PAGE_WIDTH - LEFT;
/** Where the questions end; the footer is under it. */
const CONTENT_BOTTOM = PAGE_HEIGHT - 54;
/** Where the questions start on every page after the first. */
const CONTENT_TOP = 64;

/** The right edge of the answers; the questions are to the right of it. */
const ANSWER_RIGHT = LEFT + 178;
const QUESTION_LINE = 15;
const CHIP_ROW = 21;
const NOTE_LINE = 14;
const ITEM_PADDING = 8;

const FONT_FILES = { regular: 'Rubik-Regular.ttf', medium: 'Rubik-Medium.ttf', bold: 'Rubik-Bold.ttf' } as const;
type Weight = keyof typeof FONT_FILES;

const fontBytes = new Map<Weight, Uint8Array>();
/** The font file, read once per process. */
function fontFile(weight: Weight): Uint8Array {
  let bytes = fontBytes.get(weight);
  if (!bytes) {
    bytes = readFileSync(new URL(`../../pdf/fonts/${FONT_FILES[weight]}`, import.meta.url));
    fontBytes.set(weight, bytes);
  }
  return bytes;
}

interface TextStyle {
  weight: Weight;
  size: number;
  color: RGB;
}
interface StyledLine {
  line: VisualLine;
  style: TextStyle;
}

const STYLE = {
  question: { weight: 'regular', size: 10.5, color: COLOR.ink },
  plain: { weight: 'regular', size: 10.5, color: COLOR.muted },
  open: { weight: 'medium', size: 10, color: COLOR.warn },
  chip: { weight: 'medium', size: 10, color: COLOR.navy },
  text: { weight: 'medium', size: 10.5, color: COLOR.ink },
  quote: { weight: 'regular', size: 9, color: COLOR.muted },
  changed: { weight: 'regular', size: 9, color: COLOR.warn },
  topic: { weight: 'bold', size: 12.5, color: COLOR.navy },
  heading: { weight: 'bold', size: 25, color: COLOR.navy },
  above: { weight: 'medium', size: 11, color: COLOR.muted },
  label: { weight: 'regular', size: 9, color: COLOR.muted },
  value: { weight: 'medium', size: 11.5, color: COLOR.ink },
  draft: { weight: 'medium', size: 10, color: COLOR.warn },
  running: { weight: 'medium', size: 9, color: COLOR.muted },
  footer: { weight: 'regular', size: 8.5, color: COLOR.muted },
} satisfies Record<string, TextStyle>;

/** A question measured and broken into lines, ready to be placed. */
interface ItemLayout {
  item: PdfItem;
  /** The right edge of the question; a follow-up question is moved in. */
  right: number;
  question: VisualLine[];
  chips: { left: number; row: number; width: number; line: VisualLine }[];
  /** The height of the question and the answer beside it. */
  headHeight: number;
  /** The lines under them, over the whole width. */
  notes: StyledLine[];
  height: number;
}

/** The PDF file. Letters the font does not hold are left out. */
export async function buildAnswersPdf(input: AnswersPdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const embed = (weight: Weight) => pdf.embedFont(fontFile(weight), { subset: true });
  const fonts: Record<Weight, PDFFont> = { regular: await embed('regular'), medium: await embed('medium'), bold: await embed('bold') };
  // The three weights hold the same letters.
  const inFont = new Set(fonts.regular.getCharacterSet());

  const content = answersPdfContent(input);
  const heading = `${content.title} ${content.taxYear}`;
  pdf.setTitle(`${heading} - ${content.clientName}`, { showInWindowTitleBar: true });
  pdf.setLanguage('he');
  pdf.setCreationDate(input.madeAt);
  pdf.setModificationDate(input.madeAt);

  const measure = (style: TextStyle): Measure => (piece) => fonts[style.weight].widthOfTextAtSize(piece, style.size);
  const clean = (text: string) => drawableText(text, (codePoint) => inFont.has(codePoint));
  const wrap = (text: string, style: TextStyle, max: number) => wrapLines(clean(text), measure(style), max);
  const wrapStyled = (text: string | null, style: TextStyle, max: number): StyledLine[] => (text ? wrap(text, style, max).map((line) => ({ line, style })) : []);
  const single = (text: string) => oneLine(clean(text));
  const widthOf = (line: VisualLine, style: TextStyle) => lineWidth(line, measure(style));

  let page!: PDFPage;
  let y = 0;

  const drawLine = (line: VisualLine, right: number, top: number, style: TextStyle) => {
    const font = fonts[style.weight];
    let x = right - widthOf(line, style);
    for (const piece of line) {
      page.drawText(piece, { x, y: PAGE_HEIGHT - top - style.size * 0.8, font, size: style.size, color: style.color });
      x += font.widthOfTextAtSize(piece, style.size);
    }
  };
  const drawAtLeft = (line: VisualLine, top: number, style: TextStyle) => drawLine(line, LEFT + widthOf(line, style), top, style);
  const drawBox = (left: number, top: number, width: number, height: number, radius: number, color: RGB) => {
    const [w, h, r] = [width, height, radius];
    const path = `M${r},0 H${w - r} Q${w},0 ${w},${r} V${h - r} Q${w},${h} ${w - r},${h} H${r} Q0,${h} 0,${h - r} V${r} Q0,0 ${r},0 Z`;
    page.drawSvgPath(path, { x: left, y: PAGE_HEIGHT - top, color });
  };
  const drawRule = (top: number, color = COLOR.line, thickness = 0.7) =>
    page.drawLine({ start: { x: LEFT, y: PAGE_HEIGHT - top }, end: { x: RIGHT, y: PAGE_HEIGHT - top }, color, thickness });

  const startPage = () => {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    drawLine(single(heading), RIGHT, 34, STYLE.running);
    // A very long name is cut here only; the first page has it in full.
    drawAtLeft(wrap(content.clientName, STYLE.running, 300)[0] ?? [], 34, STYLE.running);
    drawRule(50);
    y = CONTENT_TOP;
  };
  const keepTogether = (height: number) => {
    if (y + height > CONTENT_BOTTOM) startPage();
  };

  /** Whose questionnaire this is: the top of the first page. */
  const drawTop = () => {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 6, width: PAGE_WIDTH, height: 6, color: COLOR.navy });
    const office = wrap(content.office, STYLE.above, RIGHT - LEFT - 100);
    office.forEach((line, i) => drawLine(line, RIGHT, 40 + i * NOTE_LINE, STYLE.above));
    const titleTop = 59 + (office.length - 1) * NOTE_LINE;
    drawLine(single(content.title), RIGHT, titleTop, STYLE.heading);
    drawAtLeft(single('שנת המס'), 40, STYLE.above);
    drawAtLeft(single(content.taxYear), 59, STYLE.heading);
    y = titleTop + 45;

    const column = (RIGHT - LEFT) / content.details.length;
    const details = content.details.map(({ label, value }) => ({ label: single(label), value: wrap(value, STYLE.value, column - 20) }));
    const panel = 54 + (Math.max(...details.map((d) => d.value.length)) - 1) * QUESTION_LINE;
    drawBox(LEFT, y, RIGHT - LEFT, panel, 6, COLOR.panel);
    details.forEach(({ label, value }, i) => {
      const right = RIGHT - 14 - i * column;
      drawLine(label, right, y + 13, STYLE.label);
      value.forEach((line, n) => drawLine(line, right, y + 28 + n * QUESTION_LINE, STYLE.value));
    });
    y += panel + 10;

    if (content.draft) {
      drawBox(LEFT, y, RIGHT - LEFT, 26, 5, COLOR.warnTint);
      drawLine(single(content.draft), RIGHT - 14, y + 8, STYLE.draft);
      y += 36;
    }
    y += 8;
  };

  const layoutItem = (item: PdfItem): ItemLayout => {
    const right = RIGHT - (item.followUp ? 16 : 0);
    const question = wrap(item.question, STYLE.question, right - ANSWER_RIGHT - 18);
    // The chosen answers fill rows from the right edge of their column.
    let edge = ANSWER_RIGHT;
    let row = 0;
    const chips = item.chips.map((label) => {
      const line = single(label);
      const width = widthOf(line, STYLE.chip) + 18;
      if (edge !== ANSWER_RIGHT && edge - width < LEFT) {
        edge = ANSWER_RIGHT;
        row += 1;
      }
      const left = edge - width;
      edge = left - 5;
      return { left, row, width, line };
    });
    const notesWidth = right - LEFT - 24;
    const notes = [
      ...wrapStyled(item.text, STYLE.text, notesWidth),
      ...wrapStyled(item.quote, STYLE.quote, notesWidth),
      ...wrapStyled(item.changed, STYLE.changed, notesWidth),
    ];
    const headHeight = Math.max(question.length * QUESTION_LINE, chips.length > 0 ? (row + 1) * CHIP_ROW - 2 : QUESTION_LINE);
    const notesHeight = notes.length > 0 ? 4 + notes.length * NOTE_LINE : 0;
    return { item, right, question, chips, headHeight, notes, height: ITEM_PADDING + headHeight + notesHeight + ITEM_PADDING };
  };

  const drawItem = ({ item, right, question, chips, headHeight, notes, height }: ItemLayout) => {
    // The line beside a follow-up question, one piece for each page it is on.
    let barTop = y + 5;
    const endBar = (bottom: number) => {
      if (item.followUp) page.drawRectangle({ x: RIGHT - 5, y: PAGE_HEIGHT - bottom, width: 1.6, height: bottom - barTop, color: COLOR.tint });
    };
    const bottom = y + height;

    question.forEach((line, i) => drawLine(line, right, y + ITEM_PADDING + 2 + i * QUESTION_LINE, STYLE.question));
    if (item.open) drawLine(single(OPEN), ANSWER_RIGHT, y + ITEM_PADDING + 2, STYLE.open);
    if (item.plain) drawLine(single(item.plain), ANSWER_RIGHT, y + ITEM_PADDING + 2, STYLE.plain);
    for (const chip of chips) {
      const top = y + ITEM_PADDING - 2 + chip.row * CHIP_ROW;
      drawBox(chip.left, top, chip.width, 19, 9.5, COLOR.tint);
      drawLine(chip.line, chip.left + chip.width - 9, top + 5, STYLE.chip);
    }

    let continued = false;
    y += ITEM_PADDING + headHeight + 4;
    for (const { line, style } of notes) {
      // Only an answer longer than a page gets here: the rest goes on over the next pages.
      if (y + NOTE_LINE > CONTENT_BOTTOM) {
        endBar(y);
        startPage();
        barTop = y;
        continued = true;
      }
      drawLine(line, right - 12, y + 1, style);
      y += NOTE_LINE;
    }
    y = continued ? y + ITEM_PADDING : bottom;
    endBar(y - 5);
  };

  drawTop();
  for (const topic of content.topics) {
    const items = topic.items.map(layoutItem);
    const pageRoom = CONTENT_BOTTOM - CONTENT_TOP;
    // An item longer than a page starts wherever its question and a few lines fit.
    const startHeight = (layout: ItemLayout) => (layout.height <= pageRoom - 30 ? layout.height : ITEM_PADDING + layout.headHeight + 4 + 3 * NOTE_LINE);
    keepTogether(30 + startHeight(items[0]!));
    drawLine(single(topic.title), RIGHT, y + 6, STYLE.topic);
    y += 25;
    drawRule(y, COLOR.navy, 1);
    items.forEach((layout, i) => {
      if (i > 0) {
        const before = page;
        keepTogether(startHeight(layout));
        if (page === before) drawRule(y);
      }
      drawItem(layout);
    });
    y += 12;
  }

  const pages = pdf.getPages();
  pages.forEach((each, i) => {
    page = each;
    drawRule(PAGE_HEIGHT - 40);
    drawLine(single(content.footer), RIGHT, PAGE_HEIGHT - 31, STYLE.footer);
    drawAtLeft(single(`עמוד ${i + 1} מתוך ${pages.length}`), PAGE_HEIGHT - 31, STYLE.footer);
  });
  return pdf.save();
}
