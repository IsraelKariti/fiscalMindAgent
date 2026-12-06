import { forWorkHeOfClient } from '../shared/clientWork.js';
import * as users from '../../db/queries/users.js';
import { recordAudit } from '../../audit/audit.js';
import { sendEmail } from '../../resend/send.js';
import { env } from '../../config/env.js';
import { sendToAccountantWith, type AccountantEmailKind } from './notifyAccountantCore.js';
import { teamQuestionEmail, teamQuestionReminderEmail } from './teamQuestions.js';
import type { ClientRow, TeamQuestionRow } from '../../db/types.js';

/**
 * Notifications from the platform to the accountant, sent from a no-reply
 * address on the verified sending domain (no mailbox needs to exist — Resend
 * authorizes the whole domain) to their login address. The record of each one
 * is the client's trace, see notifyAccountantCore.ts. Callers fire and forget.
 */
export function sendToAccountant(client: ClientRow, kind: AccountantEmailKind, subject: string, body: string, to?: { email: string }): Promise<void> {
  return sendToAccountantWith(
    client,
    kind,
    subject,
    body,
    {
      from: `FiscalMind <no-reply@${env.AGENT_EMAIL_DOMAIN}>`,
      getUser: users.getById,
      sendEmail,
      recordAudit,
    },
    to,
  );
}

/**
 * The agent asked the client's team member a question (openspec
 * `team-questions`): one email to the addressee stored on the question row
 * (a staff member or the accountant), recorded on the trace like the others.
 */
export async function sendTeamQuestionEmail(client: ClientRow, question: TeamQuestionRow): Promise<void> {
  const { subject, body } = teamQuestionEmail(client);
  await sendToAccountant(client, 'team_question', subject, body, { email: question.to_email });
}

/**
 * The addressee has not answered the agent's question (openspec
 * `wait-for-team-answer`): one reminder to the address the question went to,
 * recorded on the trace with its own kind.
 */
export async function sendTeamQuestionReminderEmail(client: ClientRow, question: TeamQuestionRow, daysWaiting: number): Promise<void> {
  const { subject, body } = teamQuestionReminderEmail(client, daysWaiting);
  await sendToAccountant(client, 'team_question_reminder', subject, body, { email: question.to_email });
}

export async function sendGoalCompleteEmail(client: ClientRow): Promise<void> {
  const subject = `כל המסמכים של ${client.name} התקבלו`;
  const body = [
    'שלום,',
    '',
    `חדשות טובות — כל המסמכים הנדרשים מהלקוח ${client.name} התקבלו, ואיסוף המסמכים הושלם.`,
    'הסוכן סיים את הטיפול בלקוח ולא יישלחו עוד תזכורות.',
    '',
    `לצפייה בתיק הלקוח: ${env.APP_BASE_URL}`,
  ].join('\n');
  await sendToAccountant(client, 'goal_complete', subject, body);
}

/** "The client says they delivered these outside email — please confirm" (documents just moved to 'claimed'). */
export async function sendClaimedDocumentsEmail(client: ClientRow, claimedDocNames: string[]): Promise<void> {
  const claimed = claimedDocNames.map((name) => `• ${name}`).join('\n');
  const subject = `הלקוח ${client.name} מסר שסיפק מסמכים שלא במייל — נדרש אישורך`;
  const body = [
    'שלום,',
    '',
    `הלקוח ${client.name} מסר שסיפק את המסמכים הבאים שלא דרך המייל (למשל בפקס או פיזית במשרד):`,
    claimed || '• (ללא פירוט)',
    '',
    'המסמכים סומנו כ"ממתינים לאישור" ולא ייחשבו כנאספו עד שתאשר את קבלתם בתיק הלקוח.',
    'אם המסמכים אכן התקבלו — סמן אותם כנאספו בתיק הלקוח; אחרת הסוכן ימשיך לעקוב.',
    '',
    `לצפייה בתיק הלקוח: ${env.APP_BASE_URL}`,
  ].join('\n');
  await sendToAccountant(client, 'claimed_documents', subject, body);
}

