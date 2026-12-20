import { useEffect, useState, type ReactNode } from 'react';
import { type EmailSenderStatus, type MailboxStatus, type WaSenderStatus } from '../api';
import { useWorkspaceApi } from '../agents/ApiContext';
import type { MessageStringKey } from '../agents/types';
import { useT } from '../i18n';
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

  // The agent panel gets its own tab only when the agent type asks for one.
  const tabbed = !viewerOnly && agentPanel != null && agentPanelTabKey != null;
  // The admin-only test tab exists only under view-as; a remembered 'test'
  // falls back to the general tab in the accountant's own session.
  const testTab = !viewerOnly && Boolean(impersonating) && adminTestPanel != null;
  // Same rule for the admin-only analytics tab.
  const analyticsTab = !viewerOnly && Boolean(impersonating) && adminAnalyticsPanel != null;
  // Same rule for the admin-only documents tab.
  const documentsTab = !viewerOnly && Boolean(impersonating) && adminDocumentsPanel != null;
  // Survives a refresh alongside fm.lastView, so the user lands back on the same tab.
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    if (viewerOnly) return 'dashboard';
    const stored = sessionStorage.getItem('fm.settingsTab');
    if (stored === 'dashboard') return 'dashboard';
    if (stored === 'agent' && tabbed) return 'agent';
    if (stored === 'staff') return 'staff';
    if (stored === 'test' && testTab) return 'test';
    if (stored === 'analytics' && analyticsTab) return 'analytics';
    if (stored === 'documents' && documentsTab) return 'documents';
    return 'general';
  });
  useEffect(() => {
    sessionStorage.setItem('fm.settingsTab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (viewerOnly) return;
    wsApi.waSenderStatus().then(setWaSender).catch(() => setWaSender({ assigned: false, phoneNumber: null }));
  }, [wsApi, viewerOnly]);

  useEffect(() => {
    if (viewerOnly) return;
    wsApi.emailSender().then(setEmailSender).catch(() => setEmailSender({ assigned: false, emailAddress: null }));
  }, [wsApi, viewerOnly]);

  // Prefer the agent's own admin-assigned address; fall back to the legacy account mailbox.
  const address = (emailSender?.assigned ? emailSender.emailAddress : null) ?? (mailbox?.claimed ? mailbox.emailAddress : null);

  const tabItems: TabLineItem[] = [
    ...(!viewerOnly ? [{ id: 'general', label: t.settingsTabGeneral }] : []),
    ...(tabbed ? [{ id: 'agent', label: t[agentPanelTabKey!] }] : []),
    ...(!viewerOnly ? [{ id: 'staff', label: t.settingsTabStaff }] : []),
    ...(testTab ? [{ id: 'test', label: t.settingsTabTest, adminOnly: true }] : []),
    ...(analyticsTab ? [{ id: 'analytics', label: t.settingsTabAnalytics, adminOnly: true }] : []),
    ...(documentsTab ? [{ id: 'documents', label: t.settingsTabDocuments, adminOnly: true }] : []),
    { id: 'dashboard', label: t.navDashboard },
  ];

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
      {activeTab === 'dashboard' ? (
        dashboard
      ) : tabbed && activeTab === 'agent' ? (
        agentPanel
      ) : !viewerOnly && activeTab === 'staff' ? (
        <StaffSettings />
      ) : testTab && activeTab === 'test' ? (
        adminTestPanel
      ) : analyticsTab && activeTab === 'analytics' ? (
        adminAnalyticsPanel
      ) : documentsTab && activeTab === 'documents' ? (
        adminDocumentsPanel
      ) : (
        <>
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

          {!tabbed && agentPanel}
        </>
      )}
      </div>
    </div>
  );
}
