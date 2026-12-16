import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { judgeRun } from '../src/agents/declarationOfCapital/decisionJudge.js';
import type { DecisionContext } from '../src/agents/declarationOfCapital/decisionSchema.js';
import { ANNUAL_REPORT_TOOLS, endingCorrectionNote, type ToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';
import {
  answerSendAt,
  fixedMessage,
  fixedMessageTemplate,
  judgeReminderChoice,
  nextStep,
  reminderTime,
  type FixedReminderRules,
  type ReminderState,
} from '../src/agents/declarationOfCapital/weeklyReminder.js';
import { planAfterDelivery } from '../src/orchestration/planAfterDelivery.js';
import type { PlanTrigger, WaTemplateRow } from '../src/db/types.js';
import { zonedTimeToUtc } from '../src/util/time.js';

// openspec `weekly-reminder`: the annual report's silent client is reminded by
// code, and the planner only answers. These are the pure rules; the row
// handling is in weeklyReminderDb.test.ts.

const TZ = 'Asia/Jerusalem';
const il = (wall: string): Date => zonedTimeToUtc(wall, TZ);
// 2027-01-11 is a Monday.
const MONDAY = il('2027-01-11 11:00');

const state = (over: Partial<ReminderState> = {}): ReminderState => ({
  lastInboundAt: il('2027-01-04 10:00'),
  lastDeliveredAt: MONDAY,
  lastWaitAt: null,
  questionClosedAt: null,
  fileResultAt: null,
  undeliveredAnswerAt: null,
  answerOwed: false,
  ...over,
});

describe('nextStep: the planner runs only when something waits for an answer', () => {
  it('a client message, an office answer, a file result, a download and a reopened goal are answered', () => {
    const triggers: PlanTrigger[] = ['client_message', 'team_answer', 'file_verification', 'document_fetch', 'goal_reopened'];
    for (const trigger of triggers) assert.equal(nextStep(trigger, state()), 'answer', trigger);
  });

  it('any other start sends the fixed message the client is due', () => {
    const triggers: PlanTrigger[] = ['agent_message_sent', 'resume', 'admin_unpause', 'admin_redraft', 'kickoff', 'review_regenerate'];
    for (const trigger of triggers) {
      assert.equal(nextStep(trigger, state()), 'reminder', trigger);
      assert.equal(nextStep(trigger, state({ lastDeliveredAt: null, lastInboundAt: null })), 'intro', trigger);
    }
  });

  it('a resume answers what came during the pause', () => {
    const later = il('2027-01-12 09:00');
    assert.equal(nextStep('resume', state({ lastInboundAt: later })), 'answer');
    assert.equal(nextStep('resume', state({ questionClosedAt: later })), 'answer');
    assert.equal(nextStep('resume', state({ fileResultAt: later })), 'answer');
    assert.equal(nextStep('resume', state({ answerOwed: true })), 'answer');
    // An answer that was written and never left (a redraft, an admin pause) is written again.
    assert.equal(nextStep('admin_redraft', state({ undeliveredAnswerAt: later })), 'answer');
    assert.equal(nextStep('admin_redraft', state({ undeliveredAnswerAt: il('2027-01-05 09:00') })), 'reminder');
    assert.equal(nextStep('admin_redraft', state({ undeliveredAnswerAt: later, lastDeliveredAt: null, lastInboundAt: null })), 'intro');
  });

  it('what the agent already saw and left without an answer does not wait any more', () => {
    assert.equal(nextStep('resume', state({ lastInboundAt: il('2027-01-12 09:00'), lastWaitAt: il('2027-01-12 09:05') })), 'reminder');
  });

  it('a client who wrote before the first message is answered', () => {
    assert.equal(nextStep('kickoff', state({ lastDeliveredAt: null })), 'answer');
  });
});

describe('reminderTime', () => {
  const base = { now: MONDAY, from: MONDAY, setAt: null, everyDays: 7, writeNow: false, timeZone: TZ };
  const at = (over: Partial<Parameters<typeof reminderTime>[0]>) => reminderTime({ ...base, ...over });

  it('a week after the last message at the same hour', () => {
    assert.deepEqual(at({}), il('2027-01-18 11:00'));
  });

  it('an evening message moves to 09:00 of the next business day; a Friday one to Sunday 09:00', () => {
    assert.deepEqual(at({ from: il('2027-01-12 21:30'), now: il('2027-01-12 21:30') }), il('2027-01-20 09:00'));
    assert.deepEqual(at({ from: il('2027-01-15 10:00'), now: il('2027-01-15 10:00') }), il('2027-01-24 09:00'));
  });

  it('the time the agent set wins, also outside working hours', () => {
    assert.deepEqual(at({ setAt: il('2027-01-14 11:00') }), il('2027-01-14 11:00'));
    assert.deepEqual(at({ setAt: il('2027-01-11 20:00') }), il('2027-01-11 20:00'));
  });

  it('a resume three days later keeps the week; one ten days later sends at once', () => {
    assert.deepEqual(at({ now: il('2027-01-14 10:00') }), il('2027-01-18 11:00'));
    assert.deepEqual(at({ now: il('2027-01-21 10:00') }), il('2027-01-21 10:00'));
    assert.deepEqual(at({ now: il('2027-01-22 10:00') }), il('2027-01-24 09:00'));
  });

  it('a time the agent set that passed means the next working moment', () => {
    assert.deepEqual(at({ setAt: il('2027-01-13 11:00'), now: il('2027-01-14 20:00') }), il('2027-01-17 09:00'));
  });

  it('write now means the next working moment, whatever the set time', () => {
    assert.deepEqual(at({ writeNow: true, setAt: il('2027-02-01 11:00'), now: il('2027-01-12 18:00') }), il('2027-01-13 09:00'));
  });
});

describe('answerSendAt: code picks the time of an answer', () => {
  it('inside the window at once, also on Saturday night', () => {
    assert.equal(answerSendAt(true, il('2027-01-16 23:00'), TZ), 'asap');
  });

  it('outside the window at the next working moment', () => {
    assert.equal(answerSendAt(false, il('2027-01-14 19:00'), TZ), '2027-01-17 09:00');
    assert.equal(answerSendAt(false, il('2027-01-13 10:00'), TZ), 'asap');
  });
});

const rules: FixedReminderRules = { now: MONDAY, timeZone: TZ, dueDate: '2027-04-30' };
const judge = (args: Record<string, unknown>, over: Partial<FixedReminderRules> = {}, questionOpen = false) =>
  judgeReminderChoice({ next_reminder: '', next_reminder_reason: '', only_office_question_left: false, ...args }, { ...rules, ...over }, { sentAt: MONDAY, questionOpen });
const refusalOf = (result: ReturnType<typeof judge>): string => (result.ok ? assert.fail('expected a refusal') : result.refusal);

describe('judgeReminderChoice', () => {
  it('empty = the default week', () => {
    assert.deepEqual(judge({}), { ok: true, value: { next: null, onlyOfficeQuestionLeft: false } });
  });

  it('a date takes the hour of the message; a named hour stays, also in the evening', () => {
    const next = (args: Record<string, unknown>) => {
      const j = judge({ next_reminder_reason: 'הלקוח ביקש', ...args });
      return j.ok ? j.value.next?.at : assert.fail(j.refusal);
    };
    assert.deepEqual(next({ next_reminder: '2027-01-14' }), il('2027-01-14 11:00'));
    assert.deepEqual(next({ next_reminder: '2027-01-25' }), il('2027-01-25 11:00'));
    assert.deepEqual(next({ next_reminder: '2027-01-11 20:00' }), il('2027-01-11 20:00'));
    // A Saturday date with no hour moves to Sunday morning.
    assert.deepEqual(next({ next_reminder: '2027-01-16' }), il('2027-01-17 09:00'));
  });

  it('refuses a past time, the same day with no hour, a bad value, an empty reason and a time after the due date', () => {
    const reason = { next_reminder_reason: 'הלקוח ביקש' };
    assert.match(refusalOf(judge({ ...reason, next_reminder: '2027-01-10' })), /not after this run's message/);
    assert.match(refusalOf(judge({ ...reason, next_reminder: '2027-01-11' })), /add the hour/);
    for (const bad of ['in two weeks', '2027-02-30', '2027-01-14 25:00']) assert.match(refusalOf(judge({ ...reason, next_reminder: bad })), /is not valid/, bad);
    assert.match(refusalOf(judge({ next_reminder: '2027-01-14' })), /next_reminder_reason is empty/);
    assert.match(refusalOf(judge({ ...reason, next_reminder: '2027-03-11' }, { dueDate: '2027-02-11' })), /later than the collection due date 2027-02-11/);
    assert.equal(judge({ ...reason, next_reminder: '2027-03-11' }, { dueDate: null }).ok, true);
  });

  it('the office mark needs an open question and goes with no moved time', () => {
    assert.match(refusalOf(judge({ only_office_question_left: true })), /no question to the office is open/);
    assert.deepEqual(judge({ only_office_question_left: true }, {}, true), { ok: true, value: { next: null, onlyOfficeQuestionLeft: true } });
    assert.match(refusalOf(judge({ only_office_question_left: true, next_reminder: '2027-01-14', next_reminder_reason: 'x' }, {}, true)), /do not go together/);
  });
});

describe('the endings of a type with fixed reminders', () => {
  const ctx: DecisionContext = { windowOpen: true, templates: [], tools: ANNUAL_REPORT_TOOLS, fixedReminders: rules };
  const reminder = { next_reminder: '', next_reminder_reason: '', only_office_question_left: false };
  const text = (over: Record<string, unknown> = {}): ToolCall => ({ name: 'send_whatsapp_text', args: { text: 'תודה, קיבלתי', ...reminder, reasoning: 'r', ...over } });
  const wait = (over: Record<string, unknown> = {}): ToolCall => ({ name: 'wait', args: { reason: 'הלקוח רק אמר תודה', ...reminder, ...over } });
  const ask: ToolCall = { name: 'ask_team', args: { question: 'האם צריך אישור?', why: 'מקרה חריג', evidence_message_id: '' } };

  it('an answer leaves at once and carries the moved reminder', () => {
    const run = judgeRun([text({ next_reminder: '2027-01-25', next_reminder_reason: 'הלקוח ביקש תזכורת בעוד שבועיים' })], ctx);
    assert.deepEqual(run.refusals, []);
    assert.equal(run.message?.sendAt, 'asap');
    assert.deepEqual(run.reminder, { next: { at: il('2027-01-25 11:00'), reason: 'הלקוח ביקש תזכורת בעוד שבועיים' }, onlyOfficeQuestionLeft: false });
  });

  it('a send_at is refused: the tool has no such parameter', () => {
    assert.equal(judgeRun([text({ send_at: 'asap' })], ctx).refusals.length, 1);
  });

  it('wait keeps the week, or moves the reminder', () => {
    assert.deepEqual(judgeRun([wait()], ctx).reminder, { next: null, onlyOfficeQuestionLeft: false });
    const moved = judgeRun([wait({ next_reminder: '2027-02-01', next_reminder_reason: 'המועד שסוכם' })], ctx);
    assert.equal(moved.ending, 'wait');
    assert.deepEqual(moved.reminder?.next?.at, il('2027-02-01 11:00'));
  });

  it('the office mark: accepted in the run that asked and while a question is open, refused otherwise', () => {
    assert.equal(judgeRun([ask, text({ only_office_question_left: true })], ctx).reminder?.onlyOfficeQuestionLeft, true);
    assert.equal(judgeRun([wait({ only_office_question_left: true })], { ...ctx, openTeamQuestion: { askedAt: MONDAY, question: 'x' } as never }).reminder?.onlyOfficeQuestionLeft, true);
    const refused = judgeRun([text({ only_office_question_left: true })], ctx);
    assert.equal(refused.ending, 'none');
    assert.match(refused.refusals[0]!.reason, /no question to the office is open/);
  });

  it('the correction note names no send time', () => {
    assert.ok(!endingCorrectionNote(ANNUAL_REPORT_TOOLS).includes('send_at'));
    assert.ok(endingCorrectionNote().includes('send_at'));
  });
});

describe('the fixed messages', () => {
  const template = (over: Partial<WaTemplateRow>): WaTemplateRow => ({ content_sid: 'HX1', name: 'annual_report_update', body: 'שלום {{1}}, כאן המשרד של {{2}}.', variable_count: 2, purpose: 'reopen', agent_type: 'annual_report_assistant', ...over }) as WaTemplateRow;
  const client = { name: 'ישראל ישראלי', wa_phone: '+972500000000', wa_enabled: true };
  const accountant = { name: 'Arie', email: 'a@test.invalid', hebrew_name: 'אריה רותם' };
  const sender = { phone_number: '+972500000001' };

  it('picks the template of the type and the purpose, never one without a type', () => {
    const untyped = template({ content_sid: 'HX0', agent_type: null });
    const intro = template({ content_sid: 'HX2', purpose: 'intro' });
    assert.equal(fixedMessageTemplate([untyped, intro, template({})], 'annual_report_assistant', 'reminder')?.content_sid, 'HX1');
    assert.equal(fixedMessageTemplate([untyped, intro], 'annual_report_assistant', 'intro')?.content_sid, 'HX2');
    assert.equal(fixedMessageTemplate([untyped], 'annual_report_assistant', 'reminder'), null);
  });

  it('fills the first name and the office; the intro adds the tax year', () => {
    assert.deepEqual(fixedMessage('reminder', client, accountant, sender, template({}), 2025), {
      send: true,
      contentSid: 'HX1',
      variables: ['ישראל', 'אריה רותם'],
      renderedBody: 'שלום ישראל, כאן המשרד של אריה רותם.',
    });
    const intro = fixedMessage('intro', client, accountant, sender, template({ purpose: 'intro', variable_count: 3, body: '{{1}} {{2}} {{3}}' }), 2025);
    assert.deepEqual(intro.send && intro.variables, ['ישראל', 'אריה רותם', '2025']);
  });

  it('says what is missing', () => {
    const why = (...args: Parameters<typeof fixedMessage>): string => {
      const m = fixedMessage(...args);
      return m.send ? assert.fail('expected a reason') : m.reason;
    };
    assert.match(why('reminder', client, accountant, sender, null, 2025), /annual_report_update/);
    assert.match(why('intro', client, accountant, sender, null, 2025), /annual_report_intro/);
    assert.match(why('reminder', { ...client, name: '' }, accountant, sender, template({}), 2025), /שם הלקוח/);
    assert.match(why('reminder', client, accountant, null, template({}), 2025), /מספר WhatsApp/);
    assert.match(why('reminder', { ...client, wa_enabled: false }, accountant, sender, template({}), 2025), /לא מחובר/);
    assert.match(why('reminder', client, accountant, sender, template({ variable_count: 3 }), 2025), /3 ערכים/);
  });
});

describe('planAfterDelivery', () => {
  const run = async (followUps: 'planner' | { everyDays: number }, trigger: PlanTrigger | null, over: { queued?: Date; fails?: boolean } = {}) => {
    const calls: string[] = [];
    await planAfterDelivery('c1', trigger, {
      followUps,
      requestReplanAfterSend: async () => void calls.push('requestReplanAfterSend'),
      queuedReplanUntil: async () => over.queued ?? null,
      clearNextReminder: async () => void calls.push('clearNextReminder'),
      planNow: async () => {
        calls.push('planNow');
        if (over.fails) throw new Error('no template');
      },
    });
    return calls;
  };

  it('the capital declaration still waits for its planner run', async () => {
    assert.deepEqual(await run('planner', 'client_message'), ['requestReplanAfterSend']);
  });

  it('the annual report schedules the reminder at once; a delivered reminder uses up the set time', async () => {
    assert.deepEqual(await run({ everyDays: 7 }, 'client_message'), ['planNow']);
    assert.deepEqual(await run({ everyDays: 7 }, 'weekly_reminder'), ['clearNextReminder', 'planNow']);
  });

  it('a queued client turn is left to plan', async () => {
    assert.deepEqual(await run({ everyDays: 7 }, 'client_message', { queued: new Date() }), []);
  });

  it('a failed reminder does not fail the send', async () => {
    assert.deepEqual(await run({ everyDays: 7 }, 'client_message', { fails: true }), ['planNow']);
  });
});
