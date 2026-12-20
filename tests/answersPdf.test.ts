import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { answersPdfContent, answersPdfName, buildAnswersPdf, type AnswersPdfInput } from '../src/agents/annualReport/answersPdf.js';
import { answersView } from '../src/agents/annualReport/answersView.js';
import { answersSummary } from '../web/src/components/answersSummary.js';
import { ANNUAL_REPORT_QUESTIONS as QUESTIONS, QUESTION_TOPICS } from '../src/agents/annualReport/questions.js';
import type { ClientAnswerRow } from '../src/db/types.js';

const APPROVED = new Date('2026-12-17T11:44:00Z');
const ANSWERED = new Date('2026-12-17T11:00:00Z');

const row = (key: string, optionIds: string[], over: Partial<ClientAnswerRow> = {}): ClientAnswerRow => ({
  id: key,
  client_id: 'c',
  question_key: key,
  answer: optionIds.join(', ') || (over.free_text ?? ''),
  option_ids: optionIds,
  free_text: '',
  source: 'tap',
  quote: '',
  message_id: null,
  created_at: ANSWERED,
  updated_at: ANSWERED,
  ...over,
});

/** A married client with every question asked: "yes" wherever it opens another question. */
const ALL: ClientAnswerRow[] = QUESTIONS.map((q) => {
  if (q.kind === 'text') return row(q.key, [], { free_text: 'מכרתי Bitcoin (BTC) ב-12,500 ש"ח', source: 'text', quote: 'מכרתי Bitcoin (BTC) ב-12,500 ש"ח' });
  if (q.key === 'tax_credits') return row(q.key, q.options.filter((o) => !o.none).map((o) => o.id));
  return row(q.key, [q.options[0]!.id]);
});

const input = (rows: ClientAnswerRow[], over: Partial<AnswersPdfInput> = {}): AnswersPdfInput => {
  const approvedAt = over.approvedAt === undefined ? APPROVED : over.approvedAt;
  return {
    office: 'כהן לוי ושות\'',
    clientName: 'ישראל ישראלי',
    idNumber: '000000018',
    phone: '+972500000000',
    taxYear: 2025,
    approvedAt,
    madeAt: new Date('2026-12-20T08:00:00Z'),
    answers: answersView(QUESTIONS, rows, 2025, approvedAt).answers,
    ...over,
  };
};
// openspec `client-answers-tab`: work and a pension are two cards, and an answer under a retired key has none.
test('the answers tab shows the work question and the pension question apart, and no card for a retired key', () => {
  const rows = [row('marital_status', ['single']), row('worked_as_employee', ['yes']), row('received_pension', ['no']), row('employee_or_pension', ['yes'])];
  const { answers } = answersView(QUESTIONS, rows, 2025, null);
  assert.deepEqual(answers.slice(0, 3).map((a) => [a.key, a.question, a.answer]), [
    ['marital_status', 'מה היה המצב המשפחתי שלך בסוף שנת המס 2025?', 'single'],
    ['worked_as_employee', 'האם עבדת כשכיר/ה?', 'yes'],
    ['received_pension', 'האם קיבלת קצבת פנסיה?', 'no'],
  ]);
  assert.equal(answers.some((a) => a.key === 'employee_or_pension'), false);
  // The header of the tab: 3 of the 14 questions a single client with nothing special is asked.
  assert.deepEqual(answersSummary(answers), { answered: 3, total: 14 });
});

const itemOf = (data: AnswersPdfInput, question: RegExp) => answersPdfContent(data).topics.flatMap((t) => t.items).find((i) => question.test(i.question))!;
const open = async (data: AnswersPdfInput) => PDFDocument.load(await buildAnswersPdf(data), { updateMetadata: false });

describe('the topics', () => {
  test('every question has exactly one topic, in the order of the questions', () => {
    assert.deepEqual(QUESTION_TOPICS.flatMap((t) => t.keys), QUESTIONS.map((q) => q.key));
  });
});

describe('which answers are a "no"', () => {
  const negativeOf = (key: string, optionIds: string[]) => {
    const parents = ALL.filter((r) => r.question_key !== key);
    return answersView(QUESTIONS, [...parents, row(key, optionIds)], 2025, null).answers.find((a) => a.key === key)!;
  };
  test('a "no" and every "none of these" is negative', () => {
    for (const [key, option, label] of [
      ['rent_income', 'no', 'לא'],
      ['ni_benefits', 'none', 'לא קיבלתי'],
      ['self_employed_deposits', 'none', 'לא הפקדתי'],
      ['tax_credits', 'none', 'אין זכאות לאף אחד'],
    ] as const) {
      assert.deepEqual([negativeOf(key, [option]).options, negativeOf(key, [option]).negative], [[label], true]);
    }
  });
  test('a chosen option, a family status and an unanswered question are not', () => {
    assert.equal(negativeOf('marital_status', ['married']).negative, false);
    assert.equal(negativeOf('tax_credits', ['donations']).negative, false);
    assert.equal(answersView(QUESTIONS, [], 2025, null).answers.some((a) => a.negative), false);
  });
});

