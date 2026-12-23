import { z } from 'zod';
import { judgeReminderTool } from '../../declarationOfCapital/decisionJudge.js';
import { toAction, type StandaloneTool } from './types.js';

/**
 * The three reminder tools (openspec `weekly-reminder`), judged by the rules
 * of weeklyReminder.ts. Code writes every reminder: the agent gives a time and
 * an internal reason, never a text. None of them ends the run.
 */
const check: StandaloneTool['check'] = (call, view) => toAction(judgeReminderTool(call, view.ctx, view.state), (step) => ({ kind: 'reminder', step }));

export const createFutureReminder: StandaloneTool = {
  name: 'create_future_reminder',
  doesHe: 'יוצר תזכורת עתידית אחת ללקוח בזמן שנקבע. המערכת שולחת אז את נוסח התזכורת הקבוע.',
  sharedName: 'create_future_reminder',
  endsRun: false,
  description:
    'Create the one future reminder of this client: the system sends its fixed, general reminder text at that time if the collection is still open. Only for a specific reason from the conversation: the client asked to be reminded at a time, or said when a document will be ready. It replaces the future reminder that waits now, and no weekly reminder goes out until it is sent. It does not end the run: call it before the message, which confirms the date to a client who asked.',
  params: z
    .object({
      when: z
        .string()
        .describe('"YYYY-MM-DD" copied from the calendar, or "YYYY-MM-DD HH:MM" in the accountant\'s timezone only when the client named an hour. Not later than the collection due date.'),
      reason: z.string().describe('One short sentence in Hebrew: why at that time. Internal: the client never sees it; you see it in later runs.'),
    })
    .strict(),
  check,
};

export const removeFutureReminder: StandaloneTool = {
  name: 'remove_future_reminder',
  doesHe: 'מוחק את התזכורת העתידית שממתינה, כשהיא כבר לא נחוצה. התזכורת השבועית חוזרת לפעול.',
  sharedName: 'remove_future_reminder',
  endsRun: false,
  description:
    'Remove the future reminder shown in the FUTURE REMINDER section, when it is no longer relevant: what it was for is settled, or the client no longer wants it. The weekly reminder applies again. To change its time, call create_future_reminder instead. It does not end the run.',
  params: z.object({ reason: z.string().describe('One short sentence in Hebrew: why it is no longer relevant.') }).strict(),
  check,
};

export const stopWeeklyReminders: StandaloneTool = {
  name: 'stop_weekly_reminders',
  doesHe: 'עוצר את התזכורות השבועיות כשהדבר היחיד שנשאר פתוח הוא שאלה למשרד.',
  sharedName: 'stop_weekly_reminders',
  endsRun: false,
  description:
    'Stop the weekly reminders while a question to the office is open (one asked in this run included) and it is the ONLY thing left in the collection: nothing waits for the client. They start again by themselves at your next run or when the question is closed, so call it again in a later run while this is still true. It does not end the run and does not touch a future reminder.',
  params: z.object({ reason: z.string().describe('One short sentence in Hebrew: what you are waiting for. The accountant sees it.') }).strict(),
  check,
};
