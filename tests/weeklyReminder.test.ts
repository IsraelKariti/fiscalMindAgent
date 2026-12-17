import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freshRunState, judgeReminderTool, judgeRun, type JudgedRun } from '../src/agents/declarationOfCapital/decisionJudge.js';
import type { DecisionContext } from '../src/agents/declarationOfCapital/decisionSchema.js';
import { endingCorrectionNote, type ToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';
import { ANNUAL_REPORT_TOOLS } from '../src/agents/annualReport/tools/index.js';
import { play, startTestRun } from './annualRunHelper.js';
import {
  answerSendAt,
  fixedMessage,
  fixedMessageTemplate,
  judgeCreateReminder,
  judgeRemoveReminder,
  judgeStopReminders,
  nextStep,
  reminderTime,
  waitingReminder,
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

  // openspec `questionnaire-conversation`: a tap is answered by code, with the next question.
  it('a tap with nothing sent after it brings the next question, while the window is open', () => {
    const later = il('2027-01-12 09:00');
    assert.equal(nextStep('resume', state({ lastTapAt: later, questionDue: true })), 'question');
    assert.equal(nextStep('resume', state({ lastTapAt: later, questionDue: false })), 'reminder');
    assert.equal(nextStep('resume', state({ lastTapAt: later, questionDue: true, lastInboundAt: later })), 'answer');
    // The question left: the week starts.
    assert.equal(nextStep('agent_message_sent', state({ lastTapAt: il('2027-01-11 10:00'), questionDue: true })), 'reminder');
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

const rules: FixedReminderRules = { now: MONDAY, timeZone: TZ, dueDate: '2027-04-30', next: null };
const refusalOf = (result: { ok: true } | { ok: false; refusal: string }): string => (result.ok ? assert.fail('expected a refusal') : result.refusal);

describe('create_future_reminder', () => {
  const create = (when: string, over: Partial<FixedReminderRules> = {}, reason = 'הלקוח ביקש') => judgeCreateReminder({ when, reason }, { ...rules, ...over });
  const at = (when: string): Date => {
    const j = create(when);
    return j.ok ? j.value.at : assert.fail(j.refusal);
  };

  it('a date takes the hour of the call; a named hour stays, also in the evening', () => {
    assert.deepEqual(at('2027-01-14'), il('2027-01-14 11:00'));
    assert.deepEqual(at('2027-01-25'), il('2027-01-25 11:00'));
    assert.deepEqual(at('2027-01-11 20:00'), il('2027-01-11 20:00'));
    // A Saturday date with no hour moves to Sunday morning.
    assert.deepEqual(at('2027-01-16'), il('2027-01-17 09:00'));
  });

  it('refuses a past time, the same day with no hour, a bad value, an empty reason and a time after the due date', () => {
    assert.match(refusalOf(create('2027-01-10')), /not in the future/);
    assert.match(refusalOf(create('2027-01-11')), /add the hour/);
    for (const bad of ['', 'in two weeks', '2027-02-30', '2027-01-14 25:00']) assert.match(refusalOf(create(bad)), /is not valid/, bad);
    assert.match(refusalOf(create('2027-01-14', {}, ' ')), /the reason is empty/);
    assert.match(refusalOf(create('2027-03-11', { dueDate: '2027-02-11' })), /later than the collection due date 2027-02-11/);
    assert.equal(create('2027-03-11', { dueDate: null }).ok, true);
  });
});

describe('remove_future_reminder and stop_weekly_reminders', () => {
  const next = { at: il('2027-02-01 11:00'), reason: 'הלקוח ביקש' };

  it('remove needs a waiting reminder and a reason', () => {
    assert.match(refusalOf(judgeRemoveReminder({ reason: 'x' }, rules)), /no future reminder waits/);
    assert.match(refusalOf(judgeRemoveReminder({ reason: '' }, { ...rules, next })), /the reason is empty/);
    assert.deepEqual(judgeRemoveReminder({ reason: 'המסמך הגיע' }, { ...rules, next }), { ok: true, value: { reason: 'המסמך הגיע' } });
  });

  it('stop needs an open office question and a reason', () => {
    assert.match(refusalOf(judgeStopReminders({ reason: 'x' }, false)), /no question to the office is open/);
    assert.match(refusalOf(judgeStopReminders({ reason: '' }, true)), /the reason is empty/);
    assert.deepEqual(judgeStopReminders({ reason: 'ממתין למשרד' }, true), { ok: true, value: { reason: 'ממתין למשרד' } });
  });

  it('a reminder whose time has passed no longer waits', () => {
    const row = { next_reminder_at: next.at, next_reminder_reason: next.reason };
    assert.deepEqual(waitingReminder(row, MONDAY), next);
    assert.equal(waitingReminder(row, il('2027-02-01 11:00')), null);
    assert.equal(waitingReminder({ next_reminder_at: null, next_reminder_reason: null }, MONDAY), null);
  });
});

describe('a run of a type with fixed reminders', () => {
  const ctx: DecisionContext = { windowOpen: true, templates: [], tools: ANNUAL_REPORT_TOOLS, fixedReminders: rules };
  const next = { at: il('2027-02-01 11:00'), reason: 'הלקוח ביקש' };
  const waiting: DecisionContext = { ...ctx, fixedReminders: { ...rules, next } };
  const text = (over: Record<string, unknown> = {}): ToolCall => ({ name: 'send_free_text_whatsapp_message_to_client', args: { text: 'תודה, קיבלתי', reasoning: 'r', ...over } });
  const wait: ToolCall = { name: 'end_run_without_sending_a_message', args: { reason: 'הלקוח רק אמר תודה' } };
  const ask: ToolCall = { name: 'ask_office_team_a_question', args: { question: 'האם צריך אישור?', why: 'מקרה חריג', evidence_message_id: '' } };
  const create = (when: string): ToolCall => ({ name: 'create_future_reminder', args: { when, reason: 'הלקוח ביקש תזכורת בעוד שבועיים' } });
  const remove: ToolCall = { name: 'remove_future_reminder', args: { reason: 'המסמך הגיע' } };
  const stop: ToolCall = { name: 'stop_weekly_reminders', args: { reason: 'ממתין לתשובת המשרד' } };

  /** Plays the steps of a run; `failed` = every refusal, corrected or not. */
  const runOf = async (over: DecisionContext, ...steps: ToolCall[][]): Promise<JudgedRun & { failed: string[] }> => {
    const run = startTestRun({ ctx: over });
    const results = await play(run, ...steps);
    return { ...run.outcome(), failed: results.flat().filter((r) => r.startsWith('refused: ')) };
  };

  it('a reminder is created in the step before the answer, which leaves at once', async () => {
    const run = await runOf(ctx, [create('2027-01-25')], [text()]);
    assert.deepEqual(run.failed, []);
    assert.equal(run.ending, 'message');
    assert.equal(run.message?.sendAt, 'asap');
    assert.deepEqual(run.futureReminder, { at: il('2027-01-25 11:00'), reason: 'הלקוח ביקש תזכורת בעוד שבועיים' });
    assert.equal(run.weeklyStopped, null);
  });

  it('the endings take no send time and no reminder field', async () => {
    for (const extra of [{ send_at: 'asap' }, { next_reminder: '' }, { only_office_question_left: false }]) {
      assert.equal((await runOf(ctx, [text(extra)])).failed.length, 1, JSON.stringify(extra));
    }
  });

  it('a waiting reminder stays with no call, is replaced by a new one, and is removed once', async () => {
    assert.deepEqual((await runOf(waiting, [wait])).futureReminder, next);
    assert.deepEqual((await runOf(waiting, [create('2027-01-25')], [text()])).futureReminder?.at, il('2027-01-25 11:00'));
    const removed = await runOf(waiting, [remove, remove], [text()]);
    assert.equal(removed.futureReminder, null);
    assert.equal(removed.ending, 'message');
    assert.match(removed.failed[0]!, /no future reminder waits/);
  });

  it('no reminder tool stands in the way of a run with no message', async () => {
    const run = await runOf(ctx, [create('2027-01-25')], [wait]);
    assert.deepEqual(run.failed, []);
    assert.equal(run.ending, 'wait');
  });

  it('the stop: accepted in the run that asked and while a question is open; refused otherwise, and the run goes on', async () => {
    assert.equal((await runOf(ctx, [stop, ask], [text()])).weeklyStopped, 'ממתין לתשובת המשרד');
    const open = { ...waiting, openTeamQuestion: { askedAt: MONDAY, question: 'x' } as never };
    const stopped = await runOf(open, [stop], [wait]);
    assert.equal(stopped.weeklyStopped, 'ממתין לתשובת המשרד');
    // A stop leaves the future reminder alone.
    assert.deepEqual(stopped.futureReminder, next);
    const refused = await runOf(ctx, [stop], [text()]);
    assert.equal(refused.weeklyStopped, null);
    assert.equal(refused.ending, 'message');
    assert.match(refused.failed[0]!, /no question to the office is open/);
  });

  it('nothing runs after the ending, and a type without fixed reminders has no such tool', () => {
    const call = { name: 'create_future_reminder' as const, args: { when: '2027-01-25', reason: 'x' } };
    assert.match(refusalOf(judgeReminderTool(call, ctx, { ...freshRunState(), endedBy: 'wait' })), /already ended/);
    assert.equal(judgeRun([create('2027-01-25')], { windowOpen: true, templates: [] }).refusals.length, 1);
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

  it('fills the first name and the office; the intro adds the tax year, twice', () => {
    assert.deepEqual(fixedMessage('reminder', client, accountant, sender, template({}), 2025), {
      send: true,
      contentSid: 'HX1',
      variables: ['ישראל', 'אריה רותם'],
      renderedBody: 'שלום ישראל, כאן המשרד של אריה רותם.',
    });
    const intro = fixedMessage('intro', client, accountant, sender, template({ purpose: 'intro', variable_count: 4, body: '{{1}} {{2}} {{3}} {{4}}' }), 2025);
    assert.deepEqual(intro.send && intro.variables, ['ישראל', 'אריה רותם', '2025', '2025']);
  });

  it('the seeded intro template takes exactly the values the code fills', () => {
    const sql = readFileSync(new URL('../migrations/105_seed_annual_report_intro_template.sql', import.meta.url), 'utf8');
    const [, body, count] = sql.match(/\$txt\$([\s\S]*?)\$txt\$,\s*(\d+),/)!;
    const intro = fixedMessage('intro', client, accountant, sender, template({ purpose: 'intro', variable_count: Number(count), body: body! }), 2025);
    assert.ok(intro.send);
    assert.match(intro.renderedBody, /^שלום ישראל, כאן הסוכן הדיגיטלי של משרד אריה רותם\. .*לשנת 2025\.\n/);
    assert.match(intro.renderedBody, /לשנת המס 2025\./);
    assert.doesNotMatch(intro.renderedBody, /\{\{/);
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
