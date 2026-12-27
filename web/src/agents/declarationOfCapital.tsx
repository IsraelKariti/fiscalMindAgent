import type { MessageChannel } from '../api';
import { isDeclined, isOverdueStopped } from '../format';
import { ClientHeader } from '../components/ClientHeader';
import { ClientImportSettings } from '../components/ClientSourcesSettings';
import { TestClientForm } from '../components/TestClientForm';
import { TaxAdvisorBackfillPanel } from '../components/TaxAdvisorBackfillPanel';
import { WhatsAppCard } from '../components/WhatsAppCard';
import { DocumentsCard } from '../components/DocumentsCard';
import { TeamQuestionsTab } from '../components/TeamQuestionsTab';
import { CostCard } from '../components/CostCard';
import { CostGraphCard } from '../components/CostGraphCard';
import { QuestionnaireCard } from '../components/QuestionnaireCard';
import { StatTiles } from '../components/StatTiles';
import { Timeline } from '../components/Timeline';
import { DashboardCharts } from '../components/charts/DashboardCharts';
import type { AgentTypeUI, ClientTab } from './types';

/** WhatsApp is the only client channel — no email surfaces anywhere. */
const CHANNELS: readonly MessageChannel[] = ['whatsapp'];

/** The collector workspace tabs; the annual report agent reuses them without the questionnaire tab (agents/annualReport.tsx). */
export const clientTabs: ClientTab[] = [
  {
    id: 'conversation',
    labelKey: 'tabConversation',
    permission: 'see.conversation',
    render: (ctx) => (
      <div className="tab-pane tab-pane-fill" role="tabpanel">
        <Timeline
          clientId={ctx.client.id}
          messages={ctx.messages}
          files={ctx.files}
          channels={CHANNELS}
          nextScheduled={ctx.nextScheduled}
          goalStatus={ctx.client.goal_status}
          paused={ctx.client.paused}
          overdueStopped={isOverdueStopped(ctx.client)}
          declined={isDeclined(ctx.client)}
          activity={ctx.activity}
          waitingReason={ctx.client.waiting_reason ?? null}
          failedReason={ctx.client.draft_failed_reason ?? null}
          waitingFor={ctx.teamQuestions.find((q) => q.closedAt === null)?.toName ?? null}
          onOpenQuestions={() => ctx.showTab('questions')}
          readOnly={ctx.readOnly}
          focusedMessageId={ctx.focusedMessageId}
          focusedFileId={ctx.focusedFileId}
          onFocusedMessageShown={ctx.clearFocusedMessage}
          onRetryDraft={async () => {
            await ctx.api.retryDraft(ctx.client.id);
            // The server restamped the drafting state — refetch so the placeholder
            // swaps back to "drafting…" immediately.
            await ctx.load();
          }}
          onSendNow={async () => {
            await ctx.api.sendScheduledNow(ctx.client.id);
            // The SSE tick also fires, but refetch right away so the bubble reflects the send.
            await ctx.load();
          }}
          onRetrySend={async () => {
            await ctx.api.retrySend(ctx.client.id);
            await ctx.load();
          }}
          onTogglePause={async (paused) => {
            await ctx.api.setPaused(ctx.client.id, paused);
            // Pausing holds the schedule / resuming restores or redrafts it — refresh right away.
            await ctx.load();
          }}
        />
      </div>
    ),
  },
  {
    id: 'dashboard',
    labelKey: 'tabDashboard',
    permission: 'see.client_dashboard',
    render: (ctx) => (
      <div className="tab-pane tab-pane-dashboard" role="tabpanel">
        <StatTiles
          documents={ctx.documents}
          messages={ctx.messages}
          nextScheduled={ctx.nextScheduled}
          goalStatus={ctx.client.goal_status}
          paused={ctx.client.paused}
          dueDate={ctx.client.agent_fields?.due_date ?? null}
          overdueStopped={isOverdueStopped(ctx.client)}
          declined={isDeclined(ctx.client)}
        />
        <DashboardCharts
          documents={ctx.documents}
          messages={ctx.messages}
          files={ctx.files}
          nextScheduled={ctx.nextScheduled}
        />
      </div>
    ),
  },
  {
    id: 'documents',
    labelKey: 'tabDocuments',
    permission: 'see.documents',
    render: (ctx) => {
      return (
        <div className="tab-pane panel-stack" role="tabpanel">
          <DocumentsCard
            clientId={ctx.client.id}
            documents={ctx.documents}
            files={ctx.files}
            capital
            readOnly={ctx.readOnly || ctx.viewer}
            onFocusMessage={ctx.focusMessage}
            onFocusFile={ctx.focusFile}
            onChanged={async () => {
              // A document change can flip goal_status and (re)schedule messages — refresh everything.
              await ctx.load();
              await ctx.onClientUpdated();
            }}
          />
        </div>
      );
    },
  },
  {
    // The agent's questions to the team (openspec `team-questions`): every
    // viewer may close one, so neither readOnly nor viewer hides the controls
    // (a deleted client's read-only view does).
    id: 'questions',
    labelKey: 'tabQuestions',
    permission: 'see.team_questions',
    badge: (ctx) => ctx.teamQuestions.filter((q) => q.closedAt === null).length,
    render: (ctx) => (
      <div className="tab-pane panel-stack" role="tabpanel">
        <TeamQuestionsTab
          clientId={ctx.client.id}
          questions={ctx.teamQuestions}
          messages={ctx.messages}
          readOnly={ctx.readOnly}
          onFocusMessage={ctx.focusMessage}
          onClosed={async () => {
            // The server already woke the agent; refresh so the card and the badge update now.
            await ctx.load();
            await ctx.onClientUpdated();
          }}
        />
      </div>
    ),
  },
  {
    id: 'details',
    labelKey: 'tabDetails',
    permission: 'see.client_details',
    render: (ctx) => (
      <div className="tab-pane panel-stack" role="tabpanel">
        <ClientHeader
          client={ctx.client}
          withDueDate
          readOnly={ctx.readOnly || ctx.viewer}
          onSaved={async (updated) => {
            ctx.setClient(updated);
            await ctx.onClientUpdated();
          }}
        />
        <WhatsAppCard
          client={ctx.client}
          readOnly={ctx.readOnly || ctx.viewer}
          onSaved={async (updated) => {
            ctx.setClient(updated);
            // Toggling the channel re-plans the next message — refresh the schedule too.
            await ctx.load();
            await ctx.onClientUpdated();
          }}
        />
      </div>
    ),
  },
  {
    // Admin view-as only (openspec `admin-questionnaire-tab`): the form the
    // client filled before the conversation, as stored at enrollment.
    id: 'questionnaire',
    labelKey: 'tabQuestionnaire',
    permission: 'see.questionnaire_form',
    adminOnly: true,
    render: (ctx) => (
      <div className="tab-pane panel-stack" role="tabpanel">
        <QuestionnaireCard client={ctx.client} />
      </div>
    ),
  },
  {
    // Admin view-as only (openspec `admin-cost-tab`): where the client's LLM
    // spend went — totals, per call type, per model, per day, costliest calls.
    id: 'cost',
    labelKey: 'tabCost',
    permission: 'see.cost',
    adminOnly: true,
    render: (ctx) => (
      <div className="tab-pane tab-pane-dashboard" role="tabpanel">
        <CostCard clientId={ctx.client.id} messages={ctx.messages} />
      </div>
    ),
  },
  {
    // Admin view-as only (openspec `admin-cost-graph-tab`): the client's LLM
    // spend over time, filtered by type / model / range, grouped by day /
    // week / month, read as cost / calls / tokens; a clicked bucket lists its calls.
    id: 'cost-graph',
    labelKey: 'tabCostGraph',
    permission: 'see.cost',
    adminOnly: true,
    render: (ctx) => (
      <div className="tab-pane tab-pane-dashboard" role="tabpanel">
        <CostGraphCard clientId={ctx.client.id} />
      </div>
    ),
  },
];