describe('the texts of the file', () => {
  test('the top names the office, the client and the approval', () => {
    const content = answersPdfContent(input(ALL));
    assert.equal(content.office, "משרד כהן לוי ושות'");
    assert.deepEqual(content.details.map((d) => d.value), ['ישראל ישראלי', '000000018', '050-000-0000', '17.12.2026']);
    assert.equal(content.draft, null);
    assert.match(content.footer, /20\.12\.2026/);
  });

  test('an office whose name starts with the word "office" does not get it twice', () => {
    assert.equal(answersPdfContent(input(ALL, { office: 'משרד כהן' })).office, 'משרד כהן');
  });

  test('a missing ID number and phone say so', () => {
    const values = answersPdfContent(input(ALL, { idNumber: null, phone: null })).details.map((d) => d.value);
    assert.deepEqual(values.slice(1, 3), ['לא רשומה', 'לא רשום']);
  });

  test('before the approval the file is a draft and the open questions say so', () => {
    const data = input([row('marital_status', ['single'])], { approvedAt: null });
    const content = answersPdfContent(data);
    assert.match(content.draft ?? '', /^טיוטה/);
    assert.equal(content.details[3]!.value, 'טרם אושר');
    assert.equal(itemOf(data, /שכר דירה/).open, true);
    assert.equal(itemOf(data, /המצב המשפחתי/).open, false);
  });

  test('the file holds the questions of the tab, in the same order', () => {
    const data = input(ALL);
    assert.deepEqual(answersPdfContent(data).topics.flatMap((t) => t.items.map((i) => i.question)), data.answers.map((a) => a.question));
    assert.equal(data.answers.length, QUESTIONS.length);
    const single = input([row('marital_status', ['single'])], { approvedAt: null });
    assert.ok(answersPdfContent(single).topics.flatMap((t) => t.items).every((i) => !i.question.includes('ובן/ת הזוג')));
  });

  test('a topic with no question that was due is left out', () => {
    const data = input(ALL);
    const only = { ...data, answers: data.answers.filter((a) => a.key === 'grants') };
    assert.deepEqual(answersPdfContent(only).topics.map((t) => t.title), ['זיכויים ומענקים']);
  });

  test('the client\'s own words stand under an answer that was read from them, and not under a tapped one', () => {
    const corrected = ALL.map((r) => (r.question_key === 'rented_apartments' ? row(r.question_key, ['three'], { source: 'text', quote: 'בעצם השכרתי 3 דירות' }) : r));
    const item = itemOf(input(corrected), /כמה דירות/);
    assert.deepEqual([item.chips, item.quote, item.changed], [['3'], 'בדברי הלקוח: "בעצם השכרתי 3 דירות"', null]);
    assert.equal(itemOf(input(ALL), /כמה דירות/).quote, null);
  });

  test('free text is the answer itself, without the same words again as a quote', () => {
    const item = itemOf(input(ALL), /אילו הכנסות/);
    assert.deepEqual([item.text, item.quote, item.followUp], ['מכרתי Bitcoin (BTC) ב-12,500 ש"ח', null, true]);
  });

  test('an answer changed after the approval says when', () => {
    const later = ALL.map((r) => (r.question_key === 'tax_credits' ? { ...r, updated_at: new Date('2026-12-20T07:00:00Z') } : r));
    assert.match(itemOf(input(later), /הזיכויים הבאים/).changed ?? '', /אחרי אישור הלקוח, ב-20\.12\.2026/);
    assert.equal(itemOf(input(later), /שכר דירה/).changed, null);
  });

  test('a "no" is plain and any other answer stands out', () => {
    const rows = ALL.map((r) => (r.question_key === 'asset_sale' ? row('asset_sale', ['no']) : r));
    assert.deepEqual([itemOf(input(rows), /מכרתם דירה/).plain, itemOf(input(rows), /מכרתם דירה/).chips], ['לא', []]);
    assert.deepEqual([itemOf(input(rows), /ניירות ערך/).plain, itemOf(input(rows), /ניירות ערך/).chips], [null, ['כן']]);
  });
});

describe('the file itself', () => {
  test('an approved questionnaire opens, has its title and stays small', async () => {
    const bytes = await buildAnswersPdf(input(ALL));
    assert.ok(bytes.length < 100_000);
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    assert.equal(pdf.getTitle(), 'שאלון לדוח השנתי 2025 - ישראל ישראלי');
    assert.ok(pdf.getPageCount() >= 2);
    const { width, height } = pdf.getPage(0).getSize();
    assert.deepEqual([Math.round(width), Math.round(height)], [595, 842]);
  });

  test('one question fits one page, approved or not', async () => {
    const data = input(ALL);
    const answers = data.answers.slice(0, 1);
    assert.equal((await open({ ...data, answers })).getPageCount(), 1);
    assert.equal((await open({ ...data, answers, approvedAt: null })).getPageCount(), 1);
  });

  test('a free text longer than a page goes on over the next pages', async () => {
    const data = input(ALL);
    const details = data.answers.filter((a) => a.key === 'other_income_details');
    const long = Array.from({ length: 120 }, (_, i) => `שורה ${i + 1}`).join('\n');
    // 120 lines of 14 points need more than two pages of 724 points.
    assert.equal((await open({ ...data, answers: details.map((a) => ({ ...a, freeText: long })) })).getPageCount(), 3);
  });

  test('an emoji, a very long name and a word without spaces do not fail the file', async () => {
    const data = input(ALL, { clientName: 'שם ארוך מאוד '.repeat(15), office: 'משרד גדול '.repeat(15) });
    const answers = data.answers.map((a) => (a.freeText ? { ...a, freeText: `😀 תודה ${'x'.repeat(400)}` } : a));
    assert.ok((await open({ ...data, answers })).getPageCount() >= 2);
  });
});

test('the file name holds the client and the year, without signs a file name may not have', () => {
  assert.equal(answersPdfName('ישראל ישראלי', 2025), 'ישראל ישראלי - שאלון דוח שנתי 2025.pdf');
  assert.equal(answersPdfName('א/ב "ג"', 2025), 'א-ב -ג- - שאלון דוח שנתי 2025.pdf');
  assert.equal(answersPdfName(' ', 2025), 'לקוח - שאלון דוח שנתי 2025.pdf');
});
