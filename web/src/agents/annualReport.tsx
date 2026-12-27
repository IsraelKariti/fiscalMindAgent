import type { MessageChannel } from '../api';
import { AnswersCard } from '../components/AnswersCard';
import { ClientImportSettings } from '../components/ClientSourcesSettings';
import { TaxAdvisorBackfillPanel } from '../components/TaxAdvisorBackfillPanel';
import { TestClientForm } from '../components/TestClientForm';
import { clientTabs as collectorTabs } from './declarationOfCapital';
import type { AgentTypeUI, ClientTab } from './types';

/** WhatsApp is the only client channel — no email surfaces anywhere. */
const CHANNELS: readonly MessageChannel[] = ['whatsapp'];

/**
 * The answers tab (openspec `client-answers-tab`): the agent's predefined
 * intake questions with what the client answered in the chat. Open to the
 * accountant, a staff viewer and an admin — it is the client's own data, like
 * the documents tab.
 */
const answersTab: ClientTab = {
  id: 'answers',
  labelKey: 'tabAnswers',
  permission: 'see.answers',
  render: (ctx) => (
    <div className="tab-pane panel-stack" role="tabpanel">
      <AnswersCard clientId={ctx.client.id} messages={ctx.messages} focusMessage={ctx.focusMessage} />
    </div>
  ),
};

/**
 * The collector tabs without the questionnaire tab — this agent's clients
 * fill no form before the conversation — and with the answers tab right
 * after the client details.
 */
const clientTabs: ClientTab[] = collectorTabs
  .filter((tab) => tab.id !== 'questionnaire')
  .flatMap((tab) => (tab.id === 'details' ? [tab, answersTab] : [tab]));

/**
 * The annual report collector's workspace UI (openspec `annual-report-agent`):
 * the same workspace as the declaration of capital — conversation, dashboard,
 * documents, team questions, client details, cost — plus the answers tab.
 * Clients come from the monday board (kickoff webhook) and are keyed by their
 * phone column; the board mapping has no questionnaire link, and the admin's
 * test client form has no questionnaire block.
 */
export const annualReportUI: AgentTypeUI = {
  agentType: 'annual_report_assistant',
  importOnlyClients: true,
  channels: CHANNELS,
  settingsPanel: () => (
    <ClientImportSettings keyKind="phone" withStatusColumn withDeclarationColumns withFormLink={false} withSheets={false} withImportScan={false} />
  ),
  settingsPanelTabKey: 'settingsTabConnections',
  // Admin view-as only (openspec `admin-test-client`): a hand-filled test client.
  adminTestPanel: ({ onCreated }) => (
    <>
      <TestClientForm onCreated={onCreated} withQuestionnaire={false} />
      <TaxAdvisorBackfillPanel />
    </>
  ),
  nameKey: 'agentAnnualReportName',
  descriptionKey: 'agentAnnualReportDesc',
  icon: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <line x1="9" y1="13" x2="15" y2="13" />
      <line x1="9" y1="17" x2="13" y2="17" />
    </svg>
  ),
  clientTabs,
};
