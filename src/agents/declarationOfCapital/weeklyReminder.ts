import type { ClientRow, PlanTrigger, UserRow, WaTemplateRow } from '../../db/types.js';
import { addLocalDays, ASAP_SEND_AT, localMinuteLabel, nextBusinessMoment } from '../shared/sendAtGuard.js';
import { isWallClockDateTime, zonedTimeToUtc } from '../../util/time.js';
import { accountantDisplayName, clientFirstName } from './closingMessage.js';
import { renderTemplateBody } from './handoffNotice.js';

/**
 * The fixed messages of an agent type whose follow-ups are not written by the
 * planner (openspec `weekly-reminder`, `CollectorProfile.followUps`): the
 * intro at first contact and the weekly reminder of a silent client, both
 * approved templates filled by code. This file holds the pure rules — who
 * writes the next message, when it leaves and what it says. The database
 * wiring is weeklyReminderSend.ts (kept apart so tests load no Redis or Postgres).
 */

/** What comes next for a client: the planner answers, or code sends one of the two fixed messages. */
export type NextStep = 'answer' | 'intro' | 'reminder';

/** What the conversation looks like now, as `nextStep` reads it. */
export interface ReminderState {
  /** The client's last message. */
  lastInboundAt: Date | null;
  /** The last message delivered to the client; null before first contact. */
  lastDeliveredAt: Date | null;
  /** The last run that ended with `wait`: the agent saw everything up to then and decided it needs no answer. */
  lastWaitAt: Date | null;
  /** When the office last closed a question. */
  questionClosedAt: Date | null;
  /** When the newest file check result the client has not heard was written. */
  fileResultAt: Date | null;
  /** When the newest planner message that never reached the client was written (redrafted, discarded, or not sent): what it answered still waits. */
  undeliveredAnswerAt: Date | null;
  /** The last planner answer failed or is held by a provider outage, so whatever it answers still waits. */
  answerOwed: boolean;
}

/** The triggers that name something to answer. Every other trigger looks at the state. */
const ANSWER_TRIGGERS: ReadonlySet<PlanTrigger> = new Set<PlanTrigger>(['client_message', 'team_answer', 'file_verification', 'document_fetch', 'goal_reopened']);

const latest = (...dates: (Date | null)[]): Date | null =>
  dates.reduce<Date | null>((max, d) => (d && (!max || d > max) ? d : max), null);

/**
 * The junction of a type with fixed follow-ups (docs/pipeline.md): the planner
 * runs only when something waits for an answer — a message of the client, an
 * answer of the office, a file check result, or a failed answer. Otherwise
 * code sends the message the client is due.
 */
export function nextStep(trigger: PlanTrigger | null, state: ReminderState): NextStep {
  if (trigger !== null && ANSWER_TRIGGERS.has(trigger)) return 'answer';
  if (state.answerOwed) return 'answer';
  const settledAt = latest(state.lastDeliveredAt, state.lastWaitAt);
  const waits = (at: Date | null): boolean => at !== null && (settledAt === null || at > settledAt);
  if (waits(state.lastInboundAt) || waits(state.questionClosedAt) || waits(state.fileResultAt)) return 'answer';
  // Before first contact the undelivered message is the fixed intro itself.
  if (state.lastDeliveredAt === null) return 'intro';
  return waits(state.undeliveredAnswerAt) ? 'answer' : 'reminder';
}

/**
 * When the fixed reminder leaves: the time the agent set, exactly, or the
 * default number of days after the last message at the same clock time, moved
 * into working hours. A time that has passed, and a request to write now
 * (`writeNow`), mean the next moment inside working hours.
 */
