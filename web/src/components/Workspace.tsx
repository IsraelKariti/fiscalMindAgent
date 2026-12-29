import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { agentApi, api, type AgentInstance, type Client, type MailboxStatus, type RequestOpts } from '../api';
import { ClientsRefreshProvider, useViewer, WorkspaceApiProvider } from '../agents/ApiContext';
import { getAgentUI } from '../agents/registry';
import { AgentsHome } from './AgentsHome';
import { hideLimitedNotice, isLimitedNoticeHidden } from './limitedNotice';
import { Sidebar } from './Sidebar';
import { TopLine, TopLineSlotProvider } from './AgentSwitcher';
import { ClientView } from './ClientView';
import { AddClientModal } from './AddClientModal';
import { DeleteClientModal } from './DeleteClientModal';
import { Overview } from './Overview';
import { MessageAnalyticsTab } from './MessageAnalyticsTab';
import { DocumentCostTab } from './DocumentCostTab';
import { Settings, SETTINGS_TAB_KEYS } from './Settings';
import { useT } from '../i18n';
import { useWorkspaceRoute } from './workspaceRoute';

interface Props {
  userEmail: string | null;
  /** The own workspace of a read-only admin who is an accountant (openspec `admin-viewer-permissions`): its addresses start with #/my. */
  ownSide?: boolean;
  /** Set with `ownSide`: goes back to the admin panel. */
  onOpenAdminPanel?: () => void;
  /**
   * Set for a staff viewer (openspec `accountant-employee-access`): the
   * accountant whose workspace this employee reads. Everything is read-only —
   * no add/delete/edit/action controls, Settings shows the dashboard only.
   */
  viewer?: { email: string; name: string | null; hebrewName: string | null } | null;
  /** Set while an admin is impersonating (standalone only). */
  impersonatingEmail?: string | null;
  onStopImpersonating?: () => void;
  /** Absent in the monday iframe — identity belongs to monday, so there is nothing to log out of. */
  onLogout?: () => void;
  /**
   * Locks the shell to one agent type:
   * no agents-home page and no switcher, whatever the account has enabled.
   */
  pinnedAgentType?: string;
  /**
   * Standalone SPA only: keep the workspace position (agent + client) in the
   * URL hash so it is shareable/deep-linkable. monday surfaces leave it off —
   * the iframe URL belongs to monday — and navigate in memory.
   */
  hashRouting?: boolean;
}

/**
 * The signed-in accountant shell: sidebar, client views, dashboard, settings.
 * Auth-agnostic — rendered by the standalone SPA (session cookie) and by the
 * monday custom object (sessionToken transport); the host decides identity and
 * passes what the shell may show.
 */
