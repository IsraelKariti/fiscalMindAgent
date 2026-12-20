import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ANNUAL_REPORT_QUESTIONS as QUESTIONS, QUESTION_TOPICS, RETIRED_QUESTION_KEYS, TYPES_NOT_ASKED, TYPE_WANTED_BY } from '../src/agents/annualReport/questions.js';
import { ANNUAL_REPORT_DOCUMENT_CATALOG } from '../src/agents/annualReport/catalog.js';
import { questionFormDefinition } from '../src/agents/annualReport/questionForms.js';
import {
  answerTextHe,
  checkChoice,
  CONTROL_BODY_MAX,
  dueQuestions,
  matchNumbers,
  matchTyped,
  numberedText,
  openQuestions,
  questionOf,
  questionText,
  questionnaireStep,
  readReply,
  readTapId,
  REPLY_MAX,
  replyMax,
  ruledOutTypes,
  summaryText,
  SUMMARY_KEY,
  SUMMARY_QUESTION,
  SUMMARY_TEXT_MAX,
  tapId,
  TEXT_BODY_MAX,
  type GivenAnswer,
} from '../src/agents/annualReport/questionnaire.js';

// openspec `intake-questions` + `questionnaire-conversation`: the office's fixed
// list and the pure rules that read it.

const q = (key: string) => questionOf(QUESTIONS, key)!;
type Short = Record<string, string | string[] | { text: string }>;
const given = (short: Short): Map<string, GivenAnswer> =>
  new Map(
    Object.entries(short).map(([key, v]) => [
      key,
      typeof v === 'string' ? { optionIds: [v], text: '' } : Array.isArray(v) ? { optionIds: v, text: '' } : { optionIds: [], text: v.text },
    ]),
  );
const NOTHING: Short = {
  marital_status: 'single',
  worked_as_employee: 'no',
  received_pension: 'no',
  own_business: 'no',
  ni_benefits: 'none',
  private_life_insurance: 'no',
  rent_income: 'no',
  securities_investments: 'no',
  income_abroad: 'no',
  asset_sale: 'no',
  tax_credits: 'none',
  grants: 'none',
  other_income: 'no',
  note_to_advisor: 'no',
};
/** The same for a married client: the questions about the spouse are answered "no" too. */
const NOTHING_MARRIED: Short = {
  ...NOTHING,
  marital_status: 'married',
  spouse_worked_as_employee: 'no',
  spouse_received_pension: 'no',
  spouse_own_business: 'no',
  spouse_ni_benefits: 'none',
  spouse_private_life_insurance: 'no',
  spouse_securities_investments: 'no',
  spouse_grants: 'none',
};
const married = () => given({ marital_status: 'married' });
const nextKey = (short: Short, approved = false): string => {
  const step = questionnaireStep(QUESTIONS, given(short), approved);
  return step.kind === 'ask' ? step.question.key : step.kind;
};
const ruledOut = (short: Short): string[] => ruledOutTypes(QUESTIONS, given(short)).map((r) => r.typeKey);

