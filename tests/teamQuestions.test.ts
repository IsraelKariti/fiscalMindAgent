import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  accountantName,
  teamQuestionAddressee,
  teamQuestionDaysWaiting,
  teamQuestionEmail,
  teamQuestionReminderDue,
  teamQuestionReminderEmail,
} from '../src/agents/declarationOfCapital/teamQuestions.js';

// openspec `team-questions`: a question goes to the client's stored tax
// advisor when matched (accountant or staff); otherwise to the accountant.

const accountant = { email: 'office@example.com', name: 'Office Ltd', hebrew_name: 'משרד רו"ח כהן' };
const advisor = (over: Record<string, unknown>) => ({ agent_fields: { tax_advisor: { name: 'דנה לוי', email: 'Dana@Office.co.il', monday_user_id: '7', match: 'staff', ...over } } });

describe('teamQuestionAddressee', () => {
  it('a staff-matched advisor is the addressee, with the stored email as is', () => {
    assert.deepEqual(teamQuestionAddressee(advisor({}), accountant), { email: 'Dana@Office.co.il', name: 'דנה לוי', match: 'staff' });
  });

  it('an advisor matched to the accountant is the addressee as the accountant', () => {
    assert.deepEqual(teamQuestionAddressee(advisor({ match: 'accountant', email: 'office@example.com' }), accountant), {
      email: 'office@example.com',
      name: 'דנה לוי',
      match: 'accountant',
    });
  });

  it('an unmatched advisor, or one without an email, falls back to the accountant', () => {
    assert.deepEqual(teamQuestionAddressee(advisor({ match: 'none' }), accountant), { email: 'office@example.com', name: 'משרד רו"ח כהן', match: 'accountant' });
    assert.deepEqual(teamQuestionAddressee(advisor({ email: null }), accountant), { email: 'office@example.com', name: 'משרד רו"ח כהן', match: 'accountant' });
  });

  it('no advisor at all → the accountant; no accountant either → null', () => {
    assert.equal(teamQuestionAddressee({ agent_fields: {} }, accountant)?.email, 'office@example.com');
    assert.equal(teamQuestionAddressee({ agent_fields: {} }, null), null);
  });

  it('the accountant name prefers the Hebrew name, then the Google name, then the email', () => {
    assert.equal(accountantName(accountant), 'משרד רו"ח כהן');
    assert.equal(accountantName({ ...accountant, hebrew_name: null }), 'Office Ltd');
    assert.equal(accountantName({ email: 'x@y.z', name: null, hebrew_name: null }), 'x@y.z');
  });
});

describe('teamQuestionEmail', () => {
  it('is generic: names the client, points to the questions tab and the app, says a reply is not read, carries no question text', () => {
    const { subject, body } = teamQuestionEmail({ name: 'יוסי כהן' });
    assert.ok(subject.includes('יוסי כהן'), subject);
    assert.ok(body.includes('יוסי כהן'), body);
    assert.ok(body.includes('לשונית "שאלות"'), body);
    assert.ok(body.includes('תשובה למייל הזה לא נקראת'), body);
    assert.ok(/לתיק הלקוח: https?:\/\//.test(body), body);
    assert.ok(!body.includes('למה הסוכן שואל'), body);
    assert.equal(teamQuestionEmail.length, 1, 'the email takes no question: it must never carry its text or reason');
  });
});

// openspec `wait-for-team-answer`: an unanswered question is reminded every two business days.
describe('teamQuestionReminderDue', () => {
  const TZ = 'Asia/Jerusalem';
  const at = (iso: string) => new Date(iso);
  const q = (asked: string, reminded: string | null = null, closed: string | null = null) => ({
    asked_at: at(asked),
    reminded_at: reminded ? at(reminded) : null,
    closed_at: closed ? at(closed) : null,
  });

  it('asked on Wednesday: not due on Thursday, due on Sunday (Friday and Saturday do not count)', () => {
    const wed = q('2026-11-25T09:41:00.000Z');
    assert.equal(teamQuestionReminderDue(wed, at('2026-11-26T07:00:00.000Z'), TZ), false);
    assert.equal(teamQuestionReminderDue(wed, at('2026-11-29T07:00:00.000Z'), TZ), true);
  });

  it('asked on Thursday: not due on Sunday, due on Monday', () => {
    const thu = q('2026-11-26T09:00:00.000Z');
    assert.equal(teamQuestionReminderDue(thu, at('2026-11-29T07:00:00.000Z'), TZ), false);
    assert.equal(teamQuestionReminderDue(thu, at('2026-11-30T07:00:00.000Z'), TZ), true);
  });

  it('a holiday in between does not count', () => {
    const mon = q('2026-11-16T09:00:00.000Z');
    const tuesdayIsChag = (dayUtcMs: number) => dayUtcMs === Date.UTC(2026, 10, 17);
    assert.equal(teamQuestionReminderDue(mon, at('2026-11-18T07:00:00.000Z'), TZ, tuesdayIsChag), false);
    assert.equal(teamQuestionReminderDue(mon, at('2026-11-19T07:00:00.000Z'), TZ, tuesdayIsChag), true);
  });

  it('a second reminder counts from the first one', () => {
    const reminded = q('2026-11-25T09:00:00.000Z', '2026-11-29T07:00:05.000Z');
    assert.equal(teamQuestionReminderDue(reminded, at('2026-11-30T07:00:00.000Z'), TZ), false);
    assert.equal(teamQuestionReminderDue(reminded, at('2026-12-01T07:00:00.000Z'), TZ), true);
  });

  it('a closed question is never due', () => {
    assert.equal(teamQuestionReminderDue(q('2026-11-25T09:00:00.000Z', null, '2026-11-26T10:00:00.000Z'), at('2026-11-29T07:00:00.000Z'), TZ), false);
  });

  it('counts the days waited in the local calendar', () => {
    assert.equal(teamQuestionDaysWaiting({ asked_at: at('2026-11-25T09:41:00.000Z') }, at('2026-11-29T07:00:00.000Z'), TZ), 4);
  });
});

describe('teamQuestionReminderEmail', () => {
  it('is generic: a reminder that names the client and the days waited, points to the questions tab, carries no question text', () => {
    const { subject, body } = teamQuestionReminderEmail({ name: 'יוסי כהן' }, 4);
    assert.ok(subject.startsWith('תזכורת'), subject);
    assert.ok(subject.includes('יוסי כהן'), subject);
    assert.ok(body.includes('4 ימים'), body);
    assert.ok(body.includes('לשונית "שאלות"'), body);
    assert.ok(body.includes('הסוכן לא כותב ללקוח בנושא הזה'), body);
    assert.ok(body.includes('תשובה למייל הזה לא נקראת'), body);
    assert.ok(/לתיק הלקוח: https?:\/\//.test(body), body);
    assert.equal(teamQuestionReminderEmail.length, 2, 'the reminder takes no question: it must never carry its text or reason');
  });
});