export function reminderTime(input: {
  now: Date;
  /** What the days are counted from: the last delivered message, or a later `wait`. */
  from: Date;
  /** The time the agent set (clients.next_reminder_at). */
  setAt: Date | null;
  everyDays: number;
  writeNow: boolean;
  timeZone: string;
}): Date {
  const { now, from, setAt, everyDays, writeNow, timeZone } = input;
  if (writeNow) return nextBusinessMoment(now, timeZone);
  const at = setAt && setAt > from ? setAt : nextBusinessMoment(addLocalDays(from, everyDays, timeZone), timeZone);
  return at > now ? at : nextBusinessMoment(now, timeZone);
}

/**
 * When the planner's answer leaves (openspec `reply-timing`): at once, on any
 * day and at any hour, while the 24h window is open; at the next moment inside
 * working hours when it is closed. The value is a `send_at` as scheduleReply takes it.
 */
export function answerSendAt(windowOpen: boolean, now: Date, timeZone: string): string {
  if (windowOpen) return ASAP_SEND_AT;
  const at = nextBusinessMoment(now, timeZone);
  return at.getTime() === now.getTime() ? ASAP_SEND_AT : localMinuteLabel(at, timeZone);
}

/** What the planner's rules need to judge a moved reminder; its presence in the decision context says the type has fixed reminders. */
export interface FixedReminderRules {
  now: Date;
  timeZone: string;
  /** The client's collection due date ("YYYY-MM-DD"), or null. */
  dueDate: string | null;
}

/** What an accepted ending says about the next reminder. */
export interface ReminderChoice {
  /** The moved reminder, or null for the default week. */
  next: { at: Date; reason: string } | null;
  /** Only an open question to the office is left: no reminder while it is open. */
  onlyOfficeQuestionLeft: boolean;
}

/** The choice of an ending that says nothing about reminders (the goal is complete, the client declined). */
export const DEFAULT_REMINDER_CHOICE: ReminderChoice = { next: null, onlyOfficeQuestionLeft: false };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether the value names a real day and hour (2027-02-30 and 25:00 do not). */
function isRealTime(value: string): boolean {
  const iso = `${value.slice(0, 10)}T${value.length > 10 ? value.slice(11, 16) : '00:00'}`;
  const ms = Date.parse(`${iso}:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 16) === iso;
}

/**
 * Judges the three reminder parameters of an ending (openspec
 * `weekly-reminder`, "The agent may move the next reminder" and "The agent
 * holds the reminders only for an open office question"). `sentAt` is when the
 * message of this ending leaves (now, for a `wait`): a date without an hour
 * takes its clock time, and the reminder must come after it.
 */
export function judgeReminderChoice(
  args: Record<string, unknown>,
  rules: FixedReminderRules,
  opts: { sentAt: Date; questionOpen: boolean },
): { ok: true; value: ReminderChoice } | { ok: false; refusal: string } {
  const refuse = (refusal: string) => ({ ok: false as const, refusal });
  const raw = String(args.next_reminder ?? '').trim().replace('T', ' ');
  const reason = String(args.next_reminder_reason ?? '').trim();
  const onlyOfficeQuestionLeft = args.only_office_question_left === true;
  if (onlyOfficeQuestionLeft && !opts.questionOpen) {
    return refuse('only_office_question_left: no question to the office is open and none was asked in this run — set it to false; the weekly reminder goes on');
  }
  if (raw === '') return { ok: true, value: { next: null, onlyOfficeQuestionLeft } };
  if (onlyOfficeQuestionLeft) {
    return refuse('next_reminder and only_office_question_left: true do not go together — while only an office question is left no reminder is sent; leave next_reminder empty, or set only_office_question_left to false');
  }
  const dateOnly = DATE_RE.test(raw);
  if ((!dateOnly && !isWallClockDateTime(raw)) || !isRealTime(raw)) {
    return refuse(`next_reminder "${raw}" is not valid — give "YYYY-MM-DD", or "YYYY-MM-DD HH:MM" when the client named an hour, or "" for the default week`);
  }
  if (reason === '') return refuse('next_reminder_reason is empty — say in one short sentence why the reminder moves, or leave next_reminder empty for the default week');
  const { timeZone, dueDate } = rules;
  const at = dateOnly
    ? zonedTimeToUtc(`${raw} ${localMinuteLabel(opts.sentAt, timeZone).slice(11)}`, timeZone)
    : zonedTimeToUtc(raw, timeZone);
  if (at.getTime() <= Math.max(opts.sentAt.getTime(), rules.now.getTime())) {
    return refuse(`next_reminder "${raw}" is not after this run's message — give a later time${dateOnly ? ' (for later today, add the hour the client named)' : ''}, or leave it empty for the default week`);
  }
  // An hour the client named is kept as it is; a plain date moves into working hours.
  const leavesAt = dateOnly ? nextBusinessMoment(at, timeZone) : at;
  const leavesOn = localMinuteLabel(leavesAt, timeZone).slice(0, 10);
  if (dueDate !== null && leavesOn > dueDate) {
    const moved = leavesOn === raw.slice(0, 10) ? '' : ` (the next working day after it is ${leavesOn})`;
    return refuse(`next_reminder "${raw}"${moved} is later than the collection due date ${dueDate} — give a date up to ${dueDate}, or leave it empty for the default week`);
  }
  return { ok: true, value: { next: { at: leavesAt, reason: reason.slice(0, 300) }, onlyOfficeQuestionLeft } };
}

