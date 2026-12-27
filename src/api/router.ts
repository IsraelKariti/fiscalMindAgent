import { Router, type RequestHandler } from 'express';
import { logger } from '../util/logger.js';
import {
  adminViewerGate,
  googleLoginCallback,
  logout,
  me,
  requireAuth,
  requireWhitelisted,
  resolveStaffViewer,
  startGoogleLogin,
  viewerReadOnlyGate,
} from './auth.js';
import { accountRouter } from './account.js';
import { googleDriveOauthCallback, startGoogleDriveOauth } from './googleOauth.js';
import { mondayOauthCallback, startMondayOauth } from './mondayOauth.js';
import { listAgents, resolveAgentInstance } from './agents.js';
import { mondayRouter } from './monday.js';
import {
  adminDeleteAgentLogo,
  adminDeleteAppLogo,
  adminGetAppLogo,
  adminUploadAgentLogo,
  adminUploadAppLogo,
  logoBodyParser,
} from './logoAdmin.js';
import { workspaceRouter } from './workspace.js';
import {
  adminAckAlert,
  adminAddToWhitelist,
  adminAuditEvents,
  adminDisableAgent,
  adminEnableAgent,
  adminGetKillSwitch,
  adminGetLlmOutage,
  adminProbeLlmOutage,
  adminDeleteAccountant,
  adminGetLlmBudget,
  adminGetModel,
  adminListAccountantAgents,
  adminListAccountants,
  adminListAlerts,
  adminListWhitelist,
  adminLlmUsageDaily,
  adminSiteAccess,
  adminSetSiteRoute,
  adminRemoveFromWhitelist,
  adminSetAgentEmail,
  adminSetAgentTaxYear,
  adminSetAgentCollectionWindow,
  adminSetAgentFirstMessageApproval,
  adminSetKillSwitch,
  adminSetLlmBudget,
  adminGetAgentType,
  adminGetAgentTypeDocuments,
  adminGetAgentTypeStages,
  adminGetAgentTypeChecks,
  adminGetAgentTypeTools,
  adminGetAgentTypeJudge,
  adminSetAgentTypeJudgeMode,
  adminGetAgentTypeFunctions,
  adminGetMessageTiming,
  adminSetMessageTiming,
  adminGetTiedRowsRepair,
  adminStartTiedRowsRepair,
  adminSetModel,
  adminGetAgentTypeModels,
  adminSetAgentTypePurposeBackupModel,
  adminSetAgentTypeCacheTtl,
  adminSetAgentTypePurposeModel,
  adminSetWhitelistHebrewName,
  requireAdmin,
  startImpersonation,
  stopImpersonation,
} from './admin.js';
import { adminAddPerson, adminSetAdminAccess } from './adminAccess.js';
import { adminListPeople } from './peopleAdmin.js';
import { adminGetQuestionForms, adminSetQuestionForm } from './questionFormsAdmin.js';
import { adminGetFetchEvidence, adminServeFetchEvidence } from './fetchEvidenceAdmin.js';
import {
  adminApproveReviewMessage,
  adminListReviewMessages,
  adminRegenerateReviewMessage,
  adminReviewCount,
  adminSetAgentAdminPause,
  adminSetAgentReviewMode,
  adminSetClientAdminPause,
} from './reviewAdmin.js';
import {
  adminGetAuditEvent,
  adminGetStepFile,
  adminGetStepEmailStatus,
  adminGetCallFile,
  adminServeStepFile,
  adminServeCallFile,
  adminGetClientConversation,
  adminGetClientLlmCalls,
  adminGetLlmCall,
  adminGetLlmCallPayload,
  adminGetLlmCallRerunOptions,
  adminRerunLlmCall,
  adminListLlmCallReruns,
  adminRemoveLlmCallFromTesting,
  adminGetLlmCallRerun,
  adminListLlmStages,
  adminListInstanceClients,
  adminListLlmCalls,
} from './llmAdmin.js';
import {
  adminGetAnswerToJudge,
  adminGetCheckRequest,
  adminGetModelChecks,
  adminListFailedAnswers,
  adminListGradedCalls,
  adminListModelScores,
  adminListWaitingAnswers,
  adminReviewAnswerCheck,
  adminWriteAnswerChecks,
} from './answerChecksAdmin.js';
import { adminCheckAnthropicKey, adminGetAnthropicKeys, adminRemoveAnthropicKey, adminSaveAnthropicKey } from './anthropicKeysAdmin.js';
import { adminGetMessageAnalytics } from './messageAnalyticsAdmin.js';
import { adminGetDocumentCost } from './documentCostAdmin.js';
import { adminGetVersionCost } from './versionCostAdmin.js';
import { adminGetLlmFallbacks } from './llmFallbacksAdmin.js';
import {
  adminCreateWaTemplate,
  adminDeleteWaSender,
  adminDeleteWaTemplate,
  adminGetWaDisplayNameDefault,
  adminGetWaSenderStatus,
  adminListOrphanedWaNumbers,
  adminListWaNumbers,
  adminListWaSenders,
  adminListWaTemplates,
  adminProvisionWaSender,
  adminReleaseOrphanedWaNumber,
  adminReleaseWaSender,
  adminUpsertWaSender,
} from './waAdmin.js';