/**
 * The declaration-of-capital collector's workspace UI: conversation, dashboard,
 * the capital documents tab — status groups (intake בבירור → נדרש → באימות →
 * אומת), verification badges/reasons and the not-required quotes — and the
 * client details. The server seeds every client's
 * checklist from the hardcoded catalog, and the whole flow lives on the monday
 * board (import sources + kickoff webhook), so there is no manual add-client
 * button. Clients are keyed by their phone column (phone-keyed source mapping).
 */
export const declarationOfCapitalUI: AgentTypeUI = {
  agentType: 'declaration_of_capital',
  importOnlyClients: true,
  channels: CHANNELS,
  // No portal-credential columns (ת"ז / user code): the declarations board
  // carries links, not identity — the ת"ז comes off the linked CRM card at
  // kickoff (agent_fields.id_number).
  settingsPanel: () => (
    <ClientImportSettings keyKind="phone" withStatusColumn withDeclarationColumns withSheets={false} withImportScan={false} />
  ),
  settingsPanelTabKey: 'settingsTabConnections',
  // Admin view-as only (openspec `admin-test-client`): a hand-filled test client.
  // The advisor re-read (openspec `client-tax-advisor`) sits under the form on the same tab.
  adminTestPanel: ({ onCreated }) => (
    <>
      <TestClientForm onCreated={onCreated} />
      <TaxAdvisorBackfillPanel />
    </>
  ),
  nameKey: 'agentDeclarationOfCapitalName',
  descriptionKey: 'agentDeclarationOfCapitalDesc',
  icon: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 3 8.5 4.5H3.5z" />
      <line x1="4" y1="21" x2="20" y2="21" />
      <line x1="6" y1="18" x2="6" y2="11" />
      <line x1="10" y1="18" x2="10" y2="11" />
      <line x1="14" y1="18" x2="14" y2="11" />
      <line x1="18" y1="18" x2="18" y2="11" />
    </svg>
  ),
  clientTabs,
};
