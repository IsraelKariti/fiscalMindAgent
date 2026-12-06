import { env } from '../../config/env.js';
import { readTaxAdvisor } from './taxAdvisor.js';
import { isBlockedDay } from '../shared/sendAtGuard.js';
import type { ClientRow, TeamQuestionRow, UserRow } from '../../db/types.js';

/**
 * Questions the agent asks the client's team member (openspec
 * `team-questions`): who a question goes to, the email that tells them, and
 * the reminder of a question nobody answered (openspec `wait-for-team-answer`).
 * Pure; the row insert, the step and the send live in plan.ts.
 */

export interface TeamQuestionAddressee {
  email: string;
  name: string;
  match: 'accountant' | 'staff';
}

/** The accountant's display name as the agent and the emails show it (same chain as closingMessage.ts). */
export function accountantName(accountant: Pick<UserRow, 'email' | 'name' | 'hebrew_name'> | null): string {
  return accountant?.hebrew_name?.trim() || accountant?.name?.trim() || accountant?.email || 'רואה החשבון';
}

/**
 * Who answers for this client: the stored tax advisor when matched to the
 * accountant or to a staff entry (and carrying an email), otherwise the
 * accountant. Null only when the client has no owner with an email at all.
 */
export function teamQuestionAddressee(
  client: Pick<ClientRow, 'agent_fields'>,
  accountant: Pick<UserRow, 'email' | 'name' | 'hebrew_name'> | null,
): TeamQuestionAddressee | null {
  const advisor = readTaxAdvisor(client.agent_fields);
  if (advisor && advisor.match !== 'none' && advisor.email) {
    return { email: advisor.email, name: advisor.name, match: advisor.match };
  }
  if (!accountant?.email) return null;
  return { email: accountant.email, name: accountantName(accountant), match: 'accountant' };
}

/**
 * The subject and body of the email that tells the team member a question
 * waits in the app. Generic on purpose: it carries neither the question nor
 * the reason, so nobody answers by replying to the no-reply address — the
 * answer is typed in the questions tab (openspec `team-questions`).
 */
export function teamQuestionEmail(client: Pick<ClientRow, 'name'>, forWorkHe: string = 'להצהרת ההון'): { subject: string; body: string } {
  const subject = `הסוכן מבקש את עזרתך לגבי הלקוח ${client.name}`;
  const body = [
    'שלום,',
    '',
    `במהלך איסוף המסמכים ${forWorkHe} של הלקוח ${client.name} עלתה שאלה שהסוכן אינו יכול לענות עליה בעצמו.`,
    'השאלה ותיבת התשובה נמצאות בלשונית "שאלות" בתיק הלקוח באפליקציה.',
    'הסוכן אמר ללקוח שיבדוק מול המשרד ויחזור אליו. עד שתענו, הסוכן לא יענה בעצמו בנושא הזה.',
    'אם כבר דיברתם עם הלקוח בעצמכם — סמנו זאת באותו מקום, והסוכן ימשיך באיסוף.',
    '',
    'שימו לב: תשובה למייל הזה לא נקראת. עונים רק באפליקציה.',
    '',
    `לתיק הלקוח: ${env.APP_BASE_URL}`,
  ].join('\n');
  return { subject, body };
}

const DAY_MS = 86_400_000;

/** The calendar date of `at` in `timeZone`, encoded as UTC midnight (the form `isBlockedDay` reads). */
function localDayUtcMs(at: Date, timeZone: string): number {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone }).format(at).split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

/** How many business days are needed between a question (or its last reminder) and the next reminder. */
export const TEAM_QUESTION_REMINDER_BUSINESS_DAYS = 2;

/**
 * Whether an open question is due for a reminder to its addressee (openspec
 * `wait-for-team-answer`): at least two business days lie after the local
 * date it was asked (or last reminded), up to and including today. Fridays,
 * Saturdays, chagim and erev chag do not count. Asked on Wednesday → Thursday
 * is 1, Sunday is 2 → due on Sunday.
 */
export function teamQuestionReminderDue(
  question: Pick<TeamQuestionRow, 'asked_at' | 'reminded_at' | 'closed_at'>,
  now: Date,
  timeZone: string,
  isBlocked: (dayUtcMs: number) => boolean = isBlockedDay,
): boolean {
  if (question.closed_at) return false;
  const from = localDayUtcMs(question.reminded_at ?? question.asked_at, timeZone);
  const today = localDayUtcMs(now, timeZone);
  let businessDays = 0;
  for (let day = from + DAY_MS; day <= today; day += DAY_MS) {
    if (!isBlocked(day)) businessDays += 1;
    if (businessDays >= TEAM_QUESTION_REMINDER_BUSINESS_DAYS) return true;
  }
  return false;
}

/** Whole calendar days since the question was asked, in the accountant's timezone. */
export function teamQuestionDaysWaiting(question: Pick<TeamQuestionRow, 'asked_at'>, now: Date, timeZone: string): number {
  return Math.max(0, Math.round((localDayUtcMs(now, timeZone) - localDayUtcMs(question.asked_at, timeZone)) / DAY_MS));
}

/**
 * The reminder email of an unanswered question. Generic like the first email:
 * neither the question nor the reason, so nobody answers by replying.
 */
export function teamQuestionReminderEmail(client: Pick<ClientRow, 'name'>, daysWaiting: number): { subject: string; body: string } {
  const waited = daysWaiting === 1 ? 'יום אחד' : `${daysWaiting} ימים`;
  const subject = `תזכורת: הסוכן עדיין ממתין לתשובתך לגבי הלקוח ${client.name}`;
  const body = [
    'שלום,',
    '',
    `זו תזכורת: השאלה שהסוכן שאל לגבי הלקוח ${client.name} ממתינה לתשובה כבר ${waited}.`,
    'השאלה ותיבת התשובה נמצאות בלשונית "שאלות" בתיק הלקוח באפליקציה.',
    'עד שתענו, הסוכן לא כותב ללקוח בנושא הזה.',
    'אם כבר דיברתם עם הלקוח בעצמכם — סמנו זאת באותו מקום, והסוכן ימשיך באיסוף.',
    '',
    'שימו לב: תשובה למייל הזה לא נקראת. עונים רק באפליקציה.',
    '',
    `לתיק הלקוח: ${env.APP_BASE_URL}`,
  ].join('\n');
  return { subject, body };
}