/** Express 4 does not catch rejected async handlers; route errors through next() so they 500 instead of hanging. */
function wrap(handler: RequestHandler): RequestHandler {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}


export const apiRouter = Router();

apiRouter.get('/auth/google', startGoogleLogin);
apiRouter.get('/auth/google/callback', wrap(googleLoginCallback));
// monday OAuth connect (server-side API token): pre-auth — the signed state
// token carries the user identity through the top-level popup.
apiRouter.get('/auth/monday/start', startMondayOauth);
apiRouter.get('/auth/monday/callback', wrap(mondayOauthCallback));
// Google Drive OAuth connect (drive.file for Sheets/Docs knowledge sources):
// same pre-auth signed-state-token popup pattern as the monday connect.
apiRouter.get('/auth/google-drive/start', startGoogleDriveOauth);
apiRouter.get('/auth/google-drive/callback', wrap(googleDriveOauthCallback));
apiRouter.post('/logout', logout);
apiRouter.get('/me', wrap(me));

// monday.com custom object: authenticated by monday's
// sessionToken (Bearer header), not the session cookie, so they mount before
// requireAuth.
apiRouter.use('/monday', mondayRouter);

apiRouter.use(requireAuth);
// The read-only admin under a view-as session (openspec `admin-viewer-permissions`):
// reads pass, every change is refused. Before the staff viewer is resolved, so
// differing ids can only mean a view-as session here.
apiRouter.use(adminViewerGate);
// Staff viewers (openspec `accountant-employee-access`): an employee on an
// accountant's staff list acts as the accountant, read-only. Order matters:
// resolve the role, refuse what a viewer may not do, then the paid-access gate
// (which lets a resolved viewer through).
apiRouter.use(wrap(resolveStaffViewer));
apiRouter.use(viewerReadOnlyGate);
// Paid-access gate: everything below is whitelist-only (admins always pass).
apiRouter.use(wrap(requireWhitelisted));

