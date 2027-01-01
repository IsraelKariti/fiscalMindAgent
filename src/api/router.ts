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
  startImpersonation,
  adminGetClientLink,
  stopImpersonation,
} from './admin.js';
import { adminAddPerson, adminGetPermissionCatalog, adminSetPermissions } from './adminAccess.js';
import { adminListAnalysisData, adminReadAnalysisData } from './analysisDataAdmin.js';
import {
  adminDeleteDashboard,
  adminGetDashboard,
  adminGiveDashboardPushTicket,
  adminListDashboards,
  adminServeDashboardFrame,
  adminServeDashboardPage,
} from './dashboardsAdmin.js';
import { dashboardPushRouter } from './dashboardPush.js';
import { filesRowWhenBySee, oneClientWhenBySee, requireAnyAdmin, requireFullAdmin, requirePermission } from './requireAdmin.js';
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
import { setClientStatusByHandWith } from './manualStatusAdmin.js';
import { applyManualStatus } from '../agents/declarationOfCapital/manualStatus.js';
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
// The push routes of the dashboards (openspec `admin-dashboards`): called by a command on an admin's machine with a
// short push ticket, not the session cookie, so they mount before requireAuth too. Each has its own guard
// (requirePushTicket), which checks the permission of the owner of the ticket on every request.
apiRouter.use('/dashboard-push', dashboardPushRouter);

apiRouter.use(requireAuth);
// The limited admin under a view-as session (openspec `granular-permissions`):
// every request needs the permission viewAsMap.ts names for it. Before the
// staff viewer is resolved, so differing ids can only mean a view-as session here.
apiRouter.use(adminViewerGate);
// Staff viewers (openspec `accountant-employee-access`): an employee on an
// accountant's staff list acts as the accountant, read-only. Order matters:
// resolve the role, refuse what a viewer may not do, then the paid-access gate
// (which lets a resolved viewer through).
apiRouter.use(wrap(resolveStaffViewer));
apiRouter.use(viewerReadOnlyGate);
// Paid-access gate: everything below is whitelist-only (admins always pass).
apiRouter.use(wrap(requireWhitelisted));

