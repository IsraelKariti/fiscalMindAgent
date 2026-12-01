import * as clients from '../../db/queries/clients.js';
import * as teamQuestions from '../../db/queries/teamQuestions.js';
import { adminCommsPaused } from '../../orchestration/adminPause.js';
import { isKillSwitchOn } from '../killSwitch.js';
import { env } from '../../config/env.js';
import { sendTeamQuestionReminderEmail } from './notifyAccountant.js';
import { runTeamQuestionReminderScanWith } from './teamQuestionReminder.js';

/**
 * The database and email wiring of the team question reminder (openspec
 * `wait-for-team-answer`). The rules live in teamQuestionReminder.ts and
 * teamQuestions.ts.
 */

/** The 09:00 job: on a business day, one reminder for every open question that is due. */
export function runTeamQuestionReminderScan(now: Date = new Date()): Promise<{ due: number; sent: number }> {
  return runTeamQuestionReminderScanWith(now, env.ACCOUNTANT_TIMEZONE, {
    killSwitchOn: isKillSwitchOn,
    listOpen: teamQuestions.listOpenForReminder,
    getClient: clients.getById,
    adminPaused: (client) => adminCommsPaused(client),
    claim: teamQuestions.claimReminder,
    release: teamQuestions.releaseReminder,
    send: sendTeamQuestionReminderEmail,
  });
}