export type FixedMessageKind = 'intro' | 'reminder';

export type FixedMessage =
  | { send: true; contentSid: string; variables: string[]; renderedBody: string }
  /** `reason` is Hebrew: the workspace shows it next to the retry. */
  | { send: false; reason: string };

const KIND_HE: Record<FixedMessageKind, string> = { intro: 'הודעת הפתיחה', reminder: 'התזכורת השבועית' };

/**
 * The approved template of the fixed message: of the matching purpose and of
 * the client's own agent type. A template without an agent type belongs to
 * another text and is never picked.
 */
export function fixedMessageTemplate(all: readonly WaTemplateRow[], agentType: string, kind: FixedMessageKind): WaTemplateRow | null {
  const purpose = kind === 'intro' ? 'intro' : 'reopen';
  return all.find((t) => t.agent_type === agentType && t.purpose === purpose) ?? null;
}

/**
 * The fixed message of a client, ready to schedule, or why it cannot go out:
 * the WhatsApp channel, the template and every variable must be there (Meta
 * rejects an empty variable).
 */
export function fixedMessage(
  kind: FixedMessageKind,
  client: Pick<ClientRow, 'name' | 'wa_phone' | 'wa_enabled'>,
  accountant: Pick<UserRow, 'name' | 'email' | 'hebrew_name'> | null | undefined,
  sender: { phone_number: string } | null,
  template: Pick<WaTemplateRow, 'content_sid' | 'body' | 'variable_count'> | null,
  taxYear: number,
): FixedMessage {
  const cannot = (why: string): FixedMessage => ({ send: false, reason: `${KIND_HE[kind]} לא נשלחה: ${why}` });
  if (!client.wa_enabled || !client.wa_phone) return cannot('הלקוח לא מחובר ל-WhatsApp');
  if (!sender) return cannot('לסוכן אין מספר WhatsApp');
  if (!template) return cannot(`תבנית ה-WhatsApp ${kind === 'intro' ? 'annual_report_intro' : 'annual_report_update'} לא רשומה במערכת`);
  const first = clientFirstName(client);
  const office = accountantDisplayName(accountant);
  const variables = kind === 'intro' ? [first, office, String(taxYear)] : [first, office];
  if (!first) return cannot('חסר שם הלקוח');
  if (template.variable_count !== variables.length) return cannot(`התבנית הרשומה מצפה ל-${template.variable_count} ערכים ולא ל-${variables.length}`);
  return { send: true, contentSid: template.content_sid, variables, renderedBody: renderTemplateBody(template.body, variables) };
}
