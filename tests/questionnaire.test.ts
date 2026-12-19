import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ANNUAL_REPORT_QUESTIONS as QUESTIONS, RETIRED_QUESTION_KEYS, TYPES_NOT_ASKED, TYPE_WANTED_BY } from '../src/agents/annualReport/questions.js';
import { ANNUAL_REPORT_DOCUMENT_CATALOG } from '../src/agents/annualReport/catalog.js';
import {
  answerTextHe,
  checkChoice,
  dueQuestions,
  matchNumbers,
  matchTyped,
  openQuestions,
  questionOf,
  questionText,
  questionnaireStep,
  readTapId,
  ruledOutTypes,
  summaryText,
  SUMMARY_KEY,
  SUMMARY_QUESTION,
  SUMMARY_TEXT_MAX,
  tapId,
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
  employee_or_pension: 'no',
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
const nextKey = (short: Short, approved = false): string => {
  const step = questionnaireStep(QUESTIONS, given(short), approved);
  return step.kind === 'ask' ? step.question.key : step.kind;
};
const ruledOut = (short: Short): string[] => ruledOutTypes(QUESTIONS, given(short)).map((r) => r.typeKey);

describe('the question list', () => {
  it('holds the twenty-one questions of the office in order', () => {
    assert.deepEqual(
      QUESTIONS.map((x) => x.key),
      [
        'marital_status', 'employee_or_pension', 'spouse_employee_or_pension', 'own_business', 'self_employed_deposits', 'ni_benefits', 'spouse_ni_benefits',
        'private_life_insurance', 'rent_income', 'rented_apartments', 'lives_in_rent', 'securities_investments', 'income_abroad', 'asset_sale', 'tax_credits',
        'tax_credits_other', 'grants', 'other_income', 'other_income_details', 'note_to_advisor', 'note_to_advisor_details',
      ],
    );
    assert.ok(questionText(q('marital_status'), new Map(), 2025).includes('2025'));
    assert.ok(QUESTIONS.every((x) => !questionText(x, new Map(), 2025).includes('{{')));
  });

  it('uses no key of the earlier list', () => {
    assert.equal(RETIRED_QUESTION_KEYS.length, 17);
    for (const x of [...QUESTIONS, SUMMARY_QUESTION]) assert.equal(RETIRED_QUESTION_KEYS.includes(x.key), false, x.key);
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
    assert.equal(nextKey({ marital_status: 'single', employee_or_pension: 'yes' }), 'own_business');
    assert.equal(nextKey({ marital_status: 'married', employee_or_pension: 'yes' }), 'spouse_employee_or_pension');
  });

  it('asks a follow-up only after "yes"', () => {
    const before = { ...NOTHING, rent_income: 'yes' };
    assert.equal(nextKey(before), 'rented_apartments');
    assert.equal(nextKey({ ...before, rented_apartments: 'two' }), 'lives_in_rent');
    assert.equal(nextKey({ ...NOTHING, tax_credits: ['degree', 'other'] }), 'tax_credits_other');
    assert.equal(nextKey({ ...NOTHING, other_income: 'yes' }), 'other_income_details');
  });

  it('a client with nothing special is asked thirteen questions, then gets the summary', () => {
    assert.equal(dueQuestions(QUESTIONS, given(NOTHING)).length, 13);
    assert.equal(nextKey(NOTHING), 'summary');
    assert.equal(nextKey({ ...NOTHING, [SUMMARY_KEY]: 'needs_fix' }), 'ask_correction');
    assert.equal(nextKey(NOTHING, true), 'approved');
  });

  it('a corrected family status closes the spouse questions and keeps their answers', () => {
    const answers = given({ ...NOTHING, marital_status: 'divorced', spouse_employee_or_pension: 'yes', spouse_ni_benefits: ['maternity'] });
    assert.equal(openQuestions(QUESTIONS, answers).length, 0);
    assert.equal(summaryText(QUESTIONS, answers).includes('בן/ת הזוג'), false);
    assert.ok(ruledOutTypes(QUESTIONS, answers).some((r) => r.typeKey === 'ar_form_106'));
  });

  it('speaks of the spouse only to a married client', () => {
    assert.ok(questionText(q('own_business'), given({ marital_status: 'married' }), 2025).includes('לבן/ת הזוג'));
    assert.equal(questionText(q('own_business'), given({ marital_status: 'single' }), 2025).includes('הזוג'), false);
    assert.equal(questionText(q('tax_credits'), given({ marital_status: 'widowed' }), 2025).includes('הזוג'), false);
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

  it('reads only ids of its own', () => {
    assert.deepEqual(readTapId('q:ni_benefits'), { questionKey: 'ni_benefits', optionId: null });
    for (const id of ['decline', 'start', '', null, 'q:', 'q:a:b:c', 'q:rent income:yes']) assert.equal(readTapId(id), null, String(id));
  });
});

describe('the summary', () => {
  it('names the family status and what was answered "yes", and nothing else', () => {
    const text = summaryText(QUESTIONS, given({ ...NOTHING, marital_status: 'married', employee_or_pension: 'yes', spouse_employee_or_pension: 'no', spouse_ni_benefits: 'none', securities_investments: 'yes' }));
    assert.deepEqual(
      text.split('\n').filter((l) => l.startsWith('- ')),
      ['- מצב משפחתי: נשוי/אה', '- עבודה כשכיר/ה או פנסיה: כן', '- השקעות בניירות ערך: כן'],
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
    const answers = given({ ...NOTHING, employee_or_pension: 'yes', tax_credits: ['degree', 'donations'], other_income: 'yes', other_income_details: { text: 'זכיתי בפיס' } });
    answers.set('employee_or_pension', { optionIds: ['yes'], text: 'אינטל, טבע' });
    answers.set('tax_credits', { optionIds: ['degree', 'donations'], text: 'הלקוח סיים תואר ותרם לעמותה.' });
    const lines = summaryText(QUESTIONS, answers).split('\n').filter((l) => l.startsWith('- '));
    assert.deepEqual(lines, ['- מצב משפחתי: רווק/ה', '- עבודה כשכיר/ה או פנסיה: כן', '- זיכויים: תרומות, סיום תואר', '- הכנסות נוספות: זכיתי בפיס']);
    assert.equal(answers.get('employee_or_pension')!.text, 'אינטל, טבע');
    assert.equal(answerTextHe(q('employee_or_pension'), answers.get('employee_or_pension')!), 'כן - אינטל, טבע');
  });

  it('a long text of a free-text question is shortened, not left out', () => {
    const answers = given({ ...NOTHING, other_income: 'yes', other_income_details: { text: 'מילה '.repeat(40) } });
    const line = summaryText(QUESTIONS, answers).split('\n').find((l) => l.startsWith('- הכנסות נוספות: '))!;
    assert.ok(line.endsWith('…'), line);
    assert.equal(line.length, '- הכנסות נוספות: '.length + SUMMARY_TEXT_MAX);
  });

  it('the longest one fits a message with buttons (1,024 characters)', () => {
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
    assert.ok(text.length <= 1024, `${text.length} characters`);
  });
});

describe('the document types the answers rule out', () => {
  const YES: [string, Short, string[]][] = [
    ['work', { employee_or_pension: 'yes' }, ['ar_form_106', 'ar_pension_106']],
    ['only the spouse worked', { marital_status: 'married', spouse_employee_or_pension: 'yes', spouse_ni_benefits: 'none' }, ['ar_form_106', 'ar_pension_106']],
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
    assert.equal(answerTextHe(q('employee_or_pension'), { optionIds: ['yes'], text: 'שכיר באינטל' }), 'כן - שכיר באינטל');
    assert.equal(answerTextHe(q('other_income_details'), { optionIds: [], text: 'זכייה' }), 'זכייה');
  });
});
