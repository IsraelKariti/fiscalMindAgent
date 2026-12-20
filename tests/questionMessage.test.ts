import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ANNUAL_REPORT_QUESTIONS as QUESTIONS } from '../src/agents/annualReport/questions.js';
import { currentForms, FORM_SCREEN_ID, formKeysOf, questionFormDefinition, questionFormHash, questionFormsView } from '../src/agents/annualReport/questionForms.js';
import { numberedText, questionMessage, type QuestionContents } from '../src/agents/annualReport/questionMessage.js';
import { CONTROL_BODY_MAX, openQuestions, summaryText, TEXT_BODY_MAX, type QuestionnaireState } from '../src/agents/annualReport/questionnaire.js';
import { sendQuestion, type SendQuestionDeps } from '../src/queue/sendQuestion.js';

// openspec `questionnaire-conversation` + `whatsapp-question-forms`: how a
// question looks in WhatsApp, its form, and how it is sent. No database.

const CONTENTS: QuestionContents = { two_buttons: 'HXtwo', list_of_four: 'HXlist', form: 'HXform' };
const ORDER = QUESTIONS.map((q) => q.key);
const ANSWERED: Record<string, string[]> = {
  marital_status: ['single'], worked_as_employee: ['yes'], received_pension: ['no'], own_business: ['no'], ni_benefits: ['none'], private_life_insurance: ['no'], rent_income: ['no'],
  securities_investments: ['no'], income_abroad: ['no'], asset_sale: ['no'], tax_credits: ['none'], grants: ['none'], other_income: ['no'], note_to_advisor: ['no'],
};
/** The state in which `key` is asked next: everything before it is answered. */
const before = (key: string, over: Record<string, string[]> = {}): QuestionnaireState => ({
  questions: QUESTIONS,
  answers: new Map(Object.entries({ ...ANSWERED, ...over }).filter(([k]) => key === 'summary' || ORDER.indexOf(k) < ORDER.indexOf(key)).map(([k, optionIds]) => [k, { optionIds, text: '' }])),
  approved: false,
});
const forms = new Map([['ni_benefits', '111']]);
const ask = (state: QuestionnaireState, over: { reply?: string; contents?: QuestionContents; forms?: Map<string, string> } = {}) => questionMessage(state, { taxYear: 2025, contents: CONTENTS, forms, ...over })!;

