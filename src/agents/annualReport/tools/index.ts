import { addRequiredDocument } from './addRequiredDocument.js';
import { askOffice } from './askOffice.js';
import { attachReceivedFile } from './attachReceivedFile.js';
import { askNextQuestion, endWithoutMessage, finishCollection, sendApprovedTemplate, sendFreeText, stopBecauseDeclined } from './endings.js';
import { markReceivedOutsideWhatsapp } from './markReceivedOutsideWhatsapp.js';
import { markTypeNotRequired } from './markTypeNotRequired.js';
import { recordAnswer } from './recordAnswer.js';
import { createFutureReminder, removeFutureReminder, stopWeeklyReminders } from './reminders.js';
import { removeDocument } from './removeDocument.js';
import { runWebsiteDownload } from './runWebsiteDownload.js';
import { setManagingCompany } from './setManagingCompany.js';
import type { StandaloneTool } from './types.js';

/**
 * The annual report planner's fixed list (openspec
 * `annual-report-planner-tools`): eighteen tools in one order, the same on
 * every request of the type — the order of names.ts (a test compares the two).
 * Each tool holds its own check and works alone; the first six end the run.
 * The capital declaration's tools are decisionTools.ts `DECISION_TOOLS`.
 */
export const ANNUAL_REPORT_TOOLS: readonly StandaloneTool[] = [
  sendFreeText,
  sendApprovedTemplate,
  askNextQuestion,
  finishCollection,
  stopBecauseDeclined,
  endWithoutMessage,
  askOffice,
  createFutureReminder,
  removeFutureReminder,
  stopWeeklyReminders,
  markReceivedOutsideWhatsapp,
  attachReceivedFile,
  addRequiredDocument,
  markTypeNotRequired,
  removeDocument,
  setManagingCompany,
  runWebsiteDownload,
  recordAnswer,
];