apiRouter.get('/admin/accountants', wrap(requireAdmin), wrap(adminListAccountants));
apiRouter.get('/admin/accountants/:userId/agents', wrap(requireAdmin), wrap(adminListAccountantAgents));
apiRouter.post('/admin/accountants/:userId/agents', wrap(requireAdmin), wrap(adminEnableAgent));
apiRouter.delete('/admin/accountants/:userId/agents/:agentType', wrap(requireAdmin), wrap(adminDisableAgent));
apiRouter.delete('/admin/accountants/:userId', wrap(requireAdmin), wrap(adminDeleteAccountant));
apiRouter.get('/admin/accountants/:userId/anthropic-keys', wrap(requireAdmin), wrap(adminGetAnthropicKeys));
apiRouter.put('/admin/accountants/:userId/anthropic-keys/:slot', wrap(requireAdmin), wrap(adminSaveAnthropicKey));
apiRouter.delete('/admin/accountants/:userId/anthropic-keys/:slot', wrap(requireAdmin), wrap(adminRemoveAnthropicKey));
apiRouter.post('/admin/accountants/:userId/anthropic-keys/:slot/check', wrap(requireAdmin), wrap(adminCheckAnthropicKey));
apiRouter.post('/admin/impersonate', wrap(requireAdmin), wrap(startImpersonation));
apiRouter.post('/admin/impersonate/stop', wrap(requireAdmin), wrap(stopImpersonation));
apiRouter.get('/admin/llm-usage/daily', wrap(requireAdmin), wrap(adminLlmUsageDaily));
apiRouter.get('/admin/site-access', wrap(requireAdmin), wrap(adminSiteAccess));
apiRouter.put('/admin/site-access/routes/:provider', wrap(requireAdmin), wrap(adminSetSiteRoute));
// Step evidence of a website fetch (openspec `fetch-step-evidence`): admin-only, streamed, HTML sandboxed.
apiRouter.get('/admin/document-fetch/:sessionId/evidence', wrap(requireAdmin), wrap(adminGetFetchEvidence));
apiRouter.get('/admin/document-fetch/:sessionId/evidence/:seq/:part', wrap(requireAdmin), wrap(adminServeFetchEvidence));
apiRouter.get('/admin/version-cost', wrap(requireAdmin), wrap(adminGetVersionCost));
apiRouter.get('/admin/llm-fallbacks', wrap(requireAdmin), wrap(adminGetLlmFallbacks));
apiRouter.get('/admin/audit-events', wrap(requireAdmin), wrap(adminAuditEvents));
apiRouter.get('/admin/alerts', wrap(requireAdmin), wrap(adminListAlerts));
apiRouter.post('/admin/alerts/:id/ack', wrap(requireAdmin), wrap(adminAckAlert));
apiRouter.get('/admin/model', wrap(requireAdmin), wrap(adminGetModel));
apiRouter.put('/admin/model', wrap(requireAdmin), wrap(adminSetModel));
apiRouter.get('/admin/llm-budget', wrap(requireAdmin), wrap(adminGetLlmBudget));
apiRouter.put('/admin/llm-budget', wrap(requireAdmin), wrap(adminSetLlmBudget));
apiRouter.get('/admin/message-timing', wrap(requireAdmin), wrap(adminGetMessageTiming));
apiRouter.put('/admin/message-timing', wrap(requireAdmin), wrap(adminSetMessageTiming));
// The one-press repair of rows that have a file attached and were never checked (openspec `tied-rows-repair`).
apiRouter.get('/admin/tied-rows-repair', wrap(requireAdmin), wrap(adminGetTiedRowsRepair));
apiRouter.post('/admin/tied-rows-repair', wrap(requireAdmin), wrap(adminStartTiedRowsRepair));
apiRouter.get('/admin/kill-switch', wrap(requireAdmin), wrap(adminGetKillSwitch));
apiRouter.get('/admin/llm-outage', wrap(requireAdmin), wrap(adminGetLlmOutage));
apiRouter.post('/admin/llm-outage/probe', wrap(requireAdmin), wrap(adminProbeLlmOutage));
apiRouter.put('/admin/kill-switch', wrap(requireAdmin), wrap(adminSetKillSwitch));
// The permissions screen (openspec `admin-viewer-permissions`): every person with the access he holds, and his admin level.
apiRouter.get('/admin/people', wrap(requireAdmin), wrap(adminListPeople));
apiRouter.post('/admin/people', wrap(requireAdmin), wrap(adminAddPerson));
apiRouter.put('/admin/users/:userId/admin-access', wrap(requireAdmin), wrap(adminSetAdminAccess));
apiRouter.get('/admin/whitelist', wrap(requireAdmin), wrap(adminListWhitelist));
apiRouter.post('/admin/whitelist', wrap(requireAdmin), wrap(adminAddToWhitelist));
apiRouter.patch('/admin/whitelist/:email', wrap(requireAdmin), wrap(adminSetWhitelistHebrewName));
apiRouter.delete('/admin/whitelist/:email', wrap(requireAdmin), wrap(adminRemoveFromWhitelist));