/**
 * A received document could not be auto-verified (3 failed attempts, an
 * unverifiable file type, or suspected injected content) — the one point the
 * pipeline hands a document to a human. Sent once per dead end.
 */
export async function sendVerificationProblemEmail(
  client: ClientRow,
  docName: string,
  reasons: string[],
): Promise<void> {
  const reasonLines = reasons.map((r) => `• ${r}`).join('\n');
  const subject = `מסמך של ${client.name} לא עבר אימות אוטומטי — נדרשת בדיקתך`;
  const body = [
    'שלום,',
    '',
    `המסמך "${docName}" שהתקבל מהלקוח ${client.name} לא עבר את האימות האוטומטי:`,
    reasonLines || '• (ללא פירוט)',
    '',
    'הסוכן הפסיק לבקש את המסמך הזה מהלקוח. אנא בדוק את הקובץ בתיק הלקוח —',
    'אם הוא תקין אשר אותו ידנית; אחרת בקש מהלקוח מסמך מתוקן או טפל בכך ישירות.',
    '',
    `לצפייה בתיק הלקוח: ${env.APP_BASE_URL}`,
  ].join('\n');
  await sendToAccountant(client, 'verification_problem', subject, body);
}

export async function sendOverdueEmail(client: ClientRow, missingDocNames: string[]): Promise<void> {
  const dueDate = typeof client.agent_fields['due_date'] === 'string' ? (client.agent_fields['due_date'] as string) : '';
  const missing = missingDocNames.map((name) => `• ${name}`).join('\n');
  const subject = `תאריך היעד של ${client.name} עבר — הסוכן הפסיק לשלוח תזכורות`;
  const body = [
    'שלום,',
    '',
    `תאריך היעד לאיסוף המסמכים מהלקוח ${client.name} (${dueDate}) עבר, ועדיין חסרים המסמכים הבאים:`,
    missing || '• (לא הוגדרו מסמכים)',
    '',
    'הסוכן הפסיק לשלוח תזכורות והלקוח הועבר לטיפולך.',
    'כדי שהסוכן ימשיך לעקוב אפשר לחדש את הפעילות מתוך תיק הלקוח, או לעדכן את תאריך היעד.',
    '',
    `לצפייה בתיק הלקוח: ${env.APP_BASE_URL}`,
  ].join('\n');
  await sendToAccountant(client, 'overdue', subject, body);
}

/**
 * The client declined the WhatsApp collection (openspec `client-decline`):
 * they will hand the documents to the office themselves. Sent once per decline.
 */
export async function sendDeclinedEmail(client: ClientRow, missingDocNames: string[]): Promise<void> {
  const missing = missingDocNames.map((name) => `• ${name}`).join('\n');
  const forWorkHe = await forWorkHeOfClient(client);
  const subject = `הלקוח ${client.name} סירב לאיסוף בוואטסאפ — יעביר את המסמכים למשרד בעצמו`;
  const body = [
    'שלום,',
    '',
    `הלקוח ${client.name} הודיע שאינו מעוניין לאסוף את המסמכים ${forWorkHe} בוואטסאפ, ושיעביר אותם למשרד בעצמו.`,
    'המסמכים שעדיין חסרים:',
    missing || '• (לא הוגדרו מסמכים)',
    '',
    'הסוכן הפסיק לשלוח הודעות והלקוח הועבר לטיפולך.',
    'אם הלקוח יתחרט, אפשר לחדש את הפעילות מתוך תיק הלקוח והסוכן ימשיך לעקוב.',
    '',
    `לצפייה בתיק הלקוח: ${env.APP_BASE_URL}`,
  ].join('\n');
  await sendToAccountant(client, 'declined', subject, body);
}