apiRouter.get('/admin/accountants', wrap(requirePermission('screen.accountants', 'screen.overview', 'screen.agent_types', 'screen.usage', 'screen.llm_calls')), wrap(adminListAccountants));
apiRouter.get('/admin/accountants/:userId/agents', wrap(requirePermission('screen.accountants')), wrap(adminListAccountantAgents));
apiRouter.post('/admin/accountants/:userId/agents', wrap(requirePermission('agents.enable')), wrap(adminEnableAgent));
apiRouter.delete('/admin/accountants/:userId/agents/:agentType', wrap(requirePermission('agents.disable')), wrap(adminDisableAgent));
apiRouter.delete('/admin/accountants/:userId', wrap(requirePermission('accountants.delete')), wrap(adminDeleteAccountant));
apiRouter.get('/admin/accountants/:userId/anthropic-keys', wrap(requirePermission('screen.accountants')), wrap(adminGetAnthropicKeys));
apiRouter.put('/admin/accountants/:userId/anthropic-keys/:slot', wrap(requirePermission('anthropic_keys.edit')), wrap(adminSaveAnthropicKey));
apiRouter.delete('/admin/accountants/:userId/anthropic-keys/:slot', wrap(requirePermission('anthropic_keys.edit')), wrap(adminRemoveAnthropicKey));
apiRouter.post('/admin/accountants/:userId/anthropic-keys/:slot/check', wrap(requirePermission('anthropic_keys.check')), wrap(adminCheckAnthropicKey));
apiRouter.post('/admin/impersonate', wrap(requirePermission('view_as.start')), wrap(startImpersonation));
apiRouter.post('/admin/impersonate/stop', wrap(requireAnyAdmin), wrap(stopImpersonation));
apiRouter.get('/admin/llm-usage/daily', wrap(requirePermission('screen.usage')), wrap(adminLlmUsageDaily));
apiRouter.get('/admin/site-access', wrap(requirePermission('screen.site_access')), wrap(adminSiteAccess));
apiRouter.put('/admin/site-access/routes/:provider', wrap(requirePermission('site_access.route')), wrap(adminSetSiteRoute));
// Step evidence of a website fetch (openspec `fetch-step-evidence`): admin-only, streamed, HTML sandboxed.
apiRouter.get('/admin/document-fetch/:sessionId/evidence', wrap(requirePermission('screen.site_access', 'see.fetch_evidence')), wrap(adminGetFetchEvidence));
apiRouter.get('/admin/document-fetch/:sessionId/evidence/:seq/:part', wrap(requirePermission('screen.site_access', 'see.fetch_evidence')), wrap(adminServeFetchEvidence));
apiRouter.get('/admin/version-cost', wrap(requirePermission('screen.versions')), wrap(adminGetVersionCost));
apiRouter.get('/admin/llm-fallbacks', wrap(requirePermission('screen.fallbacks')), wrap(adminGetLlmFallbacks));
apiRouter.get('/admin/audit-events', wrap(requirePermission('screen.audit')), wrap(adminAuditEvents));
apiRouter.get('/admin/alerts', wrap(requirePermission('screen.audit')), wrap(adminListAlerts));
apiRouter.post('/admin/alerts/:id/ack', wrap(requirePermission('alerts.ack')), wrap(adminAckAlert));
apiRouter.get('/admin/model', wrap(requirePermission('screen.settings')), wrap(adminGetModel));
apiRouter.put('/admin/model', wrap(requirePermission('agent_types.models')), wrap(adminSetModel));
apiRouter.get('/admin/llm-budget', wrap(requirePermission('screen.settings')), wrap(adminGetLlmBudget));
apiRouter.put('/admin/llm-budget', wrap(requirePermission('settings.budget')), wrap(adminSetLlmBudget));
apiRouter.get('/admin/message-timing', wrap(requirePermission('screen.settings')), wrap(adminGetMessageTiming));
apiRouter.put('/admin/message-timing', wrap(requirePermission('settings.message_timing')), wrap(adminSetMessageTiming));
// The one-press repair of rows that have a file attached and were never checked (openspec `tied-rows-repair`).
apiRouter.get('/admin/tied-rows-repair', wrap(requirePermission('screen.settings')), wrap(adminGetTiedRowsRepair));
apiRouter.post('/admin/tied-rows-repair', wrap(requirePermission('settings.tied_rows_repair')), wrap(adminStartTiedRowsRepair));
apiRouter.get('/admin/kill-switch', wrap(requirePermission('screen.settings')), wrap(adminGetKillSwitch));
apiRouter.get('/admin/llm-outage', wrap(requireAnyAdmin), wrap(adminGetLlmOutage));
apiRouter.post('/admin/llm-outage/probe', wrap(requirePermission('outage.probe')), wrap(adminProbeLlmOutage));
apiRouter.put('/admin/kill-switch', wrap(requirePermission('settings.kill_switch')), wrap(adminSetKillSwitch));
// The permissions screen (openspec `granular-permissions`): every person with the access he holds, the list of
// permissions, and the save of a person's permissions (a full admin only).
apiRouter.get('/admin/people', wrap(requirePermission('screen.permissions')), wrap(adminListPeople));
apiRouter.post('/admin/people', wrap(requireFullAdmin), wrap(adminAddPerson));
apiRouter.put('/admin/users/:userId/permissions', wrap(requireFullAdmin), wrap(adminSetPermissions));
apiRouter.get('/admin/permissions/catalog', wrap(requirePermission('screen.permissions')), adminGetPermissionCatalog);
// The data pages for analysis (openspec `analysis-data`): rows with no personal data, read by a person's own script.
// The list is open to every admin and holds only the pages he may read. Each page is its own route with its own
// `data.*` permission (src/api/analysisData/pages/), and every route here is a GET: a data page changes nothing.
apiRouter.get('/admin/analysis-data', wrap(requireAnyAdmin), adminListAnalysisData);
apiRouter.get('/admin/analysis-data/llm-calls', wrap(requirePermission('data.usage')), wrap(adminReadAnalysisData('llm-calls')));
apiRouter.get('/admin/analysis-data/agents', wrap(requirePermission('data.clients')), wrap(adminReadAnalysisData('agents')));
apiRouter.get('/admin/analysis-data/clients', wrap(requirePermission('data.clients')), wrap(adminReadAnalysisData('clients')));
apiRouter.get('/admin/analysis-data/messages', wrap(requirePermission('data.clients')), wrap(adminReadAnalysisData('messages')));
apiRouter.get('/admin/analysis-data/documents', wrap(requirePermission('data.documents')), wrap(adminReadAnalysisData('documents')));
apiRouter.get('/admin/analysis-data/document-events', wrap(requirePermission('data.documents')), wrap(adminReadAnalysisData('document-events')));
apiRouter.get('/admin/analysis-data/files', wrap(requirePermission('data.documents')), wrap(adminReadAnalysisData('files')));
apiRouter.get('/admin/analysis-data/website-downloads', wrap(requirePermission('data.downloads')), wrap(adminReadAnalysisData('website-downloads')));
// The dashboards the admins push (openspec `admin-dashboards`). A dashboard is an HTML file stored as data. The cards
// and the page are behind the screen row; the page is served sandboxed and to a frame only (dashboardsAdmin.ts). The
// file itself arrives through /dashboard-push above, with the ticket this route gives.
apiRouter.get('/admin/dashboards', wrap(requirePermission('screen.dashboards')), wrap(adminListDashboards));
apiRouter.post('/admin/dashboards/push-ticket', wrap(requirePermission('dashboards.create')), adminGiveDashboardPushTicket);
apiRouter.get('/admin/dashboards/:id', wrap(requirePermission('screen.dashboards')), wrap(adminGetDashboard));
apiRouter.get('/admin/dashboards/:id/frame', wrap(requirePermission('screen.dashboards')), adminServeDashboardFrame);
apiRouter.get('/admin/dashboards/:id/page', wrap(requirePermission('screen.dashboards')), wrap(adminServeDashboardPage));
apiRouter.delete('/admin/dashboards/:id', wrap(requirePermission('dashboards.create')), wrap(adminDeleteDashboard));
apiRouter.get('/admin/whitelist', wrap(requirePermission('screen.accountants', 'screen.overview', 'screen.agent_types', 'screen.usage', 'screen.llm_calls')), wrap(adminListWhitelist));
apiRouter.post('/admin/whitelist', wrap(requirePermission('accountants.add')), wrap(adminAddToWhitelist));
apiRouter.patch('/admin/whitelist/:email', wrap(requirePermission('accountants.rename')), wrap(adminSetWhitelistHebrewName));
apiRouter.delete('/admin/whitelist/:email', wrap(requirePermission('accountants.deactivate')), wrap(adminRemoveFromWhitelist));

