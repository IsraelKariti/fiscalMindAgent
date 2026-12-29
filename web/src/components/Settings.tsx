import { useEffect, useState, type ReactNode } from 'react';
import { type EmailSenderStatus, type MailboxStatus, type WaSenderStatus } from '../api';
import { useViewer, useWorkspaceApi } from '../agents/ApiContext';
import type { MessageStringKey } from '../agents/types';
import { useT } from '../i18n';
import { useSampleOpenTab } from '../sample/sampleContext';
import { CopyButton } from './CopyButton';
import { SettingsGroup, SettingsRow } from './SettingsUI';
import { StaffSettings } from './StaffSettings';
import { TabLine, type TabLineItem } from './TabLine';

interface Props {
  /** Legacy account mailbox — shown as a fallback for instances that predate admin-assigned addresses. */
  mailbox: MailboxStatus | null;
  /** The agent's dashboard (Overview), shown as the last tab. */
  dashboard: ReactNode;
  /** The active agent type's own settings section (AgentTypeUI.settingsPanel), if it has one. */
  agentPanel?: ReactNode;
  /** When set (AgentTypeUI.settingsPanelTabKey), agentPanel gets its own tab instead of rendering inline. */
  agentPanelTabKey?: MessageStringKey;
  /** Agent without an email channel (AgentTypeUI.channels): no mailbox to show. */
  hideMailbox?: boolean;
  /**
   * The admin-only test tab (openspec `admin-test-client`), rendered only
   * while an admin views the workspace as the accountant (`impersonating`).
   */
  adminTestPanel?: ReactNode;
  /** The admin-only analytics tab (openspec `discarded-message-analytics`), rendered under view-as only, after the test tab. */
  adminAnalyticsPanel?: ReactNode;
  /** The admin-only documents tab (openspec `document-cost-analytics`), rendered under view-as only, after the analytics tab. */
  adminDocumentsPanel?: ReactNode;
  impersonating?: boolean;
  /**
   * A staff viewer (openspec `accountant-employee-access`): only the dashboard
   * tab exists — no general, agent, test or staff tab, and none of their data
   * is fetched.
   */
  viewerOnly?: boolean;
}

type Tab = 'general' | 'agent' | 'staff' | 'test' | 'analytics' | 'documents' | 'dashboard';

const TAB_ORDER: readonly Tab[] = ['general', 'agent', 'staff', 'test', 'analytics', 'documents', 'dashboard'];

/**
 * The permissions that open a tab of this screen (openspec
 * `granular-permissions`). A limited admin with none of them has no settings
 * screen: the workspace hides its menu item.
 */
export const SETTINGS_TAB_KEYS = [
  'see.settings_connections',
  'see.settings_client_sources',
  'see.settings_staff',
  'ws.test_client.add',
  'ws.tax_advisor.reread',
  'see.message_analytics',
  'see.document_cost',
  'see.agent_dashboard',
] as const;

