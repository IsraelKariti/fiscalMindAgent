import { requestReplan } from '../../orchestration/requestReplan.js';
import { planFollowUp } from './plan.js';
import { planNextMessage } from './weeklyReminderSend.js';
import { analyzeInboundFile } from './analyzeInboundFile.js';
import { messageScreenText, screenInboundMessage, screenMessageRow } from './screenInbound.js';
import { reverifyCollected } from './outageReverify.js';
import { buildRouter } from './router.js';
import { catalogSeedRows } from './catalog.js';
import { maybeHandleOtpInbound } from './documentFetch/inboundOtp.js';
import { startCollectionWindow } from './collectionWindow.js';
import { handleClientDecline, inboundMessageBody, isDeclineButton } from './clientDecline.js';
import { handleQuestionnaireInbound } from '../annualReport/questionnaireInbound.js';
import { withClientLock } from '../../db/withClientLock.js';
import type { AgentTypeDefinition } from '../types.js';
import type { CollectorProfile } from '../shared/collectorProfileTypes.js';

/**
 * The definition of a collector agent type (openspec `annual-report-agent`):
 * the engine in this folder with the profile of one type. Both collector
 * types are built here — the declaration of capital (index.ts) and the annual
 * report (annualReport/index.ts): the agent converses with clients over
 * WhatsApp to collect the documents the work needs (client_documents, seeded
 * from the profile's catalog and resolved by the intake), with
 * follow-ups (written by the planner, or fixed weekly reminders — the profile
 * says which) and per-document verification; the goal completes when the list
 * is settled.
 */
export function collectorAgentDefinition(profile: CollectorProfile): AgentTypeDefinition {
  return {
    id: profile.agentType,
    // What the agent collects for is its group (openspec `agent-type-groups`).
    group: profile.work,
    conversationModel: 'scheduled_follow_up',
    // A הצהרת הון demand is accountant-initiated: imported clients wait paused
    // until the accountant fires the monday kickoff webhook (form submission on
    // the board row) or resumes them in the workspace.
    manualKickoff: true,
    // WhatsApp is the only client channel (no emailSuffix — the agent has no
    // mailbox): clients are keyed by their phone, first contact goes out as an
    // approved template, and the planner may never pick email.
    whatsappOnly: true,
    // The hardcoded catalog is the ONLY checklist supply: every new client
    // starts with one 'unresolved' row per document type and the intake
    // interview resolves them — the import source's documents column is ignored.
    seedClientDocuments: (taxYear) => catalogSeedRows(taxYear, profile.catalog),
    // The declaration year is PER CLIENT — read from the monday board row's
    // year column at kickoff (agent_fields.tax_year). There is no instance-wide
    // year: the admin field is hidden and a row without a parseable year is not
    // started.
    collectsTaxYear: false,
    // Who writes the next message (openspec `weekly-reminder`): the planner
    // always, or code when the type has fixed follow-ups and nothing waits for an answer.
    planNextAction: (ctx) => {
      const { followUps } = profile;
      return followUps === 'planner' ? planFollowUp(ctx) : planNextMessage(ctx, profile, followUps.everyDays, planFollowUp);
    },
    // Collection window: the first delivered message starts the clock on the
    // client's due date (unless the accountant set one by hand).
    async onFirstContact(ctx, sentAt) {
      await startCollectionWindow(ctx.client, ctx.instance, sentAt);
    },
    async onInboundMessage(ctx, evt) {
      // A WhatsApp reply carrying the tax-authority OTP is time-critical: route it
      // straight to the worker without an LLM round-trip or a re-plan.
      if (await maybeHandleOtpInbound(ctx, evt)) return;
      // A type with a fixed questionnaire (openspec `questionnaire-conversation`): a button of the
      // intro, or an answer the client chose, is handled by code. It carries one of our own ids or
      // texts, so it needs no screening; a free text goes on below.
      if (await handleQuestionnaireInbound(ctx, evt, profile)) return;
      // The three injection layers on the message text, before any planning: a
      // hit withholds the text from the planner and answers with a fixed reply.
      await screenInboundMessage(ctx, evt);
      // The intro template's decline button (openspec `client-decline`): handled
      // in code, no planner call — the client is paused and handed to the
      // accountant, and the deferred re-plan (if one is queued) finds it paused.
      if (isDeclineButton(evt, await inboundMessageBody(evt))) {
        await withClientLock(ctx.client.id, () => handleClientDecline(ctx, 'button'));
        return;
      }
      // The planner does not run here: WhatsApp delivers the text and each file
      // of one client turn as separate webhooks, so the re-plan is deferred and
      // runs once, after the quiet window and after every file of the turn is
      // processed (openspec `inbound-turn`, src/queue/replanWorker.ts).
      await requestReplan(ctx.client.id);
    },
    analyzeInboundFile,
    // Recovery after a provider outage hold (openspec `llm-provider-outage`).
    async rescreenInboundMessage(ctx, row) {
      await screenMessageRow(ctx, { row, text: messageScreenText(row) });
    },
    reverifyCollected,
    buildRouter,
  };
}
