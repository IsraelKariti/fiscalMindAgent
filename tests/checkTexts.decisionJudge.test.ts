import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  freshRunState,
  judgeAskNext,
  judgeAskTeam,
  judgeChecklistUnits,
  judgeDecline,
  judgeDocumentFetch,
  judgeGoalComplete,
  judgeMessage,
  judgeRecordAnswer,
  judgeReminderTool,
  judgeRun,
  judgeWait,
  type LiveGoalState,
  type RunJudgeState,
} from '../src/agents/declarationOfCapital/decisionJudge.js';
import type { DecisionContext, IntakeDecisionState } from '../src/agents/declarationOfCapital/decisionSchema.js';
import type { DecisionToolName, ParsedToolCall, PlannerToolName, ToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';
import { judgeCreateReminder, judgeRemoveReminder, judgeStopReminders, type FixedReminderRules } from '../src/agents/declarationOfCapital/weeklyReminder.js';
import { ANNUAL_REPORT_TOOLS } from '../src/agents/annualReport/tools/index.js';
import type { QuestionnaireState } from '../src/agents/annualReport/questionnaire.js';
import type { IntakeQuestion } from '../src/agents/shared/collectorProfileTypes.js';
import { zonedTimeToUtc } from '../src/util/time.js';
import { checkOfRefusal } from '../src/agents/shared/checkFailure.js';

// openspec `code-gates`, "A failed code check of the planner stage is known by its id": every refusal these tests
// read came out of the real flow, so each must resolve to the check that wrote it.
const fromACheck = (text: string): string => {
  assert.notEqual(checkOfRefusal(text), null, `no check is noted for the refusal: ${text}`);
  return text;
};

// Every refusal text that decisionJudge.ts and the reminder rules of weeklyReminder.ts write, pinned in full
// (openspec `code-gates`, "Every code check is its own file"): the checks move to their own files, and no text,
// no order and no first failing rule may change on the way. A model reads these texts.

type Refusable = { ok: true } | { ok: false; refusal: string };
const refusalOf = (result: Refusable): string => (result.ok ? assert.fail('expected a refusal') : fromACheck(result.refusal));
/** A call that already passed the shape check; `calledAs` = the name of a type with tool names of its own (the annual report). */
const parsed = (name: DecisionToolName, args: Record<string, unknown> = {}, calledAs?: PlannerToolName): ParsedToolCall => ({ name, args, ...(calledAs ? { calledAs } : {}) });
const state = (over: Partial<RunJudgeState> = {}): RunJudgeState => ({ ...freshRunState(), ...over });
const reasonsOf = (run: { refusals: { reason: string }[] }): string[] => run.refusals.map((r) => fromACheck(r.reason));

const TZ = 'Asia/Jerusalem';
const il = (wall: string): Date => zonedTimeToUtc(wall, TZ);
// 2027-01-11 is a Monday.
const MONDAY = il('2027-01-11 11:00');
const rules: FixedReminderRules = { now: MONDAY, timeZone: TZ, dueDate: '2027-04-30', next: null };
const waitingReminder = { at: il('2027-02-01 11:00'), reason: 'הלקוח ביקש' };

// The capital declaration client of decisionJudge.test.ts.
const intake: IntakeDecisionState = {
  resolvable: [{ id: 'doc-vehicle', status: 'unresolved', typeKey: 'vehicle', multiInstance: true }],
  typedRows: [
    { id: 'doc-bank', name: 'אישור יתרות — לאומי', status: 'pending', typeKey: 'bank_balance', multiInstance: true },
    { id: 'doc-car-cost', status: 'pending', typeKey: 'real_estate', multiInstance: true, paperKey: 'cost_declaration' },
  ],
  inboundTexts: new Map([['msg-1', 'אין לי רכב. שילמתי 85,000 על הדירה']]),
  allSettled: false,
};
const ctx: DecisionContext = { windowOpen: true, templates: [], intake };
const noEvidence = { evidence_message_id: '', evidence_quote: '' };
const quote = { evidence_message_id: 'msg-1', evidence_quote: 'אין לי רכב' };
const tie: ToolCall = { name: 'tie_file', args: { file_id: 'file-1', document_id: 'doc-bank', ...noEvidence } };
const text = (send_at = 'asap', body = 'תודה, קיבלתי'): ToolCall => ({ name: 'send_whatsapp_text', args: { text: body, send_at, reasoning: 'r' } });
const resolveNot: ToolCall = { name: 'set_required', args: { document_id: 'doc-vehicle', resolution: 'not_required', ...quote, proven_by_file_id: '' } };
const decline: ToolCall = { name: 'client_declined', args: { reasoning: 'refused in words' } };
const goal: ToolCall = { name: 'goal_complete', args: { reasoning: 'all in' } };
const wait: ToolCall = { name: 'wait', args: { reason: 'ממתין לתשובת המשרד' } };
const ask = (question = 'האם המשרד מחזיק בהצהרה הקודמת?'): ToolCall => ({ name: 'ask_team', args: { question, why: 'נוהג משרד', evidence_message_id: '' } });
const withFetch: DecisionContext = { ...ctx, documentFetch: [{ provider: 'israel_tax_authority', state: 'none', available: true, clientOnWhatsapp: true, documentKeys: ['form_106'] }] };
const fetch = (action = 'client_agreed'): ToolCall => ({ name: 'document_fetch', args: { action, provider: 'israel_tax_authority', document_keys: [] } });

// A small questionnaire: one question always asked, a text follow-up, a question with several answers, a question that waits for one of two answers.
const yesNo = [
  { id: 'yes', labelHe: 'כן' },
  { id: 'no', labelHe: 'לא' },
];
const QUESTIONS: IntakeQuestion[] = [
  { key: 'status', textHe: 'מה המצב המשפחתי?', topicHe: 'מצב משפחתי', kind: 'one', options: [{ id: 'married', labelHe: 'נשוי/אה' }, { id: 'partner', labelHe: 'ידוע/ה בציבור' }, { id: 'single', labelHe: 'רווק/ה' }], decides: [] },
  { key: 'has_car', textHe: 'האם יש לך רכב?', topicHe: 'רכב', kind: 'one', options: yesNo, decides: [] },
  { key: 'car_details', textHe: 'איזה רכב?', topicHe: 'פרטי הרכב', kind: 'text', options: [], dueWhen: { key: 'has_car', options: ['yes'] }, decides: [] },
  { key: 'benefits', textHe: 'האם קיבלת קצבאות?', topicHe: 'קצבאות', kind: 'several', options: [{ id: 'reserve', labelHe: 'מילואים' }, { id: 'maternity', labelHe: 'דמי לידה' }, { id: 'none', labelHe: 'לא קיבלתי', none: true }], decides: [] },
  { key: 'spouse_works', textHe: 'האם בן/ת הזוג עבד/ה?', topicHe: 'עבודת בן/ת הזוג', kind: 'one', options: yesNo, dueWhen: { key: 'status', options: ['married', 'partner'] }, decides: [] },
];
const questionnaire = (answered: Record<string, string[] | string> = {}, approved = false): QuestionnaireState => ({
  questions: QUESTIONS,
  answers: new Map(Object.entries(answered).map(([key, a]) => [key, typeof a === 'string' ? { optionIds: [], text: a } : { optionIds: a, text: '' }])),
  approved,
});
const ALL_ANSWERED = { status: ['single'], has_car: ['no'], benefits: ['none'] };
const messages: IntakeDecisionState = {
  resolvable: [],
  typedRows: [],
  inboundTexts: new Map([
    ['m1', 'יש לי רכב מאזדה'],
    ['m2', 'קיבלתי דמי לידה'],
    ['m3', 'הרכב נמכר בשנה שעברה'],
  ]),
  withheldMessageIds: new Set(['m3']),
  allSettled: true,
};
const withQuestions = (answered: Record<string, string[] | string> = {}, approved = false): DecisionContext => ({ windowOpen: true, templates: [], intake: messages, questionnaire: questionnaire(answered, approved) });
const annual = (answered: Record<string, string[] | string> = {}, approved = false): DecisionContext => ({ ...withQuestions(answered, approved), tools: ANNUAL_REPORT_TOOLS, fixedReminders: rules });

describe('pinned refusal: one call per row in a turn (judgeChecklistUnits)', () => {
  /** The refusals of the second of two calls of one tool. */
  const secondOf = (name: DecisionToolName, first: Record<string, unknown>, second: Record<string, unknown> = first): string[] => {
    const calls = [parsed(name, first), parsed(name, { ...second })];
    return judgeChecklistUnits(calls, ctx, { changesBefore: false })
      .refused.filter((r) => r.call === calls[1])
      .map((r) => r.reason);
  };

  it('the second call on the same row is refused by the tool name and the row id, for each of the five tools', () => {
    assert.deepEqual(secondOf('set_required', { document_id: 'doc-vehicle', resolution: 'not_required', ...quote, proven_by_file_id: '' }), ['set_required targets document doc-vehicle twice in this turn — one call per row']);
    assert.deepEqual(secondOf('set_company', { document_id: 'doc-bank', company: 'מגדל', ...quote }), ['set_company targets document doc-bank twice in this turn — one call per row']);
    assert.deepEqual(secondOf('retire_document', { document_id: 'doc-bank', ...quote, proven_by_file_id: '' }), ['retire_document targets document doc-bank twice in this turn — one call per row']);
    assert.deepEqual(secondOf('state_cost', { document_id: 'doc-car-cost', instance_name: '', amount: 85000, currency: 'ILS', evidence_message_id: 'msg-1', evidence_quote: 'שילמתי 85,000' }), [
      'state_cost targets document doc-car-cost twice in this turn — one call per row',
    ]);
    assert.deepEqual(
      secondOf('state_vehicle', { document_id: 'doc-car', instance_name: '', manufacturer: '', model: '', production_year: 0, license_plate: '', purchase_cost: 0, currency: '', ...quote }),
      ['state_vehicle targets document doc-car twice in this turn — one call per row'],
    );
  });

  it('the row id is compared and named without the spaces around it', () => {
    assert.deepEqual(secondOf('set_company', { document_id: 'doc-bank', company: 'מגדל', ...quote }, { document_id: '  doc-bank ', company: 'מגדל', ...quote }), [
      'set_company targets document doc-bank twice in this turn — one call per row',
    ]);
  });

  it('two faults: a second call that also breaks a rule of its tool is answered with "twice"', () => {
    assert.deepEqual(secondOf('set_company', { document_id: 'doc-bank', company: 'מגדל', ...quote }, { document_id: 'doc-bank', company: '', ...noEvidence }), [
      'set_company targets document doc-bank twice in this turn — one call per row',
    ]);
    assert.deepEqual(secondOf('state_cost', { document_id: 'doc-car-cost', instance_name: 'דירה', amount: 0, currency: '', ...noEvidence }), ['state_cost targets document doc-car-cost twice in this turn — one call per row']);
  });

  it('through judgeRun: the same text', () => {
    const company = (name: string): ToolCall => ({ name: 'set_company', args: { document_id: 'doc-bank', company: name, ...quote } });
    assert.equal(reasonsOf(judgeRun([company('מגדל'), company('הראל')], ctx)).at(-1), 'set_company targets document doc-bank twice in this turn — one call per row');
  });
});

describe('pinned refusals of ask_team (judgeAskTeam)', () => {
  const call = (question = 'האם צריך אישור?', calledAs?: PlannerToolName) => parsed('ask_team', { question, why: '', evidence_message_id: '' }, calledAs);

  it('after the ending', () => {
    assert.equal(refusalOf(judgeAskTeam(call(), ctx, state({ endedBy: 'send_whatsapp_text' }))), 'the run already ended with send_whatsapp_text — ask_team comes before the message');
    assert.equal(
      refusalOf(judgeAskTeam(call(undefined, 'ask_office_team_a_question'), ctx, state({ endedBy: 'end_run_without_sending_a_message' }))),
      'the run already ended with end_run_without_sending_a_message — ask_office_team_a_question comes before the message',
    );
  });

  it('a second question in the run', () => {
    assert.equal(refusalOf(judgeAskTeam(call(), ctx, state({ asked: true }))), 'ask_team was already called in this run — one question per run');
    assert.equal(refusalOf(judgeAskTeam(call(undefined, 'ask_office_team_a_question'), ctx, state({ asked: true }))), 'ask_office_team_a_question was already called in this run — one question per run');
  });

  it('two faults: the ending answers before the second question, and the second question before the rules of the question', () => {
    assert.equal(refusalOf(judgeAskTeam(call(), ctx, state({ endedBy: 'wait', asked: true }))), 'the run already ended with wait — ask_team comes before the message');
    assert.equal(refusalOf(judgeAskTeam(call('  '), ctx, state({ asked: true }))), 'ask_team was already called in this run — one question per run');
  });

  it('through judgeRun: the second question of a run', () => {
    assert.deepEqual(reasonsOf(judgeRun([ask(), ask('שנייה'), text()], ctx)), ['ask_team was already called in this run — one question per run']);
  });
});

describe('pinned refusals of document_fetch (judgeDocumentFetch)', () => {
  const call = (provider = 'israel_tax_authority', calledAs?: PlannerToolName) => parsed('document_fetch', { action: 'client_agreed', provider, document_keys: [] }, calledAs);

  it('after the ending', () => {
    assert.equal(refusalOf(judgeDocumentFetch(call(), withFetch, state({ endedBy: 'wait' }))), 'the run already ended with wait — nothing runs after the ending');
  });

  it('a second fetch step in the run', () => {
    assert.equal(refusalOf(judgeDocumentFetch(call(), withFetch, state({ fetchSet: true }))), 'document_fetch was already set in this run — one fetch step per run');
    assert.equal(refusalOf(judgeDocumentFetch(call(undefined, 'run_website_download_step'), withFetch, state({ fetchSet: true }))), 'run_website_download_step was already set in this run — one fetch step per run');
  });

  it('two faults: the ending answers before the second step, and the second step before the rules of the step', () => {
    assert.equal(refusalOf(judgeDocumentFetch(call(), withFetch, state({ endedBy: 'goal_complete', fetchSet: true }))), 'the run already ended with goal_complete — nothing runs after the ending');
    assert.equal(refusalOf(judgeDocumentFetch(call('no_such_site'), withFetch, state({ fetchSet: true }))), 'document_fetch was already set in this run — one fetch step per run');
  });

  it('through judgeRun: the second fetch step of a run', () => {
    assert.deepEqual(reasonsOf(judgeRun([fetch(), fetch('cancel'), text()], withFetch)), ['document_fetch was already set in this run — one fetch step per run']);
  });
});

describe('pinned refusals of the reminder tools (judgeReminderTool)', () => {
  const reminders: DecisionContext = { windowOpen: true, templates: [], fixedReminders: rules };
  const create = parsed('create_future_reminder', { when: '2027-01-25', reason: 'הלקוח ביקש' });
  const remove = parsed('remove_future_reminder', { reason: 'המסמך הגיע' });
  const stop = parsed('stop_weekly_reminders', { reason: 'ממתין לתשובת המשרד' });

  it('after the ending', () => {
    for (const call of [create, remove, stop]) {
      assert.equal(refusalOf(judgeReminderTool(call, reminders, state({ endedBy: 'send_whatsapp_text' }))), 'the run already ended with send_whatsapp_text — nothing runs after the ending');
    }
  });

  it('an agent type without fixed reminders', () => {
    assert.equal(refusalOf(judgeReminderTool(create, ctx, state())), 'create_future_reminder: this agent has no fixed reminders');
    assert.equal(refusalOf(judgeReminderTool(remove, ctx, state())), 'remove_future_reminder: this agent has no fixed reminders');
    assert.equal(refusalOf(judgeReminderTool(stop, ctx, state())), 'stop_weekly_reminders: this agent has no fixed reminders');
  });

  it('two faults: the ending answers first, then the missing reminders, then the rule of the tool', () => {
    assert.equal(refusalOf(judgeReminderTool(create, ctx, state({ endedBy: 'wait' }))), 'the run already ended with wait — nothing runs after the ending');
    assert.equal(refusalOf(judgeReminderTool(parsed('create_future_reminder', { when: 'soon', reason: '' }), ctx, state())), 'create_future_reminder: this agent has no fixed reminders');
    assert.equal(refusalOf(judgeReminderTool(parsed('remove_future_reminder', { reason: '' }), ctx, state())), 'remove_future_reminder: this agent has no fixed reminders');
    assert.equal(refusalOf(judgeReminderTool(parsed('stop_weekly_reminders', { reason: '' }), ctx, state())), 'stop_weekly_reminders: this agent has no fixed reminders');
  });

  it('the rule of each tool answers through it', () => {
    assert.equal(
      refusalOf(judgeReminderTool(parsed('create_future_reminder', { when: 'soon', reason: 'x' }), reminders, state())),
      'create_future_reminder: when "soon" is not valid — give "YYYY-MM-DD", or "YYYY-MM-DD HH:MM" when the client named an hour',
    );
    assert.equal(refusalOf(judgeReminderTool(remove, reminders, state())), 'remove_future_reminder: no future reminder waits (the input has no FUTURE REMINDER section) — nothing to remove');
    assert.equal(refusalOf(judgeReminderTool(stop, reminders, state())), 'stop_weekly_reminders: no question to the office is open and none was asked in this run — the weekly reminders go on');
  });

  it('the stop is accepted in a run that asked the team, and while a question to the office is open', () => {
    assert.deepEqual(judgeReminderTool(stop, reminders, state({ asked: true })), { ok: true, value: { kind: 'stop', reason: 'ממתין לתשובת המשרד' } });
    const open: DecisionContext = { ...reminders, openTeamQuestion: { id: 'q1', question: 'קודמת', askedAt: MONDAY } };
    assert.deepEqual(judgeReminderTool(stop, open, state()), { ok: true, value: { kind: 'stop', reason: 'ממתין לתשובת המשרד' } });
  });

  it('through judgeRun: a reminder removed in the run no longer waits for the second removal', () => {
    const call = (name: string): ToolCall => ({ name, args: { reason: 'המסמך הגיע' } });
    const waiting: DecisionContext = { windowOpen: true, templates: [], tools: ANNUAL_REPORT_TOOLS, fixedReminders: { ...rules, next: waitingReminder } };
    assert.deepEqual(reasonsOf(judgeRun([call('remove_future_reminder'), call('remove_future_reminder')], waiting)), [
      'remove_future_reminder: no future reminder waits (the input has no FUTURE REMINDER section) — nothing to remove',
    ]);
    assert.deepEqual(reasonsOf(judgeRun([call('stop_weekly_reminders')], waiting)), ['stop_weekly_reminders: no question to the office is open and none was asked in this run — the weekly reminders go on']);
  });
});

describe('pinned refusals of create_future_reminder (judgeCreateReminder)', () => {
  const create = (when: unknown, over: Partial<FixedReminderRules> = {}, reason = 'הלקוח ביקש') => judgeCreateReminder({ when, reason }, { ...rules, ...over });

  it('a value that is no real day or hour', () => {
    const notValid = (raw: string) => `create_future_reminder: when "${raw}" is not valid — give "YYYY-MM-DD", or "YYYY-MM-DD HH:MM" when the client named an hour`;
    assert.equal(refusalOf(create('')), 'create_future_reminder: when "" is not valid — give "YYYY-MM-DD", or "YYYY-MM-DD HH:MM" when the client named an hour');
    assert.equal(refusalOf(judgeCreateReminder({ reason: 'x' }, rules)), notValid(''));
    assert.equal(refusalOf(create('in two weeks')), notValid('in two weeks'));
    assert.equal(refusalOf(create('2027-02-30')), notValid('2027-02-30'));
    assert.equal(refusalOf(create('2027-01-14 25:00')), notValid('2027-01-14 25:00'));
    // The value is named trimmed, and with a space where the model wrote "T".
    assert.equal(refusalOf(create('  2027-13-01 ')), notValid('2027-13-01'));
    assert.equal(refusalOf(create('2027-01-14T25:00')), notValid('2027-01-14 25:00'));
  });

  it('an empty reason', () => {
    assert.equal(refusalOf(create('2027-01-14', {}, ' ')), 'create_future_reminder: the reason is empty — say in one short sentence why the client is reminded at that time');
    assert.equal(refusalOf(judgeCreateReminder({ when: '2027-01-14' }, rules)), 'create_future_reminder: the reason is empty — say in one short sentence why the client is reminded at that time');
  });

  it('a time that is not in the future: a date gets the hint about the hour, a time with an hour does not', () => {
    assert.equal(refusalOf(create('2027-01-10')), 'create_future_reminder: when "2027-01-10" is not in the future — give a later time (for later today, add the hour the client named)');
    assert.equal(refusalOf(create('2027-01-11')), 'create_future_reminder: when "2027-01-11" is not in the future — give a later time (for later today, add the hour the client named)');
    assert.equal(refusalOf(create('2027-01-11 10:00')), 'create_future_reminder: when "2027-01-11 10:00" is not in the future — give a later time');
    assert.equal(refusalOf(create('2027-01-11T10:00')), 'create_future_reminder: when "2027-01-11 10:00" is not in the future — give a later time');
    // The moment of the call itself is not in the future.
    assert.equal(refusalOf(create('2027-01-11 11:00')), 'create_future_reminder: when "2027-01-11 11:00" is not in the future — give a later time');
  });

  it('a time after the collection due date, with the day it moved to when that differs', () => {
    assert.equal(
      refusalOf(create('2027-03-11', { dueDate: '2027-02-11' })),
      'create_future_reminder: when "2027-03-11" is later than the collection due date 2027-02-11 — give a date up to 2027-02-11, or drop the call: the weekly reminder goes on',
    );
    assert.equal(
      refusalOf(create('2027-03-11 20:00', { dueDate: '2027-02-11' })),
      'create_future_reminder: when "2027-03-11 20:00" is later than the collection due date 2027-02-11 — give a date up to 2027-02-11, or drop the call: the weekly reminder goes on',
    );
    // 2027-01-16 is a Saturday: a date with no hour leaves on Sunday, which is after the due date.
    assert.equal(
      refusalOf(create('2027-01-16', { dueDate: '2027-01-16' })),
      'create_future_reminder: when "2027-01-16" (the next working day after it is 2027-01-17) is later than the collection due date 2027-01-16 — give a date up to 2027-01-16, or drop the call: the weekly reminder goes on',
    );
    // The due date itself is accepted, and so is any date when the client has no due date.
    assert.deepEqual(create('2027-02-11', { dueDate: '2027-02-11' }), { ok: true, value: { at: il('2027-02-11 11:00'), reason: 'הלקוח ביקש' } });
    assert.equal(create('2027-03-11', { dueDate: null }).ok, true);
  });

  it('two faults: the value, then the reason, then the past, then the due date', () => {
    assert.equal(refusalOf(create('soon', {}, '')), 'create_future_reminder: when "soon" is not valid — give "YYYY-MM-DD", or "YYYY-MM-DD HH:MM" when the client named an hour');
    assert.equal(refusalOf(create('2027-01-10', {}, '')), 'create_future_reminder: the reason is empty — say in one short sentence why the client is reminded at that time');
    assert.equal(
      refusalOf(create('2027-01-05', { dueDate: '2027-01-01' })),
      'create_future_reminder: when "2027-01-05" is not in the future — give a later time (for later today, add the hour the client named)',
    );
  });
});

describe('pinned refusals of remove_future_reminder and stop_weekly_reminders', () => {
  it('remove: no reminder waits, an empty reason, and both at once', () => {
    assert.equal(refusalOf(judgeRemoveReminder({ reason: 'x' }, rules)), 'remove_future_reminder: no future reminder waits (the input has no FUTURE REMINDER section) — nothing to remove');
    assert.equal(
      refusalOf(judgeRemoveReminder({ reason: ' ' }, { ...rules, next: waitingReminder })),
      'remove_future_reminder: the reason is empty — say in one short sentence why the reminder is no longer relevant',
    );
    assert.equal(refusalOf(judgeRemoveReminder({}, { ...rules, next: waitingReminder })), 'remove_future_reminder: the reason is empty — say in one short sentence why the reminder is no longer relevant');
    assert.equal(refusalOf(judgeRemoveReminder({ reason: '' }, rules)), 'remove_future_reminder: no future reminder waits (the input has no FUTURE REMINDER section) — nothing to remove');
  });

  it('stop: no open question to the office, an empty reason, and both at once', () => {
    assert.equal(refusalOf(judgeStopReminders({ reason: 'x' }, false)), 'stop_weekly_reminders: no question to the office is open and none was asked in this run — the weekly reminders go on');
    assert.equal(refusalOf(judgeStopReminders({ reason: ' ' }, true)), 'stop_weekly_reminders: the reason is empty — say in one short sentence what you are waiting for');
    assert.equal(refusalOf(judgeStopReminders({}, true)), 'stop_weekly_reminders: the reason is empty — say in one short sentence what you are waiting for');
    assert.equal(refusalOf(judgeStopReminders({ reason: '' }, false)), 'stop_weekly_reminders: no question to the office is open and none was asked in this run — the weekly reminders go on');
  });
});

describe('pinned refusals of the message tools (judgeMessage)', () => {
  const freeText = (send_at: unknown = 'asap') => parsed('send_whatsapp_text', { text: 'תודה', ...(send_at === undefined ? {} : { send_at }), reasoning: 'r' });
  const template = (send_at: unknown = 'asap') => parsed('send_whatsapp_template', { template_id: 'HX1', variables: [], send_at, reasoning: 'r' });
  const withTemplate: DecisionContext = { ...ctx, templates: [{ content_sid: 'HX1', name: 'reopen', body: 'שלום', variable_count: 0 } as never] };

  it('a second ending', () => {
    assert.equal(refusalOf(judgeMessage(freeText(), ctx, state({ endedBy: 'send_whatsapp_text' }))), 'the run already ended with send_whatsapp_text — one ending per run');
    assert.equal(refusalOf(judgeMessage(template(), withTemplate, state({ endedBy: 'goal_complete' }))), 'the run already ended with goal_complete — one ending per run');
  });

  it('a send time that is neither a wall-clock time nor "asap"', () => {
    assert.equal(
      refusalOf(judgeMessage(freeText('soon'), ctx, state())),
      'send_at "soon" is not valid — give "YYYY-MM-DD HH:MM" in the accountant\'s timezone, or "asap" for a client who is waiting now',
    );
    assert.equal(
      refusalOf(judgeMessage(template('2030-01-01'), withTemplate, state())),
      'send_at "2030-01-01" is not valid — give "YYYY-MM-DD HH:MM" in the accountant\'s timezone, or "asap" for a client who is waiting now',
    );
    // A missing value is named as an empty one; a value that is no text is named as it was given.
    assert.equal(refusalOf(judgeMessage(parsed('send_whatsapp_text', { text: 'תודה', reasoning: 'r' }), ctx, state())), 'send_at "" is not valid — give "YYYY-MM-DD HH:MM" in the accountant\'s timezone, or "asap" for a client who is waiting now');
    assert.equal(refusalOf(judgeMessage(freeText(5), ctx, state())), 'send_at "5" is not valid — give "YYYY-MM-DD HH:MM" in the accountant\'s timezone, or "asap" for a client who is waiting now');
  });

  it('a type with fixed reminders gives no send time and none is judged', () => {
    const judged = judgeMessage(parsed('send_whatsapp_text', { text: 'תודה', reasoning: 'r' }, 'send_free_text_whatsapp_message_to_client'), { ...ctx, fixedReminders: rules }, state());
    assert.deepEqual(judged, { ok: true, value: { message: { channel: 'whatsapp', kind: 'freeform', body: 'תודה' }, sendAt: 'asap', reasoning: 'r' } });
  });

  it('two faults: the ending answers before the send time, and the rules of the message before the send time', () => {
    assert.equal(refusalOf(judgeMessage(freeText('soon'), ctx, state({ endedBy: 'wait' }))), 'the run already ended with wait — one ending per run');
    // The text of the window rule is written in decisionSchema.ts (normalizeFollowUpMessage); it is here for the order only.
    assert.equal(
      refusalOf(judgeMessage(freeText('soon'), { ...ctx, windowOpen: false }, state())),
      'send_whatsapp_text was called outside the 24h window, so a free text cannot be sent now — call send_whatsapp_template with an approved template instead',
    );
  });

  it('through judgeRun: a bad send time, and a second message', () => {
    assert.deepEqual(reasonsOf(judgeRun([text('soon')], ctx)), ['send_at "soon" is not valid — give "YYYY-MM-DD HH:MM" in the accountant\'s timezone, or "asap" for a client who is waiting now']);
    assert.deepEqual(reasonsOf(judgeRun([text(), text('asap', 'שוב')], ctx)), ['the run already ended with send_whatsapp_text — one ending per run']);
  });
});

describe('pinned refusals of client_declined (judgeDecline)', () => {
  const call = (calledAs?: PlannerToolName) => parsed('client_declined', { reasoning: 'r' }, calledAs);

  it('a second ending', () => {
    assert.equal(refusalOf(judgeDecline(call(), state({ endedBy: 'goal_complete' }))), 'the run already ended with goal_complete — one ending per run');
  });

  it('a run that already did something, each thing named', () => {
    assert.equal(refusalOf(judgeDecline(call(), state({ tied: true }))), 'client_declined is the whole run — this run already made a file tie; end it with a message instead');
    assert.equal(refusalOf(judgeDecline(call(), state({ changesBefore: true }))), 'client_declined is the whole run — this run already made a checklist change; end it with a message instead');
    assert.equal(refusalOf(judgeDecline(call(), state({ asked: true }))), 'client_declined is the whole run — this run already made a team question; end it with a message instead');
    assert.equal(refusalOf(judgeDecline(call(), state({ fetchSet: true }))), 'client_declined is the whole run — this run already made a website download step; end it with a message instead');
    assert.equal(
      refusalOf(judgeDecline(call(), state({ tied: true, changesBefore: true, asked: true, fetchSet: true }))),
      'client_declined is the whole run — this run already made a file tie, a checklist change, a team question, a website download step; end it with a message instead',
    );
  });

  it('a type with tool names of its own is answered with its tool name, and the download step in words', () => {
    assert.equal(
      refusalOf(judgeDecline(call('stop_collection_because_client_declined'), state({ tied: true, changesBefore: true, asked: true, fetchSet: true }))),
      'stop_collection_because_client_declined is the whole run — this run already made a file tie, a checklist change, a team question, a website download step; end it with a message instead',
    );
  });

  it('two faults: the ending answers first', () => {
    assert.equal(refusalOf(judgeDecline(call(), state({ endedBy: 'send_whatsapp_text', tied: true }))), 'the run already ended with send_whatsapp_text — one ending per run');
  });

  it('through judgeRun: after a tie, a team question, and an accepted ending', () => {
    assert.deepEqual(reasonsOf(judgeRun([tie, decline], ctx)), ['client_declined is the whole run — this run already made a file tie; end it with a message instead']);
    assert.deepEqual(reasonsOf(judgeRun([ask(), decline], ctx)), ['client_declined is the whole run — this run already made a team question; end it with a message instead']);
    assert.deepEqual(reasonsOf(judgeRun([fetch(), decline], withFetch)), ['client_declined is the whole run — this run already made a website download step; end it with a message instead']);
    assert.deepEqual(reasonsOf(judgeRun([decline, text()], ctx)), ['the run already ended with client_declined — one ending per run']);
  });
});

describe('pinned refusals of wait (judgeWait)', () => {
  const call = (reason = 'ממתין לתשובת המשרד', calledAs?: PlannerToolName) => parsed('wait', { reason }, calledAs);
  const own = (reason = 'הלקוח רק אמר תודה') => call(reason, 'end_run_without_sending_a_message');

  it('a second ending', () => {
    assert.equal(refusalOf(judgeWait(call(), state({ endedBy: 'wait' }))), 'the run already ended with wait — one ending per run');
  });

  it('an empty reason', () => {
    assert.equal(refusalOf(judgeWait(call('  '), state())), 'wait: the reason is empty — say in one short sentence why no message is needed');
    assert.equal(refusalOf(judgeWait(parsed('wait', {}), state())), 'wait: the reason is empty — say in one short sentence why no message is needed');
    assert.equal(refusalOf(judgeWait(own(''), state())), 'end_run_without_sending_a_message: the reason is empty — say in one short sentence why no message is needed');
  });

  it('a run that asked the team', () => {
    assert.equal(
      refusalOf(judgeWait(call(), state({ asked: true }))),
      'wait refused: this run asked the team — first tell the client that the office is being consulted; you may end without a message in a later run',
    );
    assert.equal(
      refusalOf(judgeWait(own(), state({ asked: true }))),
      'end_run_without_sending_a_message refused: this run asked the team — first tell the client that the office is being consulted; you may end without a message in a later run',
    );
  });

  it('a run that already did something, each thing named', () => {
    assert.equal(refusalOf(judgeWait(call(), state({ tied: true }))), 'wait refused: this run already made a file tie — the client must be told the result; end the run with a message');
    assert.equal(refusalOf(judgeWait(call(), state({ changesBefore: true }))), 'wait refused: this run already made a checklist change — the client must be told the result; end the run with a message');
    assert.equal(refusalOf(judgeWait(call(), state({ fetchSet: true }))), 'wait refused: this run already made a website download step — the client must be told the result; end the run with a message');
    assert.equal(
      refusalOf(judgeWait(call(), state({ tied: true, changesBefore: true, fetchSet: true }))),
      'wait refused: this run already made a file tie, a checklist change, a website download step — the client must be told the result; end the run with a message',
    );
    assert.equal(
      refusalOf(judgeWait(own(), state({ tied: true, changesBefore: true, fetchSet: true }))),
      'end_run_without_sending_a_message refused: this run already made a file tie, a checklist change, a website download step — the client must be told the result; end the run with a message',
    );
  });

  it('a run the accountant started with the manual redraft; any other start accepts it', () => {
    assert.equal(refusalOf(judgeWait(call(), state(), 'admin_redraft')), 'wait refused: the accountant asked for a message now — end the run with a message');
    assert.equal(refusalOf(judgeWait(own(), state(), 'admin_redraft')), 'end_run_without_sending_a_message refused: the accountant asked for a message now — end the run with a message');
    assert.deepEqual(judgeWait(call(), state(), 'agent_message_sent'), { ok: true, value: { reason: 'ממתין לתשובת המשרד' } });
    assert.deepEqual(judgeWait(call(' ממתין '), state()), { ok: true, value: { reason: 'ממתין' } });
  });

  it('two faults: the ending, then the reason, then the team question, then what the run did, then the redraft', () => {
    assert.equal(refusalOf(judgeWait(call(''), state({ endedBy: 'send_whatsapp_text' }))), 'the run already ended with send_whatsapp_text — one ending per run');
    assert.equal(refusalOf(judgeWait(call(''), state({ asked: true }))), 'wait: the reason is empty — say in one short sentence why no message is needed');
    assert.equal(
      refusalOf(judgeWait(call(), state({ asked: true, tied: true }))),
      'wait refused: this run asked the team — first tell the client that the office is being consulted; you may end without a message in a later run',
    );
    assert.equal(refusalOf(judgeWait(call(), state({ tied: true }), 'admin_redraft')), 'wait refused: this run already made a file tie — the client must be told the result; end the run with a message');
  });

  it('through judgeRun: after a team question, a checklist change, a redraft, and an accepted ending', () => {
    assert.deepEqual(reasonsOf(judgeRun([ask(), wait], ctx)), ['wait refused: this run asked the team — first tell the client that the office is being consulted; you may end without a message in a later run']);
    assert.deepEqual(reasonsOf(judgeRun([resolveNot, wait], ctx)), ['wait refused: this run already made a checklist change — the client must be told the result; end the run with a message']);
    assert.deepEqual(reasonsOf(judgeRun([wait], ctx, undefined, 'admin_redraft')), ['wait refused: the accountant asked for a message now — end the run with a message']);
    assert.deepEqual(reasonsOf(judgeRun([wait, goal], ctx)), ['the run already ended with wait — one ending per run']);
  });
});

describe('pinned refusals of record_answer (judgeRecordAnswer)', () => {
  const record = (question_key: string, option_ids: string[] = ['yes'], answer = '', said = 'יש לי רכב', calledAs?: PlannerToolName) =>
    parsed('record_answer', { question_key, option_ids, answer, quote: said }, calledAs);
  const refusal = (call: ParsedToolCall, over: DecisionContext = withQuestions(), seen?: ReadonlySet<string>) => refusalOf(judgeRecordAnswer(call, over, state(), seen));
  const carOwner = withQuestions({ has_car: ['yes'] });

  it('an accepted answer names the message its quote was found in', () => {
    assert.deepEqual(judgeRecordAnswer(record('has_car'), withQuestions(), state()), {
      ok: true,
      value: { questionKey: 'has_car', optionIds: ['yes'], text: '', answer: 'כן', quote: 'יש לי רכב', messageId: 'm1' },
    });
    // The reply to the summary is recorded while the summary waits for the client.
    assert.equal(judgeRecordAnswer(record('summary', ['all_correct']), withQuestions(ALL_ANSWERED), state()).ok, true);
  });

  it('after the ending', () => {
    assert.equal(refusalOf(judgeRecordAnswer(record('has_car'), withQuestions(), state({ endedBy: 'send_whatsapp_text' }))), 'the run already ended with send_whatsapp_text — nothing runs after the ending');
  });

  it('an agent type without questions', () => {
    assert.equal(refusal(record('has_car'), ctx), 'record_answer: this agent has no intake questions');
    assert.equal(refusal(record('has_car', ['yes'], '', 'x', 'record_client_answer_to_intake_question'), ctx), 'record_client_answer_to_intake_question: this agent has no intake questions');
  });

  it('a key that is no question', () => {
    assert.equal(refusal(record('car')), 'record_answer: "car" is not a question key — the keys are: status, has_car, car_details, benefits, spouse_works');
    assert.equal(refusal(record('  ')), 'record_answer: "" is not a question key — the keys are: status, has_car, car_details, benefits, spouse_works');
    assert.equal(
      refusal(record('car', ['yes'], '', 'x', 'record_client_answer_to_intake_question')),
      'record_client_answer_to_intake_question: "car" is not a question key — the keys are: status, has_car, car_details, benefits, spouse_works',
    );
  });

  it('the summary: not sent yet, and already approved', () => {
    assert.equal(refusal(record('summary', ['all_correct'])), 'record_answer for summary: the summary was not sent yet — status is still unanswered');
    assert.equal(refusal(record('summary', ['all_correct']), withQuestions({ status: ['single'], has_car: ['no'] })), 'record_answer for summary: the summary was not sent yet — benefits is still unanswered');
    assert.equal(
      refusal(record('summary', ['all_correct']), withQuestions(ALL_ANSWERED, true)),
      'record_answer for summary: the client already approved the summary — record a correction under the question it belongs to',
    );
  });

  it('a question that is not asked of this client', () => {
    assert.equal(refusal(record('car_details', [], 'מאזדה')), 'record_answer for car_details: it is asked only when has_car is answered with yes');
    assert.equal(refusal(record('spouse_works')), 'record_answer for spouse_works: it is asked only when status is answered with married / partner');
  });

  it('the same question twice in a turn', () => {
    assert.equal(refusal(record('has_car'), withQuestions(), new Set(['has_car'])), 'record_answer targets question has_car twice in this turn — one call per question');
    assert.equal(
      refusal(record('has_car', ['yes'], '', 'יש לי רכב', 'record_client_answer_to_intake_question'), withQuestions(), new Set(['has_car'])),
      'record_client_answer_to_intake_question targets question has_car twice in this turn — one call per question',
    );
  });

  it('a text question: options given, and an empty answer', () => {
    assert.equal(refusal(record('car_details', ['yes'], 'מאזדה'), carOwner), 'record_answer for car_details: this question has no options — pass an empty option_ids and put the answer in the text');
    assert.equal(refusal(record('car_details', [], '  '), carOwner), 'record_answer for car_details: the answer is empty — give what the client said in a short Hebrew text');
  });

  it('a question with options: none given, an unknown one, too many, and "none" with another', () => {
    assert.equal(refusal(record('has_car', [])), "record_answer for has_car: no option was given — the options are: yes, no. When the client's words fit none of them, record nothing and ask again");
    assert.equal(refusal(record('has_car', ['maybe'])), 'record_answer for has_car: an option of option_ids does not belong to this question — the options are: yes, no');
    assert.equal(refusal(record('has_car', ['yes', 'no'])), 'record_answer for has_car: this question takes exactly one option — the options are: yes, no');
    assert.equal(
      refusal(record('benefits', ['reserve', 'none'], '', 'קיבלתי דמי לידה')),
      'record_answer for benefits: the "none" option cannot stand together with another one — record what the client has, or only "none"',
    );
    assert.equal(refusal(record('benefits', [], '', 'קיבלתי דמי לידה')), "record_answer for benefits: no option was given — the options are: reserve, maternity, none. When the client's words fit none of them, record nothing and ask again");
    assert.equal(refusal(record('summary', ['yes']), withQuestions(ALL_ANSWERED)), 'record_answer for summary: an option of option_ids does not belong to this question — the options are: all_correct, needs_fix');
  });

  it('the quote: empty, and not in a message the model was shown', () => {
    assert.equal(refusal(record('has_car', ['yes'], '', '  ')), "record_answer for has_car: the quote is empty — quote the client's own words from one of the client's messages");
    assert.equal(refusal(record('has_car', ['yes'], '', 'יש לי אופנוע')), "record_answer for has_car: the quote is not contained verbatim in any message of the client — quote the client's exact words");
    // A message the injection screen withheld never counts, and a client with no messages has nothing to quote.
    assert.equal(refusal(record('has_car', ['no'], '', 'הרכב נמכר')), "record_answer for has_car: the quote is not contained verbatim in any message of the client — quote the client's exact words");
    assert.equal(
      refusal(record('has_car'), { windowOpen: true, templates: [], questionnaire: questionnaire() }),
      "record_answer for has_car: the quote is not contained verbatim in any message of the client — quote the client's exact words",
    );
  });

  it('two faults: the first rule in the order of the code answers', () => {
    // No questions at all, after the ending.
    assert.equal(refusalOf(judgeRecordAnswer(record('car'), ctx, state({ endedBy: 'wait' }))), 'the run already ended with wait — nothing runs after the ending');
    // An unknown key with everything else wrong.
    assert.equal(refusal(record('car', [], '', ''), withQuestions(), new Set(['car'])), 'record_answer: "car" is not a question key — the keys are: status, has_car, car_details, benefits, spouse_works');
    // Not asked of this client, and the second call for it.
    assert.equal(refusal(record('car_details', ['yes'], ''), withQuestions(), new Set(['car_details'])), 'record_answer for car_details: it is asked only when has_car is answered with yes');
    // The second call, with an option the question does not have.
    assert.equal(refusal(record('has_car', ['maybe'], '', ''), withQuestions(), new Set(['has_car'])), 'record_answer targets question has_car twice in this turn — one call per question');
    // A bad choice with an empty quote.
    assert.equal(refusal(record('has_car', [], '', '')), "record_answer for has_car: no option was given — the options are: yes, no. When the client's words fit none of them, record nothing and ask again");
    // A text question: options given and an empty answer.
    assert.equal(refusal(record('car_details', ['yes'], ''), carOwner), 'record_answer for car_details: this question has no options — pass an empty option_ids and put the answer in the text');
    // An unknown option among too many, and next to "none".
    assert.equal(refusal(record('has_car', ['yes', 'no', 'maybe'])), 'record_answer for has_car: an option of option_ids does not belong to this question — the options are: yes, no');
    assert.equal(refusal(record('benefits', ['none', 'reserve', 'other'])), 'record_answer for benefits: an option of option_ids does not belong to this question — the options are: reserve, maternity, none');
  });

  it('through judgeRun: the second answer to one question in a run', () => {
    const answer = (said: string): ToolCall => ({ name: 'record_client_answer_to_intake_question', args: { question_key: 'has_car', option_ids: ['yes'], answer: '', quote: said } });
    const run = judgeRun([answer('יש לי רכב'), answer('רכב מאזדה')], annual());
    assert.deepEqual(reasonsOf(run), ['record_client_answer_to_intake_question targets question has_car twice in this turn — one call per question']);
    assert.equal(run.answers.length, 1);
  });
});

describe('pinned refusals of ask_next_questionnaire_question (judgeAskNext)', () => {
  const call = (reply = '') => parsed('ask_next_questionnaire_question', { reply_before_question: reply, reasoning: 'r' });
  const refusal = (reply: string, over: DecisionContext = withQuestions()) => refusalOf(judgeAskNext(call(reply), over, state()));

  it('a second ending', () => {
    assert.equal(refusalOf(judgeAskNext(call(), withQuestions(), state({ endedBy: 'send_whatsapp_text' }))), 'the run already ended with send_whatsapp_text — one ending per run');
  });

  it('an agent type without a questionnaire', () => {
    assert.equal(refusal('', ctx), 'ask_next_questionnaire_question: this agent has no questionnaire');
  });

  it('an approved summary: the message tool is named as the type offers it', () => {
    assert.equal(refusal('', withQuestions(ALL_ANSWERED, true)), 'ask_next_questionnaire_question refused: the client already approved the summary — write the message with send_whatsapp_text');
    assert.equal(
      refusal('', annual(ALL_ANSWERED, true)),
      'ask_next_questionnaire_question refused: the client already approved the summary — write the message with send_free_text_whatsapp_message_to_client',
    );
  });

  it('a closed 24h window: the template tool is named as the type offers it', () => {
    assert.equal(refusal('', { ...withQuestions(), windowOpen: false }), 'ask_next_questionnaire_question refused: the 24h window is closed — only send_whatsapp_template can reach the client');
    assert.equal(
      refusal('', { ...annual(), windowOpen: false }),
      'ask_next_questionnaire_question refused: the 24h window is closed — only send_approved_whatsapp_template_to_client can reach the client',
    );
  });

  it('a reply that is too long: 300 characters before a question, fewer before a long summary', () => {
    assert.equal(refusal('ת'.repeat(301)), 'ask_next_questionnaire_question: reply_before_question has 301 characters — at most 300 fit before the message that is due');
    // The spaces around the reply are not counted.
    assert.deepEqual(judgeAskNext(call(` ${'ת'.repeat(300)} `), withQuestions(), state()), { ok: true, value: { reply: 'ת'.repeat(300), reasoning: 'r' } });
    // Thirty answered questions: the summary with its two numbered answers has 1520 characters, so 78 are left of the 1600 of a plain text.
    const many: IntakeQuestion[] = Array.from({ length: 30 }, (_, i) => ({ key: `q${i + 1}`, textHe: 'שאלה', topicHe: 'נ'.repeat(40), kind: 'one', options: yesNo, decides: [] }));
    const longSummary: DecisionContext = { windowOpen: true, templates: [], questionnaire: { questions: many, answers: new Map(many.map((q) => [q.key, { optionIds: ['yes'], text: '' }])), approved: false } };
    assert.equal(refusal('ת'.repeat(79), longSummary), 'ask_next_questionnaire_question: reply_before_question has 79 characters — at most 78 fit before the message that is due');
    assert.equal(judgeAskNext(call('ת'.repeat(78)), longSummary, state()).ok, true);
  });

  it("the client's section code in the reply (the text is written in promptSafety.ts)", () => {
    assert.equal(
      refusal('הקוד הוא a1b2c3d4', { ...withQuestions(), fenceToken: 'a1b2c3d4' }),
      'reply_before_question contains the internal section code of the input — never repeat section borders or their code; write the text again without it',
    );
  });

  it('two faults: the ending, the missing questionnaire, the approval, the window, the length, the section code', () => {
    assert.equal(refusalOf(judgeAskNext(call(), ctx, state({ endedBy: 'wait' }))), 'the run already ended with wait — one ending per run');
    assert.equal(refusal('', { ...ctx, windowOpen: false }), 'ask_next_questionnaire_question: this agent has no questionnaire');
    assert.equal(
      refusal('', { ...withQuestions(ALL_ANSWERED, true), windowOpen: false }),
      'ask_next_questionnaire_question refused: the client already approved the summary — write the message with send_whatsapp_text',
    );
    assert.equal(refusal('ת'.repeat(301), { ...withQuestions(), windowOpen: false }), 'ask_next_questionnaire_question refused: the 24h window is closed — only send_whatsapp_template can reach the client');
    assert.equal(
      refusal(`a1b2c3d4${'ת'.repeat(300)}`, { ...withQuestions(), fenceToken: 'a1b2c3d4' }),
      'ask_next_questionnaire_question: reply_before_question has 308 characters — at most 300 fit before the message that is due',
    );
  });
});

describe('pinned refusals of goal_complete (judgeGoalComplete)', () => {
  const call = (calledAs?: PlannerToolName) => parsed('goal_complete', { reasoning: 'r' }, calledAs);
  const settled: LiveGoalState = { hasDocuments: true, allSettled: true };
  const refusal = (live: LiveGoalState, calledAs?: PlannerToolName, tools?: DecisionContext['tools']) => refusalOf(judgeGoalComplete(call(calledAs), live, state(), tools));

  it('a second ending', () => {
    assert.equal(refusalOf(judgeGoalComplete(call(), settled, state({ endedBy: 'wait' }))), 'the run already ended with wait — one ending per run');
  });

  it('open intake questions: the answer tool is named as the type offers it', () => {
    assert.equal(
      refusal({ ...settled, unansweredQuestions: ['has_car', 'benefits'] }),
      'goal_complete refused: intake questions are still unanswered: has_car, benefits — ask the client and record each answer with record_answer',
    );
    assert.equal(
      refusal({ ...settled, unansweredQuestions: ['has_car'] }, 'finish_collection_because_everything_is_settled', ANNUAL_REPORT_TOOLS),
      'finish_collection_because_everything_is_settled refused: intake questions are still unanswered: has_car — ask the client and record each answer with record_client_answer_to_intake_question',
    );
  });

  it('a summary the client has not approved', () => {
    assert.equal(
      refusal({ ...settled, unansweredQuestions: [], summaryApproved: false }),
      'goal_complete refused: the client has not approved the summary of the answers yet — end the run with ask_next_questionnaire_question',
    );
    assert.equal(
      refusal({ ...settled, summaryApproved: false }, 'finish_collection_because_everything_is_settled', ANNUAL_REPORT_TOOLS),
      'finish_collection_because_everything_is_settled refused: the client has not approved the summary of the answers yet — end the run with ask_next_questionnaire_question',
    );
  });

  it('unsettled rows: with no names, with names, with five names, and with more than five', () => {
    const open = (unsettled?: string[]): LiveGoalState => ({ hasDocuments: true, allSettled: false, ...(unsettled ? { unsettled } : {}) });
    assert.equal(refusal(open()), 'goal_complete refused: documents are still unsettled (pending, collected or claimed rows remain)');
    assert.equal(refusal(open([])), 'goal_complete refused: documents are still unsettled (pending, collected or claimed rows remain)');
    assert.equal(
      refusal(open(['אישור יתרה בבנק', 'רישיון רכב'])),
      'goal_complete refused: documents are still unsettled (pending, collected or claimed rows remain): אישור יתרה בבנק, רישיון רכב',
    );
    assert.equal(
      refusal(open(['מסמך 1', 'מסמך 2', 'מסמך 3', 'מסמך 4', 'מסמך 5'])),
      'goal_complete refused: documents are still unsettled (pending, collected or claimed rows remain): מסמך 1, מסמך 2, מסמך 3, מסמך 4, מסמך 5',
    );
    assert.equal(
      refusal(open(['מסמך 1', 'מסמך 2', 'מסמך 3', 'מסמך 4', 'מסמך 5', 'מסמך 6']), 'finish_collection_because_everything_is_settled', ANNUAL_REPORT_TOOLS),
      'finish_collection_because_everything_is_settled refused: documents are still unsettled (pending, collected or claimed rows remain): מסמך 1, מסמך 2, מסמך 3, מסמך 4, מסמך 5, …',
    );
    // A client with no documents trusts the call.
    assert.deepEqual(judgeGoalComplete(call(), { hasDocuments: false, allSettled: false }, state()), { ok: true, value: { reasoning: 'r' } });
  });

  it('two faults: the ending, then the open questions, then the approval, then the rows', () => {
    const allOpen: LiveGoalState = { hasDocuments: true, allSettled: false, unsettled: ['רישיון רכב'], unansweredQuestions: ['has_car'], summaryApproved: false };
    assert.equal(refusalOf(judgeGoalComplete(call(), allOpen, state({ endedBy: 'send_whatsapp_text' }))), 'the run already ended with send_whatsapp_text — one ending per run');
    assert.equal(refusal(allOpen), 'goal_complete refused: intake questions are still unanswered: has_car — ask the client and record each answer with record_answer');
    assert.equal(refusal({ ...allOpen, unansweredQuestions: [] }), 'goal_complete refused: the client has not approved the summary of the answers yet — end the run with ask_next_questionnaire_question');
  });

  it('through judgeRun: unsettled rows, with and without names, and a call after an accepted ending', () => {
    assert.deepEqual(reasonsOf(judgeRun([goal], ctx)), ['goal_complete refused: documents are still unsettled (pending, collected or claimed rows remain)']);
    assert.deepEqual(reasonsOf(judgeRun([goal], ctx, { hasDocuments: true, allSettled: false, unsettled: ['אישור יתרה בבנק', 'רישיון רכב'] })), [
      'goal_complete refused: documents are still unsettled (pending, collected or claimed rows remain): אישור יתרה בבנק, רישיון רכב',
    ]);
    assert.deepEqual(reasonsOf(judgeRun([goal, text()], { ...ctx, intake: { ...intake, allSettled: true } })), ['the run already ended with goal_complete — one ending per run']);
  });

  it('through judgeRun of a type with tool names of its own: the answer tool is named by its shared name, and an answer of the same run closes its question', () => {
    const finish: ToolCall = { name: 'finish_collection_because_everything_is_settled', args: { reasoning: 'r' } };
    const answer: ToolCall = { name: 'record_client_answer_to_intake_question', args: { question_key: 'has_car', option_ids: ['yes'], answer: '', quote: 'יש לי רכב' } };
    assert.deepEqual(reasonsOf(judgeRun([finish], annual())), [
      'finish_collection_because_everything_is_settled refused: intake questions are still unanswered: status, has_car, benefits — ask the client and record each answer with record_answer',
    ]);
    assert.deepEqual(reasonsOf(judgeRun([answer, finish], annual())), [
      'finish_collection_because_everything_is_settled refused: intake questions are still unanswered: status, benefits — ask the client and record each answer with record_answer',
    ]);
    assert.deepEqual(reasonsOf(judgeRun([finish], annual(ALL_ANSWERED))), [
      'finish_collection_because_everything_is_settled refused: the client has not approved the summary of the answers yet — end the run with ask_next_questionnaire_question',
    ]);
  });
});