export function Settings({
  mailbox,
  dashboard,
  agentPanel,
  agentPanelTabKey,
  hideMailbox,
  adminTestPanel,
  adminAnalyticsPanel,
  adminDocumentsPanel,
  impersonating,
  viewerOnly = false,
}: Props) {
  const { t } = useT();
  const [waSender, setWaSender] = useState<WaSenderStatus | null>(null);
  const [emailSender, setEmailSender] = useState<EmailSenderStatus | null>(null);
  const wsApi = useWorkspaceApi();
  // A limited admin (openspec `granular-permissions`): each tab shows, and its
  // requests are sent, only with its permission. For everybody else `can` is always true.
  const { can, canAny } = useViewer();
  const seeConnections = can('see.settings_connections');
  // The agent panel holds the connections and the client sources: either row opens it.
  const seeAgentPanel = canAny('see.settings_connections', 'see.settings_client_sources');

  // The agent panel gets its own tab only when the agent type asks for one.
  const tabbed = !viewerOnly && agentPanel != null && agentPanelTabKey != null;
  const agentTab = tabbed && seeAgentPanel;
  // The general tab: the agent's own addresses, and the agent panel when it has no tab of its own.
  const generalTab = !viewerOnly && (seeConnections || (!tabbed && agentPanel != null && seeAgentPanel));
  const staffTab = !viewerOnly && can('see.settings_staff');
  // The admin-only test tab exists only under view-as; a remembered 'test'
  // falls back to the general tab in the accountant's own session.
  const testTab = !viewerOnly && Boolean(impersonating) && adminTestPanel != null && canAny('ws.test_client.add', 'ws.tax_advisor.reread');
  // Same rule for the admin-only analytics tab.
  const analyticsTab = !viewerOnly && Boolean(impersonating) && adminAnalyticsPanel != null && can('see.message_analytics');
  // Same rule for the admin-only documents tab.
  const documentsTab = !viewerOnly && Boolean(impersonating) && adminDocumentsPanel != null && can('see.document_cost');
  const dashboardTab = can('see.agent_dashboard');
  const shown: Record<Tab, boolean> = {
    general: generalTab,
    agent: agentTab,
    staff: staffTab,
    test: testTab,
    analytics: analyticsTab,
    documents: documentsTab,
    dashboard: dashboardTab,
  };
  // Survives a refresh alongside fm.lastView, so the user lands back on the same tab.
  // A remembered tab that is not shown falls back to the first tab that is.
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const stored = TAB_ORDER.find((tab) => tab === sessionStorage.getItem('fm.settingsTab'));
    if (stored && shown[stored]) return stored;
    return TAB_ORDER.find((tab) => shown[tab]) ?? 'general';
  });
  useEffect(() => {
    sessionStorage.setItem('fm.settingsTab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (viewerOnly || !seeConnections) return;
    wsApi.waSenderStatus().then(setWaSender).catch(() => setWaSender({ assigned: false, phoneNumber: null }));
  }, [wsApi, viewerOnly, seeConnections]);

  useEffect(() => {
    if (viewerOnly || !seeConnections) return;
    wsApi.emailSender().then(setEmailSender).catch(() => setEmailSender({ assigned: false, emailAddress: null }));
  }, [wsApi, viewerOnly, seeConnections]);

  // Prefer the agent's own admin-assigned address; fall back to the legacy account mailbox.
  const address = (emailSender?.assigned ? emailSender.emailAddress : null) ?? (mailbox?.claimed ? mailbox.emailAddress : null);

  // `permission` names the tab for the sample of the app (openspec `visual-permissions`).
  // The test tab opens with either of two permissions; the sample names it by the first, the test client form.
  const tabItems: TabLineItem[] = [
    ...(generalTab ? [{ id: 'general', label: t.settingsTabGeneral, permission: 'see.settings_connections' }] : []),
    ...(agentTab ? [{ id: 'agent', label: t[agentPanelTabKey!], permission: 'see.settings_client_sources' }] : []),
    ...(staffTab ? [{ id: 'staff', label: t.settingsTabStaff, permission: 'see.settings_staff' }] : []),
    ...(testTab ? [{ id: 'test', label: t.settingsTabTest, adminOnly: true, permission: 'ws.test_client.add' }] : []),
    ...(analyticsTab ? [{ id: 'analytics', label: t.settingsTabAnalytics, adminOnly: true, permission: 'see.message_analytics' }] : []),
    ...(documentsTab ? [{ id: 'documents', label: t.settingsTabDocuments, adminOnly: true, permission: 'see.document_cost' }] : []),
    ...(dashboardTab ? [{ id: 'dashboard', label: t.navDashboard, permission: 'see.agent_dashboard' }] : []),
  ];
  // The bar above the sample names the open tab.
  useSampleOpenTab(tabItems.find((tab) => tab.id === activeTab)?.permission);

  return (
    <div
      className={`client-view settings-page settings-page-tabbed${
        activeTab === 'dashboard' || activeTab === 'analytics' || activeTab === 'documents' ? ' settings-page-dashboard' : ''
      }`}
    >
      <header className="settings-header">
        <h2>{t.settingsTitle}</h2>
      </header>

      {/* The tabs draw on the workspace top line, next to the agent picker (openspec `agent-switcher`). */}
      <TabLine ariaLabel={t.settingsTitle} tabs={tabItems} activeId={activeTab} onSelect={(id) => setActiveTab(id as Tab)} />

      <div className="settings-content">
      {dashboardTab && activeTab === 'dashboard' ? (
        dashboard
      ) : agentTab && activeTab === 'agent' ? (
        agentPanel
      ) : staffTab && activeTab === 'staff' ? (
        <StaffSettings />
      ) : testTab && activeTab === 'test' ? (
        adminTestPanel
      ) : analyticsTab && activeTab === 'analytics' ? (
        adminAnalyticsPanel
      ) : documentsTab && activeTab === 'documents' ? (
        adminDocumentsPanel
      ) : !generalTab ? (
        <p className="muted">{t.noPermissionToSee}</p>
      ) : (
        <>
      {seeConnections && (
      <SettingsGroup title={t.settingsGroupChannels}>
        {!hideMailbox && (
          <SettingsRow
            title={t.agentMailbox}
            description={t.agentMailboxDesc}
            control={
              emailSender === null || mailbox === null ? (
                <span className="muted">{t.loading}</span>
              ) : address ? (
                <span className="settings-value" dir="ltr">
                  {address}
                  <CopyButton text={address} />
                </span>
              ) : (
                <span className="muted">{t.agentMailboxNone}</span>
              )
            }
          />
        )}
        <SettingsRow
          title={t.agentWhatsApp}
          description={t.agentWhatsAppDesc}
          control={
            waSender === null ? (
              <span className="muted">{t.loading}</span>
            ) : waSender.assigned ? (
              <span className="settings-value" dir="ltr">
                {waSender.phoneNumber}
              </span>
            ) : (
              <span className="muted">{t.agentWhatsAppNone}</span>
            )
          }
        />
      </SettingsGroup>
      )}

          {!tabbed && agentPanel}
        </>
      )}
      </div>
    </div>
  );
}
