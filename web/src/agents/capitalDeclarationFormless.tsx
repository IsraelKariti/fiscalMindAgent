import type { MessageChannel } from '../api';
import { ClientImportSettings } from '../components/ClientSourcesSettings';
import { TaxAdvisorBackfillPanel } from '../components/TaxAdvisorBackfillPanel';
import { TestClientForm } from '../components/TestClientForm';
import { clientTabs as collectorTabs } from './declarationOfCapital';
import type { AgentTypeUI, ClientTab } from './types';

/** WhatsApp is the only client channel — no email surfaces anywhere. */
const CHANNELS: readonly MessageChannel[] = ['whatsapp'];

/**
 * The collector tabs without the questionnaire tab: this agent's clients fill
 * no form before the conversation. The answer to each question of the agent is
 * the decision of its document line, with the client's quote, on the documents
 * tab — so there is no answers tab either.
 */
const clientTabs: ClientTab[] = collectorTabs.filter((tab) => tab.id !== 'questionnaire');

/**
 * The formless capital declaration collector's workspace UI (openspec
 * `capital-declaration-formless`): the workspace of the declaration of capital
 * — conversation, dashboard, documents, team questions, client details, cost —
 * with no trace of a form. Clients come from the monday board (kickoff
 * webhook) and are keyed by their phone column; the board mapping has no
 * questionnaire link, and the admin's test client form has no questionnaire
 * block.
 */
export const capitalDeclarationFormlessUI: AgentTypeUI = {
  agentType: 'capital_declaration_formless',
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
  nameKey: 'agentCapitalDeclarationFormlessName',
  descriptionKey: 'agentCapitalDeclarationFormlessDesc',
  // The capital declaration's building, with a speech bubble: the list is settled in the conversation.
  icon: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 4 6.5 3.5h-13z" />
      <line x1="3" y1="18" x2="15" y2="18" />
      <line x1="5" y1="15" x2="5" y2="10.5" />
      <line x1="9" y1="15" x2="9" y2="10.5" />
      <line x1="13" y1="15" x2="13" y2="10.5" />
      <path d="M17 13h4v5h-2l-2 2z" />
    </svg>
  ),
  clientTabs,
};