describe('questionMessage: the control that fits the question', () => {
  it('four options are a list, two are buttons; every option carries its own id', () => {
    const list = ask(before('marital_status'));
    assert.deepEqual([list.questionKey, list.control?.kind, list.control?.contentSid, list.offered?.length], ['marital_status', 'list_of_four', 'HXlist', 4]);
    assert.equal(list.control!.variables.length, 2 + 4 * 2);
    assert.deepEqual(list.control!.variables.slice(0, 4), [list.body, 'בחירת תשובה', 'נשוי/אה', 'q:marital_status:married']);
    const buttons = ask(before('worked_as_employee'));
    assert.deepEqual(buttons.control, { kind: 'two_buttons', contentSid: 'HXtwo', variables: [buttons.body, 'כן', 'q:worked_as_employee:yes', 'לא', 'q:worked_as_employee:no'] });
  });

  it('several answers are the registered form; with no form the options are numbered', () => {
    const form = ask(before('ni_benefits'));
    assert.deepEqual(form.control, { kind: 'form', contentSid: 'HXform', variables: [form.body, '111', 'q:ni_benefits'] });
    const numbered = ask(before('ni_benefits'), { forms: new Map() });
    assert.equal(numbered.control, null);
    assert.equal(numbered.body, numberedText(form.body, form.offered!, true));
    assert.match(numbered.body, /\n1\. .+\n2\. .+/);
    assert.match(numbered.body, /1, 3/);
  });

  it('a control whose content is missing is a numbered text', () => {
    const message = ask(before('worked_as_employee'), { contents: {} });
    assert.equal(message.control, null);
    assert.match(message.body, /\n1\. כן\n2\. לא\n/);
  });

  it('a question for the client\'s own words is a plain text', () => {
    const message = ask(before('other_income_details', { other_income: ['yes'] }));
    assert.deepEqual([message.questionKey, message.offered, message.control], ['other_income_details', null, null]);
  });

  it('the reply stands before the question, also inside the control', () => {
    const message = ask(before('worked_as_employee'), { reply: 'עוד 2 דקות.' });
    assert.ok(message.body.startsWith('עוד 2 דקות.\n\n'));
    assert.equal(message.control!.variables[0], message.body);
  });

  // "Each question carries the fitting answer control": a text too long for a control is the numbered text.
  /** A married client with a positive answer to every question: one option each, or every option of every question. */
  const positive = (everyOption: boolean, text: string): QuestionnaireState => ({
    questions: QUESTIONS,
    answers: new Map(
      QUESTIONS.map((x) => {
        const options = x.options.filter((o) => !o.none && o.id !== 'no').map((o) => o.id);
        const one = x.key.endsWith('self_employed_deposits') && everyOption ? ['both'] : options.slice(0, 1);
        return [x.key, { optionIds: x.key === 'marital_status' ? ['married'] : x.kind === 'several' && everyOption ? options : one, text: x.kind === 'text' ? text : '' }];
      }),
    ),
    approved: false,
  });

  it('a summary of a married client with "yes" to everything keeps its two buttons', () => {
    const state = positive(false, 'זכיתי בפרס כספי בתחרות');
    assert.equal(openQuestions(QUESTIONS, state.answers).length, 0);
    const summary = ask(state);
    assert.ok(summary.body.length > 700 && summary.body.length <= CONTROL_BODY_MAX, `${summary.body.length} characters`);
    assert.deepEqual([summary.questionKey, summary.control?.kind, summary.control?.variables[0]], ['summary', 'two_buttons', summary.body]);
  });

  it('a summary too long for buttons is a plain text with its two answers numbered', () => {
    const state = positive(true, 'מילה '.repeat(200));
    assert.ok(summaryText(QUESTIONS, state.answers).length > CONTROL_BODY_MAX);
    const summary = ask(state);
    assert.equal(summary.control, null);
    assert.deepEqual(summary.offered, [{ id: 'all_correct', label: 'הכל נכון' }, { id: 'needs_fix', label: 'צריך לתקן' }]);
    assert.equal(summary.body, numberedText(summaryText(QUESTIONS, state.answers), summary.offered!, false));
    assert.ok(summary.body.endsWith('1. הכל נכון\n2. צריך לתקן\n\nאפשר לענות במספר או במילים.'));
    assert.ok(summary.body.length <= TEXT_BODY_MAX, `${summary.body.length} characters`);
  });

  it('a reply that takes the summary over 1,024 characters turns it into the numbered text', () => {
    const state = positive(false, 'זכיתי בפרס כספי בתחרות');
    const reply = 'ת'.repeat(300);
    const summary = ask(state, { reply });
    assert.ok(`${reply}\n\n${summaryText(QUESTIONS, state.answers)}`.length > CONTROL_BODY_MAX);
    assert.equal(summary.control, null);
    assert.ok(summary.body.startsWith(`${reply}\n\nאלה התשובות שקיבלתי:`));
    assert.ok(summary.body.endsWith('אפשר לענות במספר או במילים.'));
    assert.equal(ask(state, { reply: 'בסדר.' }).control?.kind, 'two_buttons');
  });

  it('after the last answer the summary is sent with two buttons; after the approval nothing is due', () => {
    const summary = ask(before('summary'));
    assert.deepEqual([summary.questionKey, summary.control?.kind], ['summary', 'two_buttons']);
    assert.equal(questionMessage({ ...before('summary'), approved: true }, { taxYear: 2025, contents: CONTENTS, forms }), null);
  });
});

describe('questionFormDefinition: the form to build in WhatsApp Manager', () => {
  it('each form offers exactly the options of its question, within Meta\'s limits', () => {
    const keys = formKeysOf(QUESTIONS);
    assert.equal(keys.length, 3);
    for (const key of keys) {
      const question = QUESTIONS.find((q) => q.formKey === key)!;
      const definition = questionFormDefinition(QUESTIONS, key) as { screens: { id: string; terminal: boolean; layout: { children: Record<string, unknown>[] } }[] };
      assert.equal(definition.screens.length, 1);
      const [screen] = definition.screens;
      assert.deepEqual([screen!.id, screen!.terminal], [FORM_SCREEN_ID, true]);
      const [group, footer] = screen!.layout.children as [Record<string, unknown>, Record<string, unknown>];
      const source = group['data-source'] as { id: string; title: string }[];
      assert.deepEqual(source, question.options.map((o) => ({ id: o.id, title: o.labelHe })));
      assert.ok(source.length >= 1 && source.length <= 20);
      for (const { title } of source) assert.ok(title.length <= 30, title);
      assert.ok((group['label'] as string).length <= 30);
      assert.ok((footer['label'] as string).length <= 35);
      assert.deepEqual((footer['on-click-action'] as { payload: unknown }).payload, { form: key, choices: '${form.choices}' });
    }
    assert.equal(questionFormDefinition(QUESTIONS, 'nothing'), null);
  });

  it('a registered form is used only while its options are the ones the code knows', () => {
    const [key, other] = formKeysOf(QUESTIONS) as [string, string];
    const registered = [
      { form_key: key, flow_id: '1', definition_hash: questionFormHash(QUESTIONS, key)! },
      { form_key: other, flow_id: '2', definition_hash: 'old' },
      { form_key: 'gone', flow_id: '3', definition_hash: 'old' },
    ];
    assert.deepEqual([...currentForms(QUESTIONS, registered)], [[key, '1']]);
    const changed = QUESTIONS.map((q) => (q.formKey === key ? { ...q, options: q.options.slice(1) } : q));
    assert.notEqual(questionFormHash(changed, key), questionFormHash(QUESTIONS, key));
  });
});

