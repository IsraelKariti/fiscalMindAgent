import { useCallback, useEffect, useState } from 'react';
import {
  ImpersonationEndedError,
  type Client,
  type ClientDocument,
  type ClientFile,
  type Message,
  type NextScheduled,
  type RequestOpts,
  type TeamQuestion,
} from '../api';
import { useViewer, useWorkspaceApi } from '../agents/ApiContext';
import type { AgentTypeUI, ClientTabContext } from '../agents/types';
import { useT } from '../i18n';
import { useSampleOpenTab } from '../sample/sampleContext';
import { displayClientName, formatTimestamp, isDeclined, isOverdueStopped } from '../format';
import { resolveTurnActivity, type TurnActivity } from './turnActivity';
import { TabLine } from './TabLine';

// Per-client last-viewed tab, in memory only: switching between clients
// restores each client's tab, but a page load always starts on Conversation.
const lastViewedTab = new Map<string, string>();

/**
 * The generic per-client view: loads the client + conversation, keeps them
 * fresh (SSE + fallback polling), tracks the drafting placeholder state, and
 * renders the active agent type's tabs around that shared context.
 */
export function ClientView({
  clientId,
  agentUI,
  onClientUpdated,
  viewer = false,
  admin = false,
}: {
  clientId: string;
  agentUI: AgentTypeUI;
  onClientUpdated: () => Promise<void>;
  /**
   * A staff viewer (openspec `accountant-staff-access`): the conversation-flow
   * controls stay, every other action control hides.
   */
  viewer?: boolean;
  /**
   * An admin viewing as the accountant (openspec `admin-questionnaire-tab`):
   * the agent's `adminOnly` tabs are rendered, marked admin-only. Any other
   * session (the accountant, a staff viewer) never gets their buttons, and a
   * remembered admin-only tab falls back to the first tab.
   */
  admin?: boolean;
}) {
  const { t } = useT();
  const api = useWorkspaceApi();
  const [client, setClient] = useState<Client | null>(null);
  const [nextScheduled, setNextScheduled] = useState<NextScheduled | null>(null);
  const [planWaitUntil, setPlanWaitUntil] = useState<string | null>(null);
  const [documents, setDocuments] = useState<ClientDocument[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [files, setFiles] = useState<ClientFile[]>([]);
  const [teamQuestions, setTeamQuestions] = useState<TeamQuestion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const showAdminTabs = admin && !viewer;
  // A limited admin sees a tab only with its permission (openspec `granular-permissions`); `can` is true for everyone else.
  const { can, limited } = useViewer();
  const canConversation = can('see.conversation');
  const canFiles = can('see.files');
  const tabs = agentUI.clientTabs.filter((tab) => (!tab.adminOnly || showAdminTabs) && can(tab.permission));
  const [activeTab, setActiveTab] = useState<string>(() => {
    const stored = lastViewedTab.get(clientId);
    return stored && tabs.some((tab) => tab.id === stored) ? stored : (tabs[0]?.id ?? '');
  });

  const selectTab = (tab: string) => {
    setActiveTab(tab);
    lastViewedTab.set(clientId, tab);
  };

  // A request from another tab (the documents card's "stated in chat" note) to
  // show one message in the conversation: switch tabs, the timeline scrolls.
  const [focusedMessageId, setFocusedMessageId] = useState<string | null>(null);
  const focusMessage = useCallback(
    (messageId: string) => {
      setActiveTab('conversation');
      lastViewedTab.set(clientId, 'conversation');
      setFocusedFileId(null);
      setFocusedMessageId(messageId);
    },
    [clientId],
  );
  // The same request for one file (the documents card's "show in conversation"
  // button, openspec `file-origin-jump`): the timeline scrolls to the place the
  // file was created. Only one of the two requests is open at a time.
  const [focusedFileId, setFocusedFileId] = useState<string | null>(null);
  const focusFile = useCallback(
    (fileId: string) => {
      setActiveTab('conversation');
      lastViewedTab.set(clientId, 'conversation');
      setFocusedMessageId(null);
      setFocusedFileId(fileId);
    },
    [clientId],
  );
  const clearFocusedMessage = useCallback(() => {
    setFocusedMessageId(null);
    setFocusedFileId(null);
  }, []);

  // `background`: the app's own refresh (interval, SSE tick, tab re-shown), not
  // something the user did — it must not keep an admin's view-as session alive.
  const load = useCallback(async (opts?: RequestOpts) => {
    try {
      // The messages and the files are asked for only with their permission: a request that would be refused is not sent.
      const [detail, thread, received] = await Promise.all([
        api.getClient(clientId, opts),
        canConversation ? api.listMessages(clientId, opts) : null,
        canFiles ? api.listFiles(clientId, opts) : null,
      ]);
      setClient(detail.client);
      setNextScheduled(detail.nextScheduled);
      setPlanWaitUntil(detail.planWaitUntil ?? null);
      setDocuments(detail.documents);
      setTeamQuestions(detail.teamQuestions ?? []);
      setMessages(thread?.messages ?? []);
      setFiles(received?.files ?? []);
      setError(null);
    } catch (err) {
      // The app shell shows its own dialog for an ended view-as session.
      if (err instanceof ImpersonationEndedError) return;
      // Surface the underlying cause — "failed" alone is undebuggable across
      // the two surfaces (SPA, monday object) this view runs in.
      console.error('client load failed', err);
      const detail = err instanceof Error ? err.message : String(err);
      setError(`${t.clientLoadFailed} [${detail}]`);
    }
  }, [api, clientId, t, canConversation, canFiles]);

  // Server-pushed refresh: the API streams a tick whenever this client's state changes
  // (reply stored, scheduled message canceled for redrafting, new draft scheduled, goal
  // completed), so the timeline updates the moment it happens — e.g. the old scheduled
  // email swaps to the "drafting…" placeholder as soon as the agent starts replacing it.
  useEffect(() => {
    // The URL comes from the api transport: cookie-authenticated /api in the
    // SPA, token-in-query /api/monday/app in the monday iframe (EventSource
    // cannot send headers).
    let events: EventSource | null = null;
    let cancelled = false;
    api.eventsUrl(clientId).then((url) => {
      if (cancelled) return;
      events = new EventSource(url);
      events.onmessage = () => load({ background: true });
      // A rejected stream (e.g. the view-as session ended) carries no readable
      // status — one ordinary request surfaces the reason. CLOSED = the server
      // refused it; a dropped connection stays CONNECTING and retries by itself.
      events.onerror = () => {
        if (events?.readyState === EventSource.CLOSED) load({ background: true });
      };
    });
    return () => {
      cancelled = true;
      events?.close();
    };
  }, [api, clientId, load]);

  // Goal open with nothing scheduled means the agent is drafting the next message in the
  // background (e.g. right after client creation) — poll fast so it pops in when ready.
  // Not while paused: paused clients have nothing scheduled by design — except a
  // never-contacted client whose first message is being drafted and held for
  // the accountant (openspec `first-message-approval`), which the server marks
  // with drafting_since (or draft_failed_at when that attempt threw).
  // A deleted client (admin view-as only — the accountant's route 404s): the
  // record is shown as it stands, with no action control anywhere and no
  // "drafting…" placeholder (nothing will ever be drafted for it). A staff
  // viewer is NOT read-only here: the conversation tab keeps its pause / resume /
  // send now / retry controls (openspec `staff-conversation-controls`); the tabs
  // hide the other action controls on `viewer`.
  const readOnly = client?.deletedAt != null;
  // What the agent is doing for this client (openspec `turn-activity-states`):
  // processing its inputs, drafting the message, stuck/failed/held — or nothing
  // while it only waits for a queued run. Rendered from server facts only;
  // "nothing scheduled" never implies drafting any more.
  const lastMessage = messages[messages.length - 1];
  const activity: TurnActivity =
    client === null
      ? null
      : resolveTurnActivity({
          client: { ...client, handedOff: isOverdueStopped(client) || isDeclined(client) },
          hasScheduled: nextScheduled != null,
          planWaitUntil,
          lastActivityAt: lastMessage?.sent_at ?? lastMessage?.created_at ?? client.created_at,
          now: Date.now(),
        });
  const busy = activity === 'processing' || activity === 'drafting';

  // Fallback polling in case the event stream drops: refetch every 15s when
  // the tab is visible, and immediately when it becomes visible again.
  useEffect(() => {
    load();
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') load({ background: true });
    };
    // Fast poll only while the agent is really working; failed/stuck wait for the user.
    const interval = setInterval(refreshIfVisible, busy ? 3_000 : 15_000);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [load, busy]);

  // A queued run ends at a known time: refetch just after it, so the drafting
  // placeholder appears as soon as the planner starts.
  useEffect(() => {
    if (activity !== 'waiting' || planWaitUntil == null) return;
    const ms = Math.max(1_000, new Date(planWaitUntil).getTime() - Date.now() + 1_000);
    const timer = setTimeout(() => load({ background: true }), ms);
    return () => clearTimeout(timer);
  }, [load, activity, planWaitUntil]);

  // The tab in view; a tab the viewer may not see (or one that is gone) gives way to the first one he may see.
  const shownTab = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];
  // In the sample of the app (openspec `visual-permissions`) the bar above the sample names the open tab.
  useSampleOpenTab(client && !error ? shownTab?.permission : null);

  if (error) return <div className="error-banner">{error}</div>;
  if (!client) return <div className="muted">{t.loading}</div>;

  const ctx: ClientTabContext = {
    api,
    client,
    messages,
    nextScheduled,
    documents,
    files,
    teamQuestions,
    load,
    onClientUpdated,
    setClient,
    activity,
    showTab: selectTab,
    focusMessage,
    focusedMessageId,
    focusFile,
    focusedFileId,
    clearFocusedMessage,
    readOnly,
    viewer,
    admin: showAdminTabs,
  };

  return (
    <div className="client-view dashboard">
      {readOnly && client.deletedAt && (
        <div className="deleted-client-banner" role="status">
          {t.deletedClientBanner(formatTimestamp(client.deletedAt), client.deletedBy)}
        </div>
      )}
      {/* The tabs draw on the workspace top line, next to the agent picker (openspec `agent-switcher`). */}
      {tabs.length > 1 && (
        <TabLine
          ariaLabel={t.clientSectionsAria}
          activeId={shownTab?.id ?? ''}
          onSelect={selectTab}
          tabs={tabs.map((tab) => ({
            id: tab.id,
            label: t[tab.labelKey],
            adminOnly: tab.adminOnly,
            badge: tab.badge?.(ctx) ?? 0,
            permission: tab.permission,
          }))}
        />
      )}
      {shownTab?.render(ctx)}
      {/* A limited admin with no permission for any tab of a client: the name and one line, no empty tab. */}
      {limited && tabs.length === 0 && (
        <section className="card client-header">
          <div className="client-header-top">
            <div className="client-header-id">
              <h2>{displayClientName(client.name)}</h2>
            </div>
          </div>
          <p className="muted">{t.noPermissionToSee}</p>
        </section>
      )}
    </div>
  );
}
