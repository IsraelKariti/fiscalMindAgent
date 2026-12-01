import type { ClientRow, TeamQuestionRow } from '../../db/types.js';
import { isBlockedLocalDate } from '../shared/sendAtGuard.js';
import { logger } from '../../util/logger.js';
import { teamQuestionDaysWaiting, teamQuestionReminderDue } from './teamQuestions.js';

/**
 * The reminder of an unanswered team question (openspec
 * `wait-for-team-answer`): every two business days the addressee of an open
 * question gets one more email, until the question is closed. This file holds
 * the routines with their dependencies passed in; the database and email
 * wiring is teamQuestionReminderSend.ts (kept apart so tests load no Redis or
 * Postgres), like handoffNotice.ts.
 */

export type TeamQuestionReminderOutcome = { sent: true } | { sent: false; reason: string };

export interface TeamQuestionReminderDeps {
  killSwitchOn: () => Promise<boolean>;
  /** The open questions of live, pending, unpaused clients. */
  listOpen: () => Promise<TeamQuestionRow[]>;
  /** The live client row, or null when it was deleted. */
  getClient: (clientId: string) => Promise<ClientRow | null>;
  adminPaused: (client: ClientRow) => Promise<boolean>;
  claim: (questionId: string, previousRemindedAt: Date | null) => Promise<TeamQuestionRow | null>;
  release: (questionId: string, previousRemindedAt: Date | null, previousCount: number) => Promise<void>;
  send: (client: ClientRow, question: TeamQuestionRow, daysWaiting: number) => Promise<void>;
}

/** Why a client gets no reminder now, or null when it may be reminded. */
export function teamQuestionReminderBlock(client: Pick<ClientRow, 'paused' | 'goal_status'> | null): string | null {
  if (!client) return 'client deleted';
  if (client.goal_status !== 'pending') return 'goal not open';
  if (client.paused) return 'client paused';
  return null;
}

/**
 * Reminds the addressee of one due question, at most once per due date
 * (docs/pipeline.md). Skips before claiming leave no mark. The claim is a
 * conditional UPDATE: it fails when the question was closed or already
 * reminded since the listing. A failed send gives the claim back, so the next
 * business morning tries again.
 */
export async function sendTeamQuestionReminderWith(question: TeamQuestionRow, now: Date, timeZone: string, deps: TeamQuestionReminderDeps): Promise<TeamQuestionReminderOutcome> {
  const client = await deps.getClient(question.client_id);
  const block = teamQuestionReminderBlock(client);
  if (!client || block) return skipped(question, block ?? 'client deleted');
  if (await deps.adminPaused(client)) return skipped(question, 'admin paused communications');
  const claimed = await deps.claim(question.id, question.reminded_at);
  if (!claimed) return skipped(question, 'closed, or already reminded');
  try {
    await deps.send(client, claimed, teamQuestionDaysWaiting(question, now, timeZone));
  } catch (err) {
    await deps.release(question.id, question.reminded_at, question.reminder_count);
    logger.error('team question reminder failed, will retry next business morning', err, { clientId: question.client_id, questionId: question.id });
    return { sent: false, reason: 'send failed' };
  }
  logger.info('team question reminder sent', { clientId: question.client_id, questionId: question.id });
  return { sent: true };
}

function skipped(question: TeamQuestionRow, reason: string): TeamQuestionReminderOutcome {
  logger.info('team question reminder skipped', { clientId: question.client_id, questionId: question.id, reason });
  return { sent: false, reason };
}

/**
 * The 09:00 job (openspec `wait-for-team-answer`): on a business day, one
 * reminder for every open question that waited two business days since it was
 * asked or last reminded. On Friday, Saturday, a chag or an erev chag it does
 * nothing; the next allowed morning picks the question up.
 */
export async function runTeamQuestionReminderScanWith(now: Date, timeZone: string, deps: TeamQuestionReminderDeps): Promise<{ due: number; sent: number }> {
  if (await deps.killSwitchOn()) {
    logger.warn('platform kill switch on, skipping team question reminder scan');
    return { due: 0, sent: 0 };
  }
  if (isBlockedLocalDate(now, timeZone)) {
    logger.info('team question reminder scan: not a business day, nothing sent');
    return { due: 0, sent: 0 };
  }
  const due = (await deps.listOpen()).filter((q) => teamQuestionReminderDue(q, now, timeZone));
  let sent = 0;
  for (const question of due) {
    try {
      if ((await sendTeamQuestionReminderWith(question, now, timeZone, deps)).sent) sent += 1;
    } catch (err) {
      logger.error('team question reminder failed', err, { clientId: question.client_id, questionId: question.id });
    }
  }
  logger.info('team question reminder scan finished', { due: due.length, sent });
  return { due: due.length, sent };
}