apiRouter.post('/admin/agent-emails', wrap(requireAdmin), wrap(adminSetAgentEmail));
apiRouter.post('/admin/agent-tax-year', wrap(requireAdmin), wrap(adminSetAgentTaxYear));
apiRouter.post('/admin/agent-collection-window', wrap(requireAdmin), wrap(adminSetAgentCollectionWindow));
apiRouter.post('/admin/agent-first-message-approval', wrap(requireAdmin), wrap(adminSetAgentFirstMessageApproval));
// Sender pictures (061): the app logo and per-agent icons, raw image bodies.
apiRouter.get('/admin/app-logo', wrap(requireAdmin), wrap(adminGetAppLogo));
apiRouter.put('/admin/app-logo', wrap(requireAdmin), logoBodyParser, wrap(adminUploadAppLogo));
apiRouter.delete('/admin/app-logo', wrap(requireAdmin), wrap(adminDeleteAppLogo));
apiRouter.put('/admin/agents/:agentInstanceId/logo', wrap(requireAdmin), logoBodyParser, wrap(adminUploadAgentLogo));
apiRouter.delete('/admin/agents/:agentInstanceId/logo', wrap(requireAdmin), wrap(adminDeleteAgentLogo));
// Pilot supervision (048): declaration_of_capital message review + hidden pauses.
apiRouter.get('/admin/review/messages', wrap(requireAdmin), wrap(adminListReviewMessages));
apiRouter.get('/admin/review/count', wrap(requireAdmin), wrap(adminReviewCount));
apiRouter.post('/admin/review/messages/:messageId/approve', wrap(requireAdmin), wrap(adminApproveReviewMessage));
apiRouter.post('/admin/review/messages/:messageId/regenerate', wrap(requireAdmin), wrap(adminRegenerateReviewMessage));
apiRouter.post('/admin/agent-review-mode', wrap(requireAdmin), wrap(adminSetAgentReviewMode));
apiRouter.post('/admin/agent-admin-pause', wrap(requireAdmin), wrap(adminSetAgentAdminPause));
apiRouter.post('/admin/clients/:clientId/admin-pause', wrap(requireAdmin), wrap(adminSetClientAdminPause));
// Per-call LLM observability (049): admin-only conversation and call browsers.
apiRouter.get('/admin/agents/:agentInstanceId/clients', wrap(requireAdmin), wrap(adminListInstanceClients));
apiRouter.get('/admin/agents/:agentInstanceId/message-analytics', wrap(requireAdmin), wrap(adminGetMessageAnalytics));
apiRouter.get('/admin/agents/:agentInstanceId/document-cost', wrap(requireAdmin), wrap(adminGetDocumentCost));
apiRouter.get('/admin/clients/:clientId/conversation', wrap(requireAdmin), wrap(adminGetClientConversation));
apiRouter.get('/admin/clients/:clientId/llm-calls', wrap(requireAdmin), wrap(adminGetClientLlmCalls));
apiRouter.get('/admin/audit-events/:id', wrap(requireAdmin), wrap(adminGetAuditEvent));
apiRouter.get('/admin/audit-events/:id/file', wrap(requireAdmin), wrap(adminGetStepFile));
apiRouter.get('/admin/audit-events/:id/email-status', wrap(requireAdmin), wrap(adminGetStepEmailStatus));
apiRouter.get('/admin/audit-events/:id/file/view', wrap(requireAdmin), wrap(adminServeStepFile('inline')));
apiRouter.get('/admin/audit-events/:id/file/download', wrap(requireAdmin), wrap(adminServeStepFile('attachment')));
apiRouter.get('/admin/llm-calls', wrap(requireAdmin), wrap(adminListLlmCalls));
apiRouter.get('/admin/llm-calls/:id', wrap(requireAdmin), wrap(adminGetLlmCall));
apiRouter.get('/admin/llm-calls/:id/payload', wrap(requireAdmin), wrap(adminGetLlmCallPayload));
// The model comparison screen (openspec `admin-model-comparison`): a stored planner turn sent again on another model.
apiRouter.get('/admin/llm-calls/:id/rerun-options', wrap(requireAdmin), wrap(adminGetLlmCallRerunOptions));
apiRouter.post('/admin/llm-calls/:id/rerun', wrap(requireAdmin), wrap(adminRerunLlmCall));
apiRouter.get('/admin/llm-calls/:id/reruns', wrap(requireAdmin), wrap(adminListLlmCallReruns));
apiRouter.delete('/admin/llm-calls/:id/reruns', wrap(requireAdmin), wrap(adminRemoveLlmCallFromTesting));
apiRouter.get('/admin/llm-call-reruns/:runId', wrap(requireAdmin), wrap(adminGetLlmCallRerun));
// The rule checks of the model testing tab (openspec `model-comparison-checks`): a Claude Code session reads
// the waiting answers, the request of a turn and one answer, and writes its results; the app calls no model.
// Every answer has a grade of its own and every model a score: no route compares two answers.
apiRouter.get('/admin/llm-call-checks/waiting', wrap(requireAdmin), wrap(adminListWaitingAnswers));
apiRouter.get('/admin/llm-call-checks/models', wrap(requireAdmin), wrap(adminListModelScores));
apiRouter.get('/admin/llm-call-checks/calls', wrap(requireAdmin), wrap(adminListGradedCalls));
apiRouter.get('/admin/llm-call-checks/model', wrap(requireAdmin), wrap(adminGetModelChecks));
apiRouter.get('/admin/llm-call-checks/failed', wrap(requireAdmin), wrap(adminListFailedAnswers));
apiRouter.get('/admin/llm-call-checks/request/:callId/:turn', wrap(requireAdmin), wrap(adminGetCheckRequest));
apiRouter.get('/admin/llm-call-checks/answer/:callId/:turn', wrap(requireAdmin), wrap(adminGetAnswerToJudge));
apiRouter.put('/admin/llm-call-checks/answer/:callId/:turn', wrap(requireAdmin), wrap(adminWriteAnswerChecks));
apiRouter.put('/admin/llm-call-checks/:id/reviews/:key', wrap(requireAdmin), wrap(adminReviewAnswerCheck));
apiRouter.get('/admin/llm-calls/:id/file', wrap(requireAdmin), wrap(adminGetCallFile));
apiRouter.get('/admin/llm-calls/:id/file/view', wrap(requireAdmin), wrap(adminServeCallFile('inline')));
apiRouter.get('/admin/llm-calls/:id/file/download', wrap(requireAdmin), wrap(adminServeCallFile('attachment')));
apiRouter.get('/admin/llm-stages', wrap(requireAdmin), wrap(adminListLlmStages));
apiRouter.get('/admin/agent-types/:agentType', wrap(requireAdmin), wrap(adminGetAgentType));
apiRouter.get('/admin/agent-types/:agentType/documents', wrap(requireAdmin), wrap(adminGetAgentTypeDocuments));
apiRouter.get('/admin/agent-types/:agentType/stages', wrap(requireAdmin), wrap(adminGetAgentTypeStages));
apiRouter.get('/admin/agent-types/:agentType/functions', wrap(requireAdmin), wrap(adminGetAgentTypeFunctions));
apiRouter.get('/admin/agent-types/:agentType/checks', wrap(requireAdmin), wrap(adminGetAgentTypeChecks));
apiRouter.get('/admin/agent-types/:agentType/tools', wrap(requireAdmin), wrap(adminGetAgentTypeTools));
apiRouter.get('/admin/agent-types/:agentType/judge', wrap(requireAdmin), wrap(adminGetAgentTypeJudge));
apiRouter.put('/admin/agent-types/:agentType/judge', wrap(requireAdmin), wrap(adminSetAgentTypeJudgeMode));
apiRouter.get('/admin/agent-types/:agentType/models', wrap(requireAdmin), wrap(adminGetAgentTypeModels));
apiRouter.put('/admin/agent-types/:agentType/models/purpose', wrap(requireAdmin), wrap(adminSetAgentTypePurposeModel));
apiRouter.put('/admin/agent-types/:agentType/models/purpose/backup', wrap(requireAdmin), wrap(adminSetAgentTypePurposeBackupModel));
apiRouter.put('/admin/agent-types/:agentType/models/cache-ttl', wrap(requireAdmin), wrap(adminSetAgentTypeCacheTtl));
// The WhatsApp forms of the questions with several answers (openspec `whatsapp-question-forms`).
apiRouter.get('/admin/agent-types/:agentType/question-forms', wrap(requireAdmin), wrap(adminGetQuestionForms));
apiRouter.put('/admin/agent-types/:agentType/question-forms/:formKey', wrap(requireAdmin), wrap(adminSetQuestionForm));
apiRouter.get('/admin/wa-senders', wrap(requireAdmin), wrap(adminListWaSenders));
apiRouter.post('/admin/wa-senders', wrap(requireAdmin), wrap(adminUpsertWaSender));
apiRouter.post('/admin/wa-senders/provision', wrap(requireAdmin), wrap(adminProvisionWaSender));
apiRouter.get('/admin/wa-senders/:agentInstanceId/status', wrap(requireAdmin), wrap(adminGetWaSenderStatus));
apiRouter.get('/admin/wa-senders/:agentInstanceId/display-name-default', wrap(requireAdmin), wrap(adminGetWaDisplayNameDefault));
apiRouter.delete('/admin/wa-senders/:agentInstanceId', wrap(requireAdmin), wrap(adminDeleteWaSender));
apiRouter.post('/admin/wa-senders/:agentInstanceId/release', wrap(requireAdmin), wrap(adminReleaseWaSender));
apiRouter.get('/admin/wa-numbers', wrap(requireAdmin), wrap(adminListWaNumbers));
apiRouter.get('/admin/wa-numbers/orphaned', wrap(requireAdmin), wrap(adminListOrphanedWaNumbers));
apiRouter.post('/admin/wa-numbers/release', wrap(requireAdmin), wrap(adminReleaseOrphanedWaNumber));
apiRouter.get('/admin/wa-templates', wrap(requireAdmin), wrap(adminListWaTemplates));
apiRouter.post('/admin/wa-templates', wrap(requireAdmin), wrap(adminCreateWaTemplate));
apiRouter.delete('/admin/wa-templates/:id', wrap(requireAdmin), wrap(adminDeleteWaTemplate));

// Account-level routes shared by every agent (mailbox, monday connection).
apiRouter.use(accountRouter);

// The agent workspace (clients, documents, files, conversation), shared with
// the monday mount in monday.ts. Agent-scoped under /agents/:agentId.
// Every GET under this mount is served to read-only staff viewers
// (viewerReadOnlyGate lets only GET /agents* through for them): a new GET
// route that changes anything must check `req.viewerRole` itself. Every GET
// here and on the account routes is also served to a read-only admin who views
// as the accountant (adminViewerGate): a new route that changes data is never
// a GET, and a new GET that returns a credential is added to the refused list
// of adminViewerAccess.ts in the same commit.
apiRouter.get('/agents', wrap(listAgents));
apiRouter.use('/agents/:agentId', wrap(resolveAgentInstance), workspaceRouter);

// Terminal error handler for this router: log and return JSON instead of Express's HTML error page.
apiRouter.use(((err: unknown, _req, res, _next) => {
  logger.error('api error', err);
  res.status(500).json({ error: 'Internal server error.' });
}) as import('express').ErrorRequestHandler);