describe('questionFormsView: the admin tab', () => {
  it('shows every form under every account: registered, out of date, or not registered', () => {
    const [key] = formKeysOf(QUESTIONS) as [string];
    const accounts = [{ wabaId: 'w1', owner: null }, { wabaId: 'w2', owner: 'משרד' }, { wabaId: 'w3', owner: 'אחר' }];
    const { forms } = questionFormsView(QUESTIONS, accounts, [
      { waba_id: 'w1', form_key: key, flow_id: '11111', definition_hash: questionFormHash(QUESTIONS, key)! },
      { waba_id: 'w2', form_key: key, flow_id: '22222', definition_hash: 'old' },
    ]);
    assert.equal(forms.length, 3);
    assert.deepEqual(forms[0]!.accounts.map((a) => [a.wabaId, a.flowId, a.upToDate]), [['w1', '11111', true], ['w2', '22222', false], ['w3', null, false]]);
    assert.deepEqual(JSON.parse(forms[0]!.definition), questionFormDefinition(QUESTIONS, key));
    // National Insurance: the client's question and the spouse's open one form.
    assert.equal(forms.find((f) => f.formKey === 'ni_benefits')!.questions.length, 2);
  });
});

describe('sendQuestion', () => {
  const draft = { id: 'd1', body: 'מה קיבלת?', question_key: 'ni_benefits', wa_content_sid: 'HXform', wa_content_variables: ['a', 'b'], offered_options: [{ id: 'x', label: 'מילואים' }, { id: 'none', label: 'לא קיבלתי' }] };
  const harness = (over: Partial<SendQuestionDeps> = {}) => {
    const calls: string[] = [];
    const deps: SendQuestionDeps = {
      isWindowOpen: async () => true,
      sendTemplate: async (a) => (calls.push(`template:${a.contentSid}:${a.variables.join()}`), { sid: 'SMt' }),
      sendText: async (a) => (calls.push(`text:${a.body}`), { sid: 'SMx' }),
      formContentSid: async () => 'HXform',
      replaceControlWithText: async (id, body) => void calls.push(`replace:${id}:${body}`),
      ...over,
    };
    return { calls, send: (d: Partial<typeof draft> | { wa_content_sid: null } = {}) => sendQuestion({ id: 'c1' }, '+1', '+2', { ...draft, ...d }, deps) };
  };
  const refuse = async (): Promise<never> => {
    throw new Error('flow refused');
  };

  it('sends the control, or the plain text when there is none', async () => {
    const h = harness();
    assert.equal(await h.send(), 'SMt');
    assert.equal(await h.send({ wa_content_sid: null }), 'SMx');
    assert.deepEqual(h.calls, ['template:HXform:a,b', 'text:מה קיבלת?']);
  });

  it('outside the 24h window nothing is sent', async () => {
    const h = harness({ isWindowOpen: async () => false });
    assert.equal(await h.send(), null);
    assert.deepEqual(h.calls, []);
  });

  it('a refused form becomes the numbered text; a refused button message is an error', async () => {
    const h = harness({ sendTemplate: refuse });
    assert.equal(await h.send(), 'SMx');
    const text = numberedText(draft.body, draft.offered_options, true);
    assert.deepEqual(h.calls, [`replace:d1:${text}`, `text:${text}`]);
    await assert.rejects(h.send({ wa_content_sid: 'HXtwo' }), /flow refused/);
  });
});