apiRouter.post('/admin/agent-emails', wrap(requirePermission('agents.email')), wrap(adminSetAgentEmail));
apiRouter.post('/admin/agent-tax-year', wrap(requirePermission('agents.tax_year')), wrap(adminSetAgentTaxYear));
apiRouter.post('/admin/agent-collection-window', wrap(requirePermission('agents.collection_window')), wrap(adminSetAgentCollectionWindow));
apiRouter.post('/admin/agent-first-message-approval', wrap(requirePermission('agents.first_message_approval')), wrap(adminSetAgentFirstMessageApproval));
// Sender pictures (061): the app logo and per-agent icons, raw image bodies.
apiRouter.get('/admin/app-logo', wrap(requirePermission('screen.settings')), wrap(adminGetAppLogo));
apiRouter.put('/admin/app-logo', wrap(requirePermission('settings.logo')), logoBodyParser, wrap(adminUploadAppLogo));
apiRouter.delete('/admin/app-logo', wrap(requirePermission('settings.logo')), wrap(adminDeleteAppLogo));
apiRouter.put('/admin/agents/:agentInstanceId/logo', wrap(requirePermission('agents.logo')), logoBodyParser, wrap(adminUploadAgentLogo));
apiRouter.delete('/admin/agents/:agentInstanceId/logo', wrap(requirePermission('agents.logo')), wrap(adminDeleteAgentLogo));
// Pilot supervision (048): declaration_of_capital message review + hidden pauses.
apiRouter.get('/admin/review/messages', wrap(requirePermission('screen.review')), wrap(adminListReviewMessages));
apiRouter.get('/admin/review/count', wrap(requirePermission('screen.review')), wrap(adminReviewCount));
apiRouter.post('/admin/review/messages/:messageId/approve', wrap(requirePermission('review.approve')), wrap(adminApproveReviewMessage));
apiRouter.post('/admin/review/messages/:messageId/regenerate', wrap(requirePermission('review.regenerate')), wrap(adminRegenerateReviewMessage));
apiRouter.post('/admin/agent-review-mode', wrap(requirePermission('agents.review_mode')), wrap(adminSetAgentReviewMode));
apiRouter.post('/admin/agent-admin-pause', wrap(requirePermission('agents.pause')), wrap(adminSetAgentAdminPause));
apiRouter.post('/admin/clients/:clientId/admin-pause', wrap(requirePermission('review.pause_client')), wrap(adminSetClientAdminPause));
// A status set by hand, silently (openspec `manual-conversation-status`): full admins only, and no permission row opens it.
apiRouter.post('/admin/clients/:clientId/status', wrap(requireFullAdmin), wrap(setClientStatusByHandWith(applyManualStatus)));
// Per-call LLM observability (049): admin-only conversation and call browsers.
apiRouter.get('/admin/agents/:agentInstanceId/clients', wrap(requirePermission('screen.accountants')), wrap(adminListInstanceClients));
apiRouter.get('/admin/agents/:agentInstanceId/message-analytics', wrap(requirePermission('see.message_analytics')), wrap(adminGetMessageAnalytics));
apiRouter.get('/admin/agents/:agentInstanceId/document-cost', wrap(requirePermission('see.document_cost')), wrap(adminGetDocumentCost));
// The client link (openspec `client-links`): which account to enter for one client. A read behind the key that enters accounts.
apiRouter.get('/admin/clients/:clientId/link', wrap(requirePermission('view_as.start')), wrap(adminGetClientLink));
apiRouter.get('/admin/clients/:clientId/conversation', wrap(requirePermission('see.llm_calls', 'see.code_steps')), wrap(adminGetClientConversation));
apiRouter.get('/admin/clients/:clientId/llm-calls', wrap(requirePermission('see.llm_calls', 'see.cost')), wrap(adminGetClientLlmCalls));
apiRouter.get('/admin/audit-events/:id', wrap(requirePermission('screen.audit', 'screen.review', 'screen.llm_calls', 'see.code_steps')), wrap(adminGetAuditEvent));
apiRouter.get('/admin/audit-events/:id/file', wrap(requirePermission('screen.audit', 'screen.review', 'screen.llm_calls', 'see.code_steps')), wrap(adminGetStepFile));
apiRouter.get('/admin/audit-events/:id/email-status', wrap(requirePermission('screen.audit', 'screen.review', 'screen.llm_calls', 'see.code_steps')), wrap(adminGetStepEmailStatus));
apiRouter.get('/admin/audit-events/:id/file/view', wrap(requirePermission('screen.audit', 'screen.review', 'screen.llm_calls', 'see.code_steps')), filesRowWhenBySee, wrap(adminServeStepFile('inline')));
apiRouter.get('/admin/audit-events/:id/file/download', wrap(requirePermission('screen.audit', 'screen.review', 'screen.llm_calls', 'see.code_steps')), filesRowWhenBySee, wrap(adminServeStepFile('attachment')));
apiRouter.get('/admin/llm-calls', wrap(requirePermission('screen.llm_calls', 'screen.model_testing', 'see.llm_calls')), oneClientWhenBySee, wrap(adminListLlmCalls));
apiRouter.get('/admin/llm-calls/:id', wrap(requirePermission('screen.llm_calls', 'screen.model_testing', 'see.llm_calls')), wrap(adminGetLlmCall));
apiRouter.get('/admin/llm-calls/:id/payload', wrap(requirePermission('screen.llm_calls', 'screen.model_testing', 'see.llm_calls')), wrap(adminGetLlmCallPayload));
// The model comparison screen (openspec `admin-model-comparison`): a stored planner turn sent again on another model.
apiRouter.get('/admin/llm-calls/:id/rerun-options', wrap(requirePermission('screen.model_testing')), wrap(adminGetLlmCallRerunOptions));
apiRouter.post('/admin/llm-calls/:id/rerun', wrap(requirePermission('model_testing.rerun')), wrap(adminRerunLlmCall));
apiRouter.get('/admin/llm-calls/:id/reruns', wrap(requirePermission('screen.model_testing')), wrap(adminListLlmCallReruns));
apiRouter.delete('/admin/llm-calls/:id/reruns', wrap(requirePermission('model_testing.remove')), wrap(adminRemoveLlmCallFromTesting));
apiRouter.get('/admin/llm-call-reruns/:runId', wrap(requirePermission('screen.model_testing')), wrap(adminGetLlmCallRerun));
// The rule checks of the model testing tab (openspec `model-comparison-checks`): a Claude Code session reads
// the waiting answers, the request of a turn and one answer, and writes its results; the app calls no model.
// Every answer has a grade of its own and every model a score: no route compares two answers.
apiRouter.get('/admin/llm-call-checks/waiting', wrap(requirePermission('screen.model_testing')), wrap(adminListWaitingAnswers));
apiRouter.get('/admin/llm-call-checks/models', wrap(requirePermission('screen.model_testing')), wrap(adminListModelScores));
apiRouter.get('/admin/llm-call-checks/calls', wrap(requirePermission('screen.model_testing')), wrap(adminListGradedCalls));
apiRouter.get('/admin/llm-call-checks/model', wrap(requirePermission('screen.model_testing')), wrap(adminGetModelChecks));
apiRouter.get('/admin/llm-call-checks/failed', wrap(requirePermission('screen.model_testing')), wrap(adminListFailedAnswers));
apiRouter.get('/admin/llm-call-checks/request/:callId/:turn', wrap(requirePermission('screen.model_testing')), wrap(adminGetCheckRequest));
apiRouter.get('/admin/llm-call-checks/answer/:callId/:turn', wrap(requirePermission('screen.model_testing')), wrap(adminGetAnswerToJudge));
apiRouter.put('/admin/llm-call-checks/answer/:callId/:turn', wrap(requirePermission('model_testing.judge')), wrap(adminWriteAnswerChecks));
apiRouter.put('/admin/llm-call-checks/:id/reviews/:key', wrap(requirePermission('model_testing.judge')), wrap(adminReviewAnswerCheck));
apiRouter.get('/admin/llm-calls/:id/file', wrap(requirePermission('screen.llm_calls', 'screen.model_testing', 'see.llm_calls')), wrap(adminGetCallFile));
apiRouter.get('/admin/llm-calls/:id/file/view', wrap(requirePermission('screen.llm_calls', 'screen.model_testing', 'see.llm_calls')), filesRowWhenBySee, wrap(adminServeCallFile('inline')));
apiRouter.get('/admin/llm-calls/:id/file/download', wrap(requirePermission('screen.llm_calls', 'screen.model_testing', 'see.llm_calls')), filesRowWhenBySee, wrap(adminServeCallFile('attachment')));
apiRouter.get('/admin/llm-stages', wrap(requirePermission('screen.llm_stages')), wrap(adminListLlmStages));
apiRouter.get('/admin/agent-types/:agentType', wrap(requirePermission('screen.agent_types')), wrap(adminGetAgentType));
apiRouter.get('/admin/agent-types/:agentType/documents', wrap(requirePermission('screen.agent_types')), wrap(adminGetAgentTypeDocuments));
apiRouter.get('/admin/agent-types/:agentType/stages', wrap(requirePermission('screen.agent_types')), wrap(adminGetAgentTypeStages));
apiRouter.get('/admin/agent-types/:agentType/functions', wrap(requirePermission('screen.agent_types')), wrap(adminGetAgentTypeFunctions));
apiRouter.get('/admin/agent-types/:agentType/checks', wrap(requirePermission('screen.agent_types')), wrap(adminGetAgentTypeChecks));
apiRouter.get('/admin/agent-types/:agentType/tools', wrap(requirePermission('screen.agent_types')), wrap(adminGetAgentTypeTools));
apiRouter.get('/admin/agent-types/:agentType/judge', wrap(requirePermission('screen.agent_types')), wrap(adminGetAgentTypeJudge));
apiRouter.put('/admin/agent-types/:agentType/judge', wrap(requirePermission('agent_types.judge_mode')), wrap(adminSetAgentTypeJudgeMode));
apiRouter.get('/admin/agent-types/:agentType/models', wrap(requirePermission('screen.agent_types')), wrap(adminGetAgentTypeModels));
apiRouter.put('/admin/agent-types/:agentType/models/purpose', wrap(requirePermission('agent_types.models')), wrap(adminSetAgentTypePurposeModel));
apiRouter.put('/admin/agent-types/:agentType/models/purpose/backup', wrap(requirePermission('agent_types.models')), wrap(adminSetAgentTypePurposeBackupModel));
apiRouter.put('/admin/agent-types/:agentType/models/cache-ttl', wrap(requirePermission('agent_types.models')), wrap(adminSetAgentTypeCacheTtl));
// The WhatsApp forms of the questions with several answers (openspec `whatsapp-question-forms`).
apiRouter.get('/admin/agent-types/:agentType/question-forms', wrap(requirePermission('screen.agent_types')), wrap(adminGetQuestionForms));
apiRouter.put('/admin/agent-types/:agentType/question-forms/:formKey', wrap(requirePermission('agent_types.forms')), wrap(adminSetQuestionForm));
apiRouter.get('/admin/wa-senders', wrap(requirePermission('screen.accountants', 'screen.twilio')), wrap(adminListWaSenders));
apiRouter.post('/admin/wa-senders', wrap(requirePermission('wa.assign')), wrap(adminUpsertWaSender));
apiRouter.post('/admin/wa-senders/provision', wrap(requirePermission('wa.buy')), wrap(adminProvisionWaSender));
apiRouter.get('/admin/wa-senders/:agentInstanceId/status', wrap(requirePermission('screen.accountants', 'screen.twilio')), wrap(adminGetWaSenderStatus));
apiRouter.get('/admin/wa-senders/:agentInstanceId/display-name-default', wrap(requirePermission('screen.accountants', 'screen.twilio')), wrap(adminGetWaDisplayNameDefault));
apiRouter.delete('/admin/wa-senders/:agentInstanceId', wrap(requirePermission('wa.detach')), wrap(adminDeleteWaSender));
apiRouter.post('/admin/wa-senders/:agentInstanceId/release', wrap(requirePermission('wa.release')), wrap(adminReleaseWaSender));
apiRouter.get('/admin/wa-numbers', wrap(requirePermission('screen.accountants', 'screen.twilio')), wrap(adminListWaNumbers));
apiRouter.get('/admin/wa-numbers/orphaned', wrap(requirePermission('screen.accountants', 'screen.twilio')), wrap(adminListOrphanedWaNumbers));
apiRouter.post('/admin/wa-numbers/release', wrap(requirePermission('wa.release')), wrap(adminReleaseOrphanedWaNumber));
apiRouter.get('/admin/wa-templates', wrap(requirePermission('screen.accountants', 'screen.twilio')), wrap(adminListWaTemplates));
apiRouter.post('/admin/wa-templates', wrap(requirePermission('wa.templates')), wrap(adminCreateWaTemplate));
apiRouter.delete('/admin/wa-templates/:id', wrap(requirePermission('wa.templates')), wrap(adminDeleteWaTemplate));

// Account-level routes shared by every agent (mailbox, monday connection).
apiRouter.use(accountRouter);

// The agent workspace (clients, documents, files, conversation), shared with
// the monday mount in monday.ts. Agent-scoped under /agents/:agentId.
// Every GET under this mount is served to read-only staff viewers
// (viewerReadOnlyGate lets only GET /agents* through for them): a new GET
// route that changes anything must check `req.viewerRole` itself. A limited
// admin who views as the accountant (adminViewerGate) is served a request here
// and on the account routes only when permissions/viewAsMap.ts has a row for
// it: a new route gets its row in the same commit.
apiRouter.get('/agents', wrap(listAgents));
apiRouter.use('/agents/:agentId', wrap(resolveAgentInstance), workspaceRouter);

// Terminal error handler for this router: log and return JSON instead of Express's HTML error page.
apiRouter.use(((err: unknown, _req, res, _next) => {
  logger.error('api error', err);
  res.status(500).json({ error: 'Internal server error.' });
}) as import('express').ErrorRequestHandler);