export function Workspace({
  userEmail,
  ownSide,
  onOpenAdminPanel,
  viewer,
  impersonatingEmail,
  onStopImpersonating,
  onLogout,
  pinnedAgentType,
  hashRouting,
}: Props) {
  const { t } = useT();
  // A limited admin who views this workspace as the accountant (openspec
  // `granular-permissions`): each item shows, and its request is sent, only
  // with its permission. For everybody else `can` is always true.
  const { can, canAny, limited } = useViewer();
  // He can hide the "limited access" notice for good (openspec
  // `dismiss-limited-access-notice`): one choice per person and browser, shared
  // with the badge of the admin panel.
  const [limitedNoticeHidden, setLimitedNoticeHidden] = useState(() => isLimitedNoticeHidden(userEmail));
  useEffect(() => setLimitedNoticeHidden(isLimitedNoticeHidden(userEmail)), [userEmail]);
  const canSeeClients = can('see.clients');
  const canSeeConnections = can('see.settings_connections');
  // With no tab of the settings screen allowed, the screen has nothing to show.
  const canOpenSettings = canAny(...SETTINGS_TAB_KEYS);
  const [agents, setAgents] = useState<AgentInstance[] | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [mailbox, setMailbox] = useState<MailboxStatus | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Client | null>(null);
  // Admin view-as only (openspec `soft-delete-clients`): the sidebar lists the
  // instance's deleted clients instead of the live roster. Never offered to
  // the accountant's own session (the API answers 403 anyway).
  const [showDeleted, setShowDeleted] = useState(false);
  const canShowDeleted = Boolean(impersonatingEmail) && canSeeClients && can('see.deleted_clients');
  // The tabs slot of the top line (openspec `agent-switcher`): the open screen draws its tabs into it.
  const [topLineSlot, setTopLineSlot] = useState<HTMLElement | null>(null);

  // Which agent workspace this shell shows and which view is open, driven by
  // the route (URL hash on standalone, in-memory on monday — workspaceRoute.ts).
  // Impersonation prefixes /as/:email so the link names whose workspace it is;
  // the own workspace of a read-only admin prefixes /my.
  const hashBase = useMemo(
    () => (hashRouting ? (impersonatingEmail ? ['as', impersonatingEmail] : ownSide ? ['my'] : []) : null),
    [hashRouting, impersonatingEmail, ownSide],
  );
  const [route, navigate, replaceRoute] = useWorkspaceRoute(hashBase);
  // Callbacks that outlive a render (loadClients) read the route through this.
  const routeRef = useRef(route);
  routeRef.current = route;
  const agentId = 'agentId' in route ? route.agentId : null;
  const agent = (agentId && agents?.find((a) => a.id === agentId)) || null;

  useEffect(() => {
    api
      .listAgents()
      .then(({ agents: list }) => setAgents(list))
      .catch(console.error);
  }, []);

  // Boot (or a link to an agent this account doesn't have) auto-enters one —
  // the pinned type, the remembered one, else the first. The agents-home grid
  // is never a landing page; multi-agent accounts reach it only via the
  // sidebar's "my agents" item.
  useEffect(() => {
    if (!agents) return;
    if (route.kind !== 'boot' && (!agentId || agents.some((a) => a.id === agentId))) return;
    const pick = pinnedAgentType
      ? (agents.find((a) => a.agentType === pinnedAgentType) ?? agents[0] ?? null)
      : (agents.find((a) => a.id === sessionStorage.getItem('fm.lastAgentId')) ?? agents[0] ?? null);
    replaceRoute(pick ? { kind: 'agent', agentId: pick.id } : { kind: 'home' });
  }, [agents, route.kind, agentId, pinnedAgentType, replaceRoute]);
  useEffect(() => {
    if (agent) sessionStorage.setItem('fm.lastAgentId', agent.id);
  }, [agent]);
  // Entering another agent drops the previous roster while the new one loads.
  useEffect(() => {
    setClients([]);
  }, [agentId]);
  useEffect(() => {
    if (!canShowDeleted) setShowDeleted(false);
  }, [canShowDeleted]);

  const enterAgent = (next: AgentInstance) => {
    navigate({ kind: 'agent', agentId: next.id });
  };

  const wsApi = useMemo(() => (agent ? agentApi(agent.id) : null), [agent]);
  const agentUI = getAgentUI(agent?.agentType ?? '');
  // Per-agent so switching agents restores each one's last viewed client.
  const lastClientKey = agent ? `fm.lastClientId.${agent.id}` : null;

  const loadClients = useCallback(async (opts?: RequestOpts) => {
    if (!wsApi || !lastClientKey) return;
    // Without the client list row the request is not sent: the list stays empty.
    if (!canSeeClients) return;
    const { clients: list } = showDeleted ? await wsApi.listDeletedClients(opts) : await wsApi.listClients(opts);
    setClients(list);
    // An agent-level route — and a link to a client that no longer exists —
    // resolves to the screen viewed before a refresh: settings (which owns the
    // dashboard tab) or the last client if it still exists. 'overview' is the
    // pre-merge name for the dashboard — map it to its new home.
    const current = routeRef.current;
    if (current.kind !== 'agent' && current.kind !== 'client') return;
    if (current.kind === 'client' && list.some((c) => c.id === current.clientId)) return;
    const lastView = sessionStorage.getItem('fm.lastView');
    if (canOpenSettings && (lastView === 'overview' || lastView === 'settings')) {
      if (lastView === 'overview') sessionStorage.setItem('fm.settingsTab', 'dashboard');
      replaceRoute({ kind: 'settings', agentId: current.agentId });
      return;
    }
    const stored = sessionStorage.getItem(lastClientKey);
    const restored = stored && list.some((c) => c.id === stored) ? stored : list[0]?.id;
    if (restored) replaceRoute({ kind: 'client', agentId: current.agentId, clientId: restored });
    else if (current.kind === 'client') replaceRoute({ kind: 'agent', agentId: current.agentId });
  }, [wsApi, lastClientKey, replaceRoute, showDeleted, canSeeClients, canOpenSettings]);

  // A route to a part this viewer may not see (a pasted link, the back button)
  // falls back to a part he may see. Never runs for a viewer who sees everything.
  useEffect(() => {
    if (route.kind === 'client' && !canSeeClients) {
      replaceRoute(canOpenSettings ? { kind: 'settings', agentId: route.agentId } : { kind: 'agent', agentId: route.agentId });
    } else if (route.kind === 'agent' && !canSeeClients && canOpenSettings) {
      replaceRoute({ kind: 'settings', agentId: route.agentId });
    } else if (route.kind === 'settings' && !canOpenSettings) {
      const first = clients[0];
      replaceRoute(first ? { kind: 'client', agentId: route.agentId, clientId: first.id } : { kind: 'agent', agentId: route.agentId });
    }
  }, [route, canSeeClients, canOpenSettings, clients, replaceRoute]);

  useEffect(() => {
    if (route.kind === 'client' && lastClientKey) sessionStorage.setItem(lastClientKey, route.clientId);
    if (route.kind === 'client' || route.kind === 'settings')
      sessionStorage.setItem('fm.lastView', route.kind);
  }, [route, lastClientKey]);

  useEffect(() => {
    loadClients().catch(console.error);
  }, [loadClients]);
  // Server-pushed roster refresh: the API streams a tick whenever this instance
  // gains or loses clients (import scan, daily auto-enroll, another tab), so the
  // sidebar fills the moment enrollment happens — no manual reload.
  useEffect(() => {
    // No list, no stream: its ticks only ask to read the list again.
    if (!wsApi || !canSeeClients) return;
    let events: EventSource | null = null;
    let cancelled = false;
    wsApi.clientsEventsUrl().then((url) => {
      if (cancelled) return;
      events = new EventSource(url);
      // Background: a server tick is not user activity (view-as idle timeout).
      events.onmessage = () => loadClients({ background: true }).catch(console.error);
    });
    return () => {
      cancelled = true;
      events?.close();
    };
  }, [wsApi, loadClients, canSeeClients]);
  // Fire-and-forget variant for deep components (settings panels' "import now").
  const refreshClients = useCallback(() => {
    loadClients().catch(console.error);
  }, [loadClients]);
  useEffect(() => {
    // Account-level: refused for a staff viewer (and never shown to them).
    // The mailbox is one of the connections: not read without their row.
    if (viewer || !canSeeConnections) return;
    api.mailboxStatus().then(setMailbox).catch(console.error);
  }, [viewer, canSeeConnections]);

  const clientDeleted = (client: Client) => {
    setDeleting(null);
    const remaining = clients.filter((c) => c.id !== client.id);
    setClients(remaining);
    const current = routeRef.current;
    if (current.kind === 'client' && current.clientId === client.id) {
      replaceRoute(
        remaining[0]
          ? { kind: 'client', agentId: current.agentId, clientId: remaining[0].id }
          : { kind: 'agent', agentId: current.agentId },
      );
    }
  };

  // Until the agent list arrives — or the boot route resolves to an agent —
  // there is no workspace to scope requests to.
  if (!agents || route.kind === 'boot') {
    return <div className="screen-center muted">{t.loading}</div>;
  }
  // The agents grid: an explicit "my agents" click, or the account has no
  // agents at all (the none-enabled message inside) — boot never lands here
  // otherwise.
  if (route.kind === 'home') {
    return <AgentsHome agents={agents} onSelectAgent={enterAgent} userEmail={userEmail} onOpenAdminPanel={onOpenAdminPanel} onLogout={onLogout} />;
  }
  // A route naming an agent this account doesn't have: the boot effect is
  // already rewriting it to the default.
  if (!agent || !wsApi) {
    return <div className="screen-center muted">{t.loading}</div>;
  }
  // Without the client list row a client does not open: its requests would be refused.
  const openClient = (clientId: string) => {
    if (canSeeClients) navigate({ kind: 'client', agentId: agent.id, clientId });
  };
  return (
    <WorkspaceApiProvider value={wsApi}>
    <ClientsRefreshProvider value={refreshClients}>
    <div className="app">
      <div className="layout">
        <Sidebar
          clients={clients}
          selectedClientId={route.kind === 'client' ? route.clientId : null}
          settingsSelected={route.kind === 'settings'}
          onSelectClient={openClient}
          onSelectSettings={canOpenSettings ? () => navigate({ kind: 'settings', agentId: agent.id }) : undefined}
          onAddClient={agentUI.importOnlyClients || viewer || !can('ws.client.add') ? undefined : () => setAdding(true)}
          onDeleteClient={viewer || !can('ws.client.delete') ? undefined : setDeleting}
          showDeleted={showDeleted}
          onToggleShowDeleted={canShowDeleted ? setShowDeleted : undefined}
          viewer={Boolean(viewer)}
          userEmail={userEmail}
          impersonatingEmail={impersonatingEmail ?? null}
          onStopImpersonating={onStopImpersonating}
          onOpenAdminPanel={onOpenAdminPanel}
          onLogout={onLogout}
        />
        <div className="main-column">
        <TopLine
          agentName={agent.name}
          agentIcon={agentUI.icon}
          // Pinned surfaces are locked to one type; single-agent accounts have nothing to switch to.
          agentOptions={
            !pinnedAgentType && agents.length > 1
              ? agents.map((a) => ({ id: a.id, name: a.name, icon: getAgentUI(a.agentType).icon }))
              : undefined
          }
          activeAgentId={agent.id}
          onSwitchAgent={(agentId) => {
            const next = agents.find((a) => a.id === agentId);
            if (next) enterAgent(next);
          }}
          slotRef={setTopLineSlot}
        />
        <TopLineSlotProvider value={topLineSlot}>
        <main className="main">
          {viewer && (
            <div className="viewer-notice" role="status">
              {t.viewerNotice(viewer.hebrewName ?? viewer.name ?? viewer.email)}
            </div>
          )}
          {limited && !limitedNoticeHidden && (
            <div className="viewer-notice viewer-notice-dismissable" role="status">
              <span>
                {t.limitedAccessMark}: {t.limitedAccessMarkTitle}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => {
                  hideLimitedNotice(userEmail);
                  setLimitedNoticeHidden(true);
                }}
              >
                {t.limitedNoticeDismiss}
              </button>
            </div>
          )}
          {route.kind === 'client' && canSeeClients && (
            <ClientView
              key={route.clientId}
              clientId={route.clientId}
              agentUI={agentUI}
              onClientUpdated={loadClients}
              viewer={Boolean(viewer)}
              admin={Boolean(impersonatingEmail)}
            />
          )}
          {route.kind === 'settings' && canOpenSettings && (
            <Settings
              viewerOnly={Boolean(viewer)}
              mailbox={mailbox}
              dashboard={
                <Overview
                  onSelectClient={openClient}
                />
              }
              agentPanel={agentUI.settingsPanel?.()}
              agentPanelTabKey={agentUI.settingsPanelTabKey}
              hideMailbox={!agentUI.channels.includes('email')}
              impersonating={Boolean(impersonatingEmail)}
              adminTestPanel={agentUI.adminTestPanel?.({
                onCreated: (client) => {
                  navigate({ kind: 'client', agentId: agent.id, clientId: client.id });
                  loadClients().catch(console.error);
                },
              })}
              adminAnalyticsPanel={
                impersonatingEmail ? (
                  <MessageAnalyticsTab
                    agentInstanceId={agent.id}
                    onOpenClient={openClient}
                  />
                ) : undefined
              }
              adminDocumentsPanel={
                impersonatingEmail ? (
                  <DocumentCostTab
                    agentInstanceId={agent.id}
                    onOpenClient={openClient}
                  />
                ) : undefined
              }
            />
          )}
          {route.kind === 'agent' && (
            <div className="screen-center muted">
              {!canSeeClients ? t.noPermissionToSee : agentUI.importOnlyClients ? t.noClientsImportOnly : t.noClientsUseAdd}
            </div>
          )}
        </main>
        </TopLineSlotProvider>
        </div>
      </div>
      {deleting && (
        <DeleteClientModal client={deleting} onClose={() => setDeleting(null)} onDeleted={clientDeleted} />
      )}
      {adding && (
        <AddClientModal
          onClose={() => setAdding(false)}
          onCreated={(client) => {
            setAdding(false);
            navigate({ kind: 'client', agentId: agent.id, clientId: client.id });
            loadClients().catch(console.error);
          }}
        />
      )}
    </div>
    </ClientsRefreshProvider>
    </WorkspaceApiProvider>
  );
}