describe('the question list', () => {
  it('holds the twenty-eight questions in order', () => {
    assert.deepEqual(
      QUESTIONS.map((x) => x.key),
      [
        'marital_status', 'worked_as_employee', 'spouse_worked_as_employee', 'received_pension', 'spouse_received_pension', 'own_business', 'spouse_own_business',
        'self_employed_deposits', 'spouse_self_employed_deposits', 'ni_benefits', 'spouse_ni_benefits', 'private_life_insurance', 'spouse_private_life_insurance',
        'rent_income', 'rented_apartments', 'lives_in_rent', 'securities_investments', 'spouse_securities_investments', 'income_abroad', 'asset_sale', 'tax_credits',
        'tax_credits_other', 'grants', 'spouse_grants', 'other_income', 'other_income_details', 'note_to_advisor', 'note_to_advisor_details',
      ],
    );
    assert.ok(questionText(q('marital_status'), new Map(), 2025).includes('2025'));
    assert.ok(QUESTIONS.every((x) => !questionText(x, new Map(), 2025).includes('{{')));
  });

  it('uses no retired key: the earlier list and the two combined work-or-pension questions', () => {
    assert.equal(RETIRED_QUESTION_KEYS.length, 19);
    for (const key of ['employee_or_pension', 'spouse_employee_or_pension']) assert.ok(RETIRED_QUESTION_KEYS.includes(key), key);
    for (const x of [...QUESTIONS, SUMMARY_QUESTION]) assert.equal(RETIRED_QUESTION_KEYS.includes(x.key), false, x.key);
  });

  it('every question has exactly one topic of the PDF file, in the order of the list', () => {
    assert.deepEqual(
      QUESTION_TOPICS.flatMap((t) => t.keys),
      QUESTIONS.map((x) => x.key),
    );
    assert.equal(QUESTION_TOPICS[0]!.titleHe, 'מצב משפחתי, עבודה ופנסיה');
  });

  // openspec `intake-questions`, "Yes-or-no questions open with האם".
  it('twenty-three texts open with "האם"; the other five have a question word of their own or ask for a text', () => {
    const texts = (x: (typeof QUESTIONS)[number]): string[] => [x.textHe, ...(x.textAloneHe ? [x.textAloneHe] : [])];
    const without = QUESTIONS.filter((x) => !x.textHe.startsWith('האם '));
    assert.deepEqual(
      without.map((x) => x.key),
      ['marital_status', 'rented_apartments', 'tax_credits_other', 'other_income_details', 'note_to_advisor_details'],
    );
    assert.equal(QUESTIONS.length - without.length, 23);
    // The second text of a question opens the same way as its first.
    for (const x of QUESTIONS) assert.equal(new Set(texts(x).map((t) => t.startsWith('האם '))).size, 1, x.key);
    assert.equal(q('spouse_worked_as_employee').textHe, 'האם בן/ת הזוג עבד/ה כשכיר/ה?');
  });

  it('fits the WhatsApp controls: 20 characters on a button, 24 in a list, 30 in a form, two or four options', () => {
    for (const x of [...QUESTIONS, SUMMARY_QUESTION]) {
      if (x.kind === 'text') {
        assert.equal(x.options.length, 0, x.key);
        continue;
      }
      const max = x.kind === 'several' ? 30 : x.options.length <= 3 ? 20 : 24;
      for (const o of x.options) assert.ok(o.labelHe.length <= max, `${x.key}: ${o.labelHe}`);
      if (x.kind === 'one') assert.ok([2, 4].includes(x.options.length), `${x.key} has ${x.options.length} options: no content for it`);
      else assert.ok(x.formKey, x.key);
      assert.equal(new Set(x.options.map((o) => o.id)).size, x.options.length, x.key);
      for (const o of x.options) assert.deepEqual(readTapId(tapId(x.key, o.id)), { questionKey: x.key, optionId: o.id });
    }
  });

  it('names no amount of money', () => {
    for (const x of QUESTIONS) assert.equal(/\d|₪|ש"ח/.test(x.textHe.replace('{{tax_year}}', '')), false, x.key);
  });

  it('two questions that share a form have the same options', () => {
    assert.deepEqual(q('ni_benefits').options, q('spouse_ni_benefits').options);
    assert.deepEqual(q('grants').options, q('spouse_grants').options);
    for (const x of QUESTIONS.filter((y) => y.formKey)) assert.deepEqual(x.options, QUESTIONS.find((y) => y.formKey === x.formKey)!.options, x.key);
  });

  // The spouse's grants question is new; the form registered for the client's question must stay up to date.
  it('the grants form offers the same three options as before the spouse question was added', () => {
    const definition = JSON.stringify(questionFormDefinition(QUESTIONS, 'grants'));
    assert.ok(definition.includes('"data-source":[{"id":"roaring_lion","title":"מענק שאגת הארי"},{"id":"reservists_aid","title":"מענק סיוע לאנשי מילואים"},{"id":"none","title":"לא קיבלתי"}]'), definition);
  });

  it('the spouse deposits question offers the same four ids as the client question, with its own "nothing" text', () => {
    assert.deepEqual(q('spouse_self_employed_deposits').options.map((o) => o.id), q('self_employed_deposits').options.map((o) => o.id));
    assert.equal(q('self_employed_deposits').options.at(-1)!.labelHe, 'לא הפקדתי');
    assert.equal(q('spouse_self_employed_deposits').options.at(-1)!.labelHe, 'לא הפקיד/ה');
  });

  it('covers every document type except the catch-all: by an answer, or as one the office does not ask about', () => {
    const covered = [...Object.keys(TYPE_WANTED_BY), ...TYPES_NOT_ASKED];
    assert.equal(new Set(covered).size, covered.length);
    assert.deepEqual([...covered, 'ar_other'].sort(), ANNUAL_REPORT_DOCUMENT_CATALOG.map((t) => t.key).sort());
    for (const [type, wantedBy] of Object.entries(TYPE_WANTED_BY)) {
      for (const [key, options] of Object.entries(wantedBy)) {
        assert.ok(options.every((id) => q(key).options.some((o) => o.id === id && !o.none)), `${type}: ${key}`);
        assert.ok(q(key).decides.includes(type));
      }
    }
  });
});

describe('what comes next', () => {
  it('starts with the family status and skips the spouse of a single client', () => {
    assert.equal(nextKey({}), 'marital_status');
    assert.equal(nextKey({ marital_status: 'single', worked_as_employee: 'yes' }), 'received_pension');
    assert.equal(nextKey({ marital_status: 'single', worked_as_employee: 'yes', received_pension: 'no' }), 'own_business');
    assert.equal(nextKey({ marital_status: 'married', worked_as_employee: 'yes' }), 'spouse_worked_as_employee');
  });

  // openspec `intake-questions`: each spouse question stands directly after the client's question on the same subject.
  it('a married client with nothing special is asked each spouse question directly after the client question', () => {
    const asked: string[] = [];
    const answers: Short = {};
    for (let next = nextKey(answers); next !== 'summary'; next = nextKey(answers)) {
      asked.push(next);
      answers[next] = NOTHING_MARRIED[next]!;
    }
    assert.deepEqual(asked, [
      'marital_status', 'worked_as_employee', 'spouse_worked_as_employee', 'received_pension', 'spouse_received_pension', 'own_business', 'spouse_own_business',
      'ni_benefits', 'spouse_ni_benefits', 'private_life_insurance', 'spouse_private_life_insurance', 'rent_income', 'securities_investments',
      'spouse_securities_investments', 'income_abroad', 'asset_sale', 'tax_credits', 'grants', 'spouse_grants', 'other_income', 'note_to_advisor',
    ]);
  });

  it('the two business questions stand together, then the deposits of whoever has a business', () => {
    const upTo: Short = { marital_status: 'married', worked_as_employee: 'no', spouse_worked_as_employee: 'no', received_pension: 'no', spouse_received_pension: 'no' };
    assert.equal(nextKey({ ...upTo, own_business: 'yes' }), 'spouse_own_business');
    assert.equal(nextKey({ ...upTo, own_business: 'yes', spouse_own_business: 'yes' }), 'self_employed_deposits');
    assert.equal(nextKey({ ...upTo, own_business: 'yes', spouse_own_business: 'yes', self_employed_deposits: 'none' }), 'spouse_self_employed_deposits');
    assert.equal(nextKey({ ...upTo, own_business: 'no', spouse_own_business: 'yes' }), 'spouse_self_employed_deposits');
    assert.equal(nextKey({ ...upTo, own_business: 'yes', spouse_own_business: 'no', self_employed_deposits: 'none' }), 'ni_benefits');
    assert.equal(nextKey({ ...upTo, own_business: 'no', spouse_own_business: 'no' }), 'ni_benefits');
    // A single client goes from the business straight to the deposits.
    assert.equal(nextKey({ marital_status: 'single', worked_as_employee: 'no', received_pension: 'no', own_business: 'yes' }), 'self_employed_deposits');
  });

  // openspec `intake-questions`, "An answer to the combined question": a stored answer under a retired key counts nowhere.
  it('an answer to the retired combined question counts nowhere: the work question is still asked', () => {
    const old: Short = { marital_status: 'single', employee_or_pension: 'yes' };
    assert.equal(nextKey(old), 'worked_as_employee');
    assert.equal(summaryText(QUESTIONS, given(old)).includes('כן'), false);
    assert.ok(ruledOut({ ...NOTHING, employee_or_pension: 'yes' }).includes('ar_form_106'));
  });

  it('asks a follow-up only after "yes"', () => {
    const before = { ...NOTHING, rent_income: 'yes' };
    assert.equal(nextKey(before), 'rented_apartments');
    assert.equal(nextKey({ ...before, rented_apartments: 'two' }), 'lives_in_rent');
    assert.equal(nextKey({ ...NOTHING, tax_credits: ['degree', 'other'] }), 'tax_credits_other');
    assert.equal(nextKey({ ...NOTHING, other_income: 'yes' }), 'other_income_details');
  });

  it('a client with nothing special is asked fourteen questions, then gets the summary', () => {
    assert.equal(dueQuestions(QUESTIONS, given(NOTHING)).length, 14);
    assert.equal(dueQuestions(QUESTIONS, given(NOTHING_MARRIED)).length, 21);
    assert.equal(nextKey(NOTHING_MARRIED), 'summary');
    assert.equal(nextKey(NOTHING), 'summary');
    assert.equal(nextKey({ ...NOTHING, [SUMMARY_KEY]: 'needs_fix' }), 'ask_correction');
    assert.equal(nextKey(NOTHING, true), 'approved');
  });

  it('a corrected family status closes the spouse questions and keeps their answers', () => {
    const answers = given({ ...NOTHING, marital_status: 'divorced', spouse_worked_as_employee: 'yes', spouse_ni_benefits: ['maternity'] });
    assert.equal(openQuestions(QUESTIONS, answers).length, 0);
    assert.equal(summaryText(QUESTIONS, answers).includes('בן/ת הזוג'), false);
    assert.ok(ruledOutTypes(QUESTIONS, answers).some((r) => r.typeKey === 'ar_form_106'));
  });

  // openspec `intake-questions`, "The business question is the same for every client".
  it('the business question has one text, about the client only', () => {
    assert.equal(q('own_business').textAloneHe, undefined);
    const text = questionText(q('own_business'), married(), 2025);
    assert.equal(text, 'האם היה לך עסק עצמאי (עוסק פטור או מורשה) או חלק בשותפות?');
    assert.equal(questionText(q('own_business'), given({ marital_status: 'single' }), 2025), text);
  });

  // openspec `intake-questions`, "Six questions are joined for both": with the tax credits question, seven have two texts.
  it('seven questions ask a married client about both, and every other client about the client only', () => {
    const joined = ['rent_income', 'rented_apartments', 'lives_in_rent', 'income_abroad', 'asset_sale', 'tax_credits', 'other_income'];
    assert.deepEqual(QUESTIONS.filter((x) => x.textAloneHe).map((x) => x.key), joined);
    for (const key of joined) {
      assert.equal(questionText(q(key), married(), 2025), q(key).textHe, key);
      for (const status of ['single', 'divorced', 'widowed']) assert.equal(questionText(q(key), given({ marital_status: status }), 2025), q(key).textAloneHe, key);
      assert.equal(q(key).textAloneHe!.includes('הזוג'), false, key);
    }
    for (const key of ['rent_income', 'income_abroad', 'asset_sale', 'tax_credits', 'other_income']) assert.ok(q(key).textHe.includes('בן/ת הזוג'), key);
    assert.equal(questionText(q('rented_apartments'), married(), 2025), 'כמה דירות השכרתם?');
    assert.equal(questionText(q('lives_in_rent'), married(), 2025), 'האם אתם גרים בעצמכם בשכירות במקביל?');
    assert.equal(questionText(q('rented_apartments'), given({ marital_status: 'single' }), 2025), 'כמה דירות השכרת?');
  });

  it('a question about one person names the spouse only when it asks about the spouse', () => {
    for (const x of QUESTIONS.filter((y) => !y.textAloneHe)) assert.equal(x.textHe.includes('בן/ת הזוג'), x.key.startsWith('spouse_'), x.key);
    for (const x of QUESTIONS.filter((y) => y.key.startsWith('spouse_'))) {
      assert.ok(x.topicHe.endsWith('של בן/ת הזוג'), x.key);
      assert.ok(x.dueWhen && (x.dueWhen.key === 'marital_status' || x.dueWhen.key.startsWith('spouse_')), x.key);
    }
  });
});

describe('what a reply means', () => {
  it('a typed answer counts as a tap only when it is the whole text', () => {
    assert.deepEqual(matchTyped(q('rent_income'), ' כן. '), ['yes']);
    assert.deepEqual(matchTyped(q('rented_apartments'), '2'), ['two']);
    assert.deepEqual(matchTyped(SUMMARY_QUESTION, 'הכל נכון!'), ['all_correct']);
    assert.equal(matchTyped(q('rent_income'), 'כן, דירה אחת'), null);
    assert.equal(matchTyped(q('other_income_details'), 'כן'), null);
  });

  it('numbers name the options of a numbered question', () => {
    assert.deepEqual(matchNumbers(q('ni_benefits'), '1, 3'), ['reserve_duty', 'maternity']);
    assert.deepEqual(matchNumbers(q('ni_benefits'), '3 ו-1'), ['reserve_duty', 'maternity']);
    assert.deepEqual(matchNumbers(q('tax_credits'), '11'), ['none']);
    assert.equal(matchNumbers(q('ni_benefits'), '9'), null);
    assert.equal(matchNumbers(q('ni_benefits'), '0'), null);
    assert.equal(matchNumbers(q('ni_benefits'), '1 חודש'), null);
  });

  it('refuses a choice the question cannot have', () => {
    assert.equal(checkChoice(q('ni_benefits'), ['reserve_duty', 'maternity']), 'ok');
    assert.equal(checkChoice(q('ni_benefits'), ['reserve_duty', 'none']), 'none_with_others');
    assert.equal(checkChoice(q('ni_benefits'), ['donations']), 'unknown');
    assert.equal(checkChoice(q('rent_income'), ['yes', 'no']), 'too_many');
    assert.equal(checkChoice(q('rent_income'), []), 'empty');
  });

  // The two grants questions share a form: the reply names its own question.
  it('a form reply to the grants question of the spouse is stored on that question', () => {
    const form = (token: string) => ({ tappedId: null, form: { token, formKey: 'grants', optionIds: ['reservists_aid'] }, body: '', last: { questionKey: 'spouse_grants', numbered: false } });
    const spouse = readReply(QUESTIONS, form(tapId('spouse_grants')));
    assert.deepEqual(spouse && [spouse.kind, spouse.question.key], ['answer', 'spouse_grants']);
    const client = readReply(QUESTIONS, form(tapId('grants')));
    assert.deepEqual(client && [client.kind, client.question.key], ['answer', 'grants']);
  });

  it('reads only ids of its own', () => {
    assert.deepEqual(readTapId('q:ni_benefits'), { questionKey: 'ni_benefits', optionId: null });
    for (const id of ['decline', 'start', '', null, 'q:', 'q:a:b:c', 'q:rent income:yes']) assert.equal(readTapId(id), null, String(id));
  });
});

describe('the summary', () => {
  it('names the family status and what was answered "yes", and nothing else', () => {
    const text = summaryText(QUESTIONS, given({ ...NOTHING_MARRIED, worked_as_employee: 'yes', securities_investments: 'yes' }));
    assert.deepEqual(
      text.split('\n').filter((l) => l.startsWith('- ')),
      ['- מצב משפחתי: נשוי/אה', '- עבודה כשכיר/ה: כן', '- השקעות בניירות ערך: כן'],
    );
  });

  it('an answer about the spouse has a line of its own', () => {
    const text = summaryText(
      QUESTIONS,
      given({ ...NOTHING_MARRIED, spouse_received_pension: 'yes', spouse_own_business: 'yes', spouse_self_employed_deposits: 'study_fund', spouse_private_life_insurance: 'yes', spouse_securities_investments: 'yes', spouse_grants: ['reservists_aid'] }),
    );
    assert.deepEqual(
      text.split('\n').filter((l) => l.startsWith('- ')),
      [
        '- מצב משפחתי: נשוי/אה',
        '- קצבת פנסיה של בן/ת הזוג: כן',
        '- עסק עצמאי או שותפות של בן/ת הזוג: כן',
        '- הפקדות כעצמאי/ת של בן/ת הזוג: קרן השתלמות',
        '- ביטוח חיים פרטי של בן/ת הזוג: כן',
        '- השקעות בניירות ערך של בן/ת הזוג: כן',
        '- מענקים של בן/ת הזוג: מענק סיוע לאנשי מילואים',
      ],
    );
  });

  it('shows the details of rent, of chosen options and of a free text', () => {
    const text = summaryText(
      QUESTIONS,
      given({ ...NOTHING, rent_income: 'yes', rented_apartments: 'two', lives_in_rent: 'no', tax_credits: ['alimony', 'degree'], other_income: 'yes', other_income_details: { text: 'זכיתי בפיס' } }),
    );
    for (const line of ['- מספר הדירות שהושכרו: 2', '- מגורים בשכירות במקביל: לא', '- זיכויים: משלם/ת מזונות, סיום תואר', '- הכנסות נוספות: זכיתי בפיס']) assert.ok(text.includes(line), line);
  });

  // openspec `questionnaire-conversation`, "The client approves a summary": what
  // was added to an answer with options stays out of the summary.
  it('leaves out what was added to an answer with options, and keeps the stored answer', () => {
    const answers = given({ ...NOTHING, worked_as_employee: 'yes', tax_credits: ['degree', 'donations'], other_income: 'yes', other_income_details: { text: 'זכיתי בפיס' } });
    answers.set('worked_as_employee', { optionIds: ['yes'], text: 'אינטל, טבע' });
    answers.set('tax_credits', { optionIds: ['degree', 'donations'], text: 'הלקוח סיים תואר ותרם לעמותה.' });
    const lines = summaryText(QUESTIONS, answers).split('\n').filter((l) => l.startsWith('- '));
    assert.deepEqual(lines, ['- מצב משפחתי: רווק/ה', '- עבודה כשכיר/ה: כן', '- זיכויים: תרומות, סיום תואר', '- הכנסות נוספות: זכיתי בפיס']);
    assert.equal(answers.get('worked_as_employee')!.text, 'אינטל, טבע');
    assert.equal(answerTextHe(q('worked_as_employee'), answers.get('worked_as_employee')!), 'כן - אינטל, טבע');
  });

  it('a long text of a free-text question is shortened, not left out', () => {
    const answers = given({ ...NOTHING, other_income: 'yes', other_income_details: { text: 'מילה '.repeat(40) } });
    const line = summaryText(QUESTIONS, answers).split('\n').find((l) => l.startsWith('- הכנסות נוספות: '))!;
    assert.ok(line.endsWith('…'), line);
    assert.equal(line.length, '- הכנסות נוספות: '.length + SUMMARY_TEXT_MAX);
  });

  // openspec `questionnaire-conversation`, "Each question carries the fitting answer control": a summary too
  // long for buttons is sent as a plain text with its two answers numbered.
  it('the longest one is too long for buttons, and fits a plain text with its numbered answers and the reply before it', () => {
    // A married client who marks every option of every question and writes three long texts.
    const answers = new Map(
      QUESTIONS.map((x): [string, GivenAnswer] => {
        const options = x.options.filter((o) => !o.none && o.id !== 'no');
        const longest = [...options].sort((a, b) => b.labelHe.length - a.labelHe.length)[0];
        return [x.key, { optionIds: x.key === 'marital_status' ? ['married'] : x.kind === 'several' ? options.map((o) => o.id) : longest ? [longest.id] : [], text: x.kind === 'text' ? 'מילה '.repeat(200) : '' }];
      }),
    );
    answers.set('self_employed_deposits', { optionIds: ['both'], text: '' });
    assert.equal(openQuestions(QUESTIONS, answers).length, 0);
    const text = summaryText(QUESTIONS, answers);
    assert.ok(text.length > CONTROL_BODY_MAX, `${text.length} characters`);
    const numbered = numberedText(text, SUMMARY_QUESTION.options.map((o) => ({ label: o.labelHe })), false);
    assert.ok(numbered.endsWith('\n\n1. הכל נכון\n2. צריך לתקן\n\nאפשר לענות במספר או במילים.'), numbered.slice(-80));
    const reply = replyMax({ questions: QUESTIONS, answers, approved: false });
    assert.ok(reply >= 200 && reply < REPLY_MAX, `a reply of ${reply} characters`);
    assert.equal('ת'.repeat(reply).length + 2 + numbered.length, TEXT_BODY_MAX);
  });

  it('the reply before a short summary, and before a question, may have the full 300 characters', () => {
    assert.equal(replyMax({ questions: QUESTIONS, answers: given(NOTHING), approved: false }), REPLY_MAX);
    assert.equal(replyMax({ questions: QUESTIONS, answers: given({ marital_status: 'single' }), approved: false }), REPLY_MAX);
  });

  it('"1" after a numbered summary is the approval, "2" asks for a correction, and neither counts after buttons', () => {
    const typed = (body: string, numbered: boolean) => readReply(QUESTIONS, { tappedId: null, form: null, body, last: { questionKey: SUMMARY_KEY, numbered } });
    assert.deepEqual(typed('1', true), { kind: 'answer', question: SUMMARY_QUESTION, optionIds: ['all_correct'] });
    assert.deepEqual(typed('2', true), { kind: 'answer', question: SUMMARY_QUESTION, optionIds: ['needs_fix'] });
    assert.deepEqual(typed('הכל נכון', true), { kind: 'answer', question: SUMMARY_QUESTION, optionIds: ['all_correct'] });
    assert.equal(typed('1', false), null);
    assert.equal(typed('3', true), null);
  });
});

describe('the document types the answers rule out', () => {
  const YES: [string, Short, string[]][] = [
    // openspec `intake-questions`, "Documents are decided from the answers": each type by the answers about it, for both persons.
    ['an employee without a pension', { worked_as_employee: 'yes' }, ['ar_form_106']],
    ['a pensioner who did not work', { received_pension: 'yes' }, ['ar_pension_106']],
    ['work and a pension', { worked_as_employee: 'yes', received_pension: 'yes' }, ['ar_form_106', 'ar_pension_106']],
    ['only the spouse was an employee', { ...NOTHING_MARRIED, spouse_worked_as_employee: 'yes' }, ['ar_form_106']],
    ['only the spouse receives a pension', { ...NOTHING_MARRIED, spouse_received_pension: 'yes' }, ['ar_pension_106']],
    ['only the spouse has a business, with a study fund', { ...NOTHING_MARRIED, spouse_own_business: 'yes', spouse_self_employed_deposits: 'study_fund' }, ['ar_business_books', 'ar_withholding_857', 'ar_ni_payments', 'ar_study_fund']],
    ['both have a business, each with another fund', { ...NOTHING_MARRIED, own_business: 'yes', self_employed_deposits: 'pension', spouse_own_business: 'yes', spouse_self_employed_deposits: 'study_fund' }, ['ar_business_books', 'ar_withholding_857', 'ar_ni_payments', 'ar_pension_provident', 'ar_study_fund']],
    ['only the spouse pays for life insurance', { ...NOTHING_MARRIED, spouse_private_life_insurance: 'yes' }, ['ar_life_insurance']],
    ['only the spouse has securities', { ...NOTHING_MARRIED, spouse_securities_investments: 'yes' }, ['ar_form_867', 'ar_foreign_broker_report']],
    ['a grant of the spouse', { ...NOTHING_MARRIED, spouse_grants: ['roaring_lion'] }, []],
    ['business, no deposits', { own_business: 'yes', self_employed_deposits: 'none' }, ['ar_business_books', 'ar_withholding_857', 'ar_ni_payments']],
    ['business with a pension', { own_business: 'yes', self_employed_deposits: 'pension' }, ['ar_business_books', 'ar_withholding_857', 'ar_ni_payments', 'ar_pension_provident']],
    ['business with a study fund', { own_business: 'yes', self_employed_deposits: 'study_fund' }, ['ar_business_books', 'ar_withholding_857', 'ar_ni_payments', 'ar_study_fund']],
    ['National Insurance', { ni_benefits: ['maternity'] }, ['ar_ni_benefits']],
    ['life insurance', { private_life_insurance: 'yes' }, ['ar_life_insurance']],
    ['rent', { rent_income: 'yes', rented_apartments: 'one', lives_in_rent: 'no' }, ['ar_rental_contract']],
    ['securities', { securities_investments: 'yes' }, ['ar_form_867', 'ar_foreign_broker_report']],
    ['abroad', { income_abroad: 'yes' }, ['ar_foreign_broker_report', 'ar_foreign_income']],
    ['sale', { asset_sale: 'yes' }, ['ar_betterment_tax', 'ar_asset_sale']],
    ['donations', { tax_credits: ['donations'] }, ['ar_donation_receipts']],
    ['child and alimony', { tax_credits: ['child_birth', 'alimony'] }, ['ar_family_status']],
    ['degree', { tax_credits: ['degree'] }, ['ar_credit_points']],
    ['disability', { tax_credits: ['disability_9_5'] }, ['ar_disability_care']],
    ['other income', { other_income: 'yes', other_income_details: { text: 'ביטקוין' } }, ['ar_crypto_report', 'ar_company_owner']],
    ['a grant', { grants: ['roaring_lion'] }, []],
  ];
  for (const [name, answers, open] of YES) {
    it(`${name}: leaves open ${open.join(', ') || 'nothing'}`, () => {
      const out = new Set(ruledOut({ ...NOTHING, ...answers }));
      assert.deepEqual(
        Object.keys(TYPE_WANTED_BY).filter((t) => !out.has(t)),
        open,
      );
      for (const t of TYPES_NOT_ASKED) assert.ok(out.has(t), t);
      assert.equal(out.has('ar_other'), false);
    });
  }

  it('names the answer that decided, and none for a type the questionnaire does not ask about', () => {
    const reasons = new Map(ruledOutTypes(QUESTIONS, given(NOTHING)).map((r) => [r.typeKey, r.questionKey]));
    assert.equal(reasons.get('ar_rental_contract'), 'rent_income');
    assert.equal(reasons.get('ar_study_fund'), 'own_business');
    assert.equal(reasons.get('ar_form_161'), null);
  });
});

describe('the readable answer', () => {
  it('joins the options in the order of the question, then the text', () => {
    assert.equal(answerTextHe(q('tax_credits'), { optionIds: ['degree', 'donations'], text: '' }), 'תרומות, סיום תואר');
    assert.equal(answerTextHe(q('worked_as_employee'), { optionIds: ['yes'], text: 'שכיר באינטל' }), 'כן - שכיר באינטל');
    assert.equal(answerTextHe(q('other_income_details'), { optionIds: [], text: 'זכייה' }), 'זכייה');
  });
});
