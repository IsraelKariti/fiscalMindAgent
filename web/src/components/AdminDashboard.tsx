import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type Accountant, type WhitelistEntry } from '../api';
import { useT } from '../i18n';
import { useViewer } from '../agents/ApiContext';
import { Gate } from '../agents/Gate';
import { hideLimitedNotice, isLimitedNoticeHidden } from './limitedNotice';
import { AccountantPage } from './admin/AccountantPage';
import { AccountantsTable } from './admin/AccountantsTable';
import { AdminAgents } from './admin/AdminAgents';
import { AdminAgentType } from './admin/AdminAgentType';
import { AdminAudit } from './admin/AdminAudit';
import { AdminCompare } from './admin/AdminCompare';
import { AdminDashboards } from './admin/AdminDashboards';
import { AdminDashboardView } from './admin/AdminDashboardView';
import { AdminLlmCalls } from './admin/AdminLlmCalls';
import { AdminLlmStages } from './admin/AdminLlmStages';
import { AdminOverview } from './admin/AdminOverview';
import { AdminPermissions } from './admin/AdminPermissions';
import { AdminPerson } from './admin/AdminPerson';
import { AdminReview } from './admin/AdminReview';
import { AdminSettings } from './admin/AdminSettings';
import { AdminSiteAccess } from './admin/AdminSiteAccess';
import { AdminTwilio } from './admin/AdminTwilio';
import { AdminFetchEvidence } from './admin/AdminFetchEvidence';
import { AdminUsage } from './admin/AdminUsage';
import { AdminVersions } from './admin/AdminVersions';
import { AdminFallbacks } from './admin/AdminFallbacks';
import { AgentPage } from './admin/AgentPage';
import { OutageBar } from './admin/OutageBar';
import { ADMIN_TABS, firstAllowedTab, screenPermission, tabOf, useAdminRoute, type AdminTab } from './admin/route';
import { buildAccountantRows, type AccountantRow } from './admin/shared';

interface Props {
  userEmail: string | null;
  /** The signed-in admin: nobody changes his own access. */
  userId: string | null;
  /** Set for a limited admin who is also an accountant: opens his own workspace. */
  onOpenMyWorkspace?: () => void;
  onLogout: () => void;
}

/**
 * The admin shell: admins don't run an agent of their own, so instead of the
 * accountant workspace they get a platform overview, the accountant roster
 * (each accountant and each of their agents on its own screen, hash-routed so
 * refresh and back/forward work), and platform settings. Impersonate is the
 * entry point into an accountant's own dashboard.
 *
 * A limited admin (openspec `granular-permissions`) sees only the tabs whose
 * permission he holds, lands on the first of them, and the shell sends a
 * request only when one of his permissions allows it.
 */

/** The screens that read the accountants list the shell loads. */
const NEEDS_ACCOUNTANTS = ['screen.accountants', 'screen.overview', 'screen.agent_types', 'screen.usage', 'screen.llm_calls'] as const;

export function AdminDashboard({ userEmail, userId, onOpenMyWorkspace, onLogout }: Props) {
  const { t } = useT();
  const { can, canAny, limited } = useViewer();
  // He can hide the "limited access" badge for good (openspec
  // `dismiss-limited-access-notice`): one choice per person and browser, shared
  // with the notice of a workspace under "view as".
  const [limitedMarkHidden, setLimitedMarkHidden] = useState(() => isLimitedNoticeHidden(userEmail));
  useEffect(() => setLimitedMarkHidden(isLimitedNoticeHidden(userEmail)), [userEmail]);
  const seesAccountants = canAny(...NEEDS_ACCOUNTANTS);
  const seesAlerts = can('screen.audit');
  const seesReview = can('screen.review');
  const [route, navigate] = useAdminRoute();
  const [accountants, setAccountants] = useState<Accountant[] | null>(null);
  const [whitelist, setWhitelist] = useState<WhitelistEntry[] | null>(null);
  const [openAlerts, setOpenAlerts] = useState(0);
  const [pendingReviews, setPendingReviews] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // The review queue is time-critical (a held message delays a client reply),
  // so unlike the load-once alert badge this one polls while the admin is here.
  useEffect(() => {
    if (!seesReview) return;
    const check = () => api.adminReviewCount().then(({ pendingCount }) => setPendingReviews(pendingCount)).catch(() => {});
    check();
    const timer = window.setInterval(check, 30_000);
    return () => clearInterval(timer);
  }, [seesReview]);

  const refresh = useCallback(async () => {
    // Aggregate only, per the dashboard convention — the alert list lives on #/audit.
    if (seesAlerts) api.adminListAlerts().then(({ openCount }) => setOpenAlerts(openCount)).catch(() => {});
    if (!seesAccountants) return;
    const [{ accountants: users }, { entries }] = await Promise.all([
      api.adminListAccountants(),
      api.adminListWhitelist(),
    ]);
    setAccountants(users);
    setWhitelist(entries);
  }, [seesAccountants, seesAlerts]);

  useEffect(() => {
    refresh().catch(() => setError(t.accountantsLoadFailed));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh]);

  const rows = useMemo<AccountantRow[] | null>(
    () => (accountants && whitelist ? buildAccountantRows(accountants, whitelist) : null),
    [accountants, whitelist],
  );

  // A staff member has no page of their own: their email (an old link) opens
  // the page of the accountant whose team holds it.
  const rowByEmail = (email: string): AccountantRow | null =>
    rows?.find((r) => r.email === email) ??
    rows?.find((r) => (r.user?.staff ?? []).some((s) => s.email === email)) ??
    null;

  // The routed screen highlights its top-level tab; accountant/agent pages
  // belong under the Accountants tab.
  const activeTab = tabOf(route);
  const allowed = can(screenPermission(route));
  const landing = firstAllowedTab(can);

  // A screen the person may not open (a link, the default address): he lands on the first tab he holds.
  useEffect(() => {
    if (!allowed && landing) navigate({ screen: landing });
  }, [allowed, landing, navigate]);

  const tabLabel: Record<AdminTab, string> = {
    overview: t.tabDashboard,
    dashboards: t.adminDashboardsTab,
    accountants: t.accountantsLabel,
    agents: t.adminAgentsTitle,
    usage: t.adminUsageTab,
    siteAccess: t.adminSiteAccessTab,
    twilio: t.adminTwilioTab,
    versions: t.adminVersionsTab,
    fallbacks: t.adminFallbacksTab,
    audit: t.adminAuditTab,
    review: t.adminReviewTab,
    llmCalls: t.adminLlmCallsTab,
    compare: t.adminCompareTab,
    llmStages: t.adminLlmStagesTab,
    permissions: t.permissionsTab,
    settings: t.settings,
  };
  const tabBadge: Partial<Record<AdminTab, number>> = { audit: openAlerts, review: pendingReviews };
  const tabs = ADMIN_TABS.filter((entry) => can(entry.permission));
  // The screens that draw from the accountants list wait for it.
  const waitsForRows = (NEEDS_ACCOUNTANTS as readonly string[]).includes(screenPermission(route));

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="brand">
          <img className="brand-mark" src="/petal-seal.svg" alt={t.logoAlt} />
          <span>FiscalMind</span>
          <span className="badge badge-neutral">{t.adminBadge}</span>
          {limited && !limitedMarkHidden && (
            <span className="badge badge-warning view-only-mark" role="status" title={t.limitedAccessMarkTitle}>
              {t.limitedAccessMark}
              <button
                type="button"
                className="view-only-mark-close"
                title={t.limitedNoticeDismiss}
                aria-label={t.limitedNoticeDismiss}
                onClick={() => {
                  hideLimitedNotice(userEmail);
                  setLimitedMarkHidden(true);
                }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </span>
          )}
        </div>
        <div className="admin-topbar-account" title={t.googleAccountTitle}>
          <span className="muted">{userEmail ?? '…'}</span>
          {onOpenMyWorkspace && (
            <button className="btn btn-ghost btn-small" title={t.openMyWorkspaceTitle} onClick={onOpenMyWorkspace}>
              {t.openMyWorkspace}
            </button>
          )}
          <button className="btn btn-ghost btn-small" onClick={onLogout}>
            {t.logout}
          </button>
        </div>
      </header>

      {/* The agent type screen holds long prompt text, the model comparison screen two answers side by side, the page of a person a sample of the whole app, and the screen of a dashboard a whole page: they use the whole width (openspec `admin-agent-type-page`, `admin-model-comparison`, `visual-permissions`, `admin-dashboards`). */}
      <main className={`admin-main ${route.screen === 'agentType' || route.screen === 'compare' || route.screen === 'person' || route.screen === 'dashboard' ? 'admin-main-wide' : ''}`}>
        {/* A held model provider (openspec `llm-provider-outage`): red bar on every admin page, hidden otherwise. */}
        <OutageBar />
        {tabs.length > 0 && (
          <nav className="client-tabs" role="tablist">
            {tabs.map(({ tab, permission }) => (
              // A tab is a place: in the sample of the app a press opens it, and the bar above the sample gives or takes it.
              <Gate key={tab} permission={permission} kind="place">
                <button
                  className={`client-tab ${activeTab === tab ? 'active' : ''}`}
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => navigate({ screen: tab })}
                >
                  {tabLabel[tab]}
                  {(tabBadge[tab] ?? 0) > 0 && <span className="badge badge-danger">{tabBadge[tab]}</span>}
                </button>
              </Gate>
            ))}
          </nav>
        )}

        {/* A limited admin whose permissions hold no screen (openspec `granular-permissions`, "Screen permissions"). */}
        {!landing && (
          <section className="card">
            <h2>{t.adminNoScreenTitle}</h2>
            <p className="muted">{t.adminNoScreenText}</p>
          </section>
        )}

        {error && <div className="error-banner">{error}</div>}
        {allowed && waitsForRows && !rows && !error && <div className="muted">{t.loading}</div>}

        {allowed && (
          <>
        {route.screen === 'overview' && accountants && <AdminOverview accountants={accountants} />}

        {route.screen === 'dashboards' && <AdminDashboards onOpen={(id) => navigate({ screen: 'dashboard', id })} />}
        {/* The key makes a new screen for another dashboard: its frame and its data bridge never serve two dashboards. */}
        {route.screen === 'dashboard' && <AdminDashboardView key={route.id} id={route.id} onBack={() => navigate({ screen: 'dashboards' })} />}

        {route.screen === 'accountants' && rows && (
          <AccountantsTable
            rows={rows}
            onOpen={(email) => navigate({ screen: 'accountant', email })}
            onChanged={() => refresh().catch(() => setError(t.accountantsRefreshFailed))}
          />
        )}

        {route.screen === 'accountant' && rows && (
          <AccountantPage
            row={rowByEmail(route.email)}
            onBack={() => navigate({ screen: 'accountants' })}
            onOpenAgent={(agentType) => navigate({ screen: 'agent', email: route.email, agentType })}
            onChanged={refresh}
          />
        )}

        {route.screen === 'agent' && rows && (
          <AgentPage
            row={rowByEmail(route.email)}
            agentType={route.agentType}
            onBackToList={() => navigate({ screen: 'accountants' })}
            onBackToAccountant={() => navigate({ screen: 'accountant', email: route.email })}
          />
        )}

        {route.screen === 'agents' && accountants && (
          <AdminAgents accountants={accountants} onOpen={(agentType) => navigate({ screen: 'agentType', agentType })} />
        )}
        {route.screen === 'agentType' && <AdminAgentType
            agentType={route.agentType}
            tab={route.tab ?? 'prompt'}
            section={route.section}
            onTab={(tab) => navigate(tab === 'prompt' ? { screen: 'agentType', agentType: route.agentType } : { screen: 'agentType', agentType: route.agentType, tab })}
            onBack={() => navigate({ screen: 'agents' })}
          />}

        {route.screen === 'usage' && accountants && <AdminUsage accountants={accountants} />}
        {route.screen === 'siteAccess' && <AdminSiteAccess />}
        {route.screen === 'fetchEvidence' && <AdminFetchEvidence sessionId={route.sessionId} onBack={() => navigate({ screen: 'siteAccess' })} />}
        {route.screen === 'twilio' && (
          <AdminTwilio onOpenAgent={(email, agentType) => navigate({ screen: 'agent', email, agentType })} />
        )}
        {route.screen === 'versions' && <AdminVersions />}
        {route.screen === 'fallbacks' && <AdminFallbacks />}

        {route.screen === 'audit' && <AdminAudit />}

        {route.screen === 'review' && <AdminReview onCountChanged={setPendingReviews} />}

        {route.screen === 'llmCalls' && accountants && (
          <AdminLlmCalls
            accountants={accountants}
            viewingCallId={route.callId ?? null}
            onViewCall={(callId) => navigate(callId ? { screen: 'llmCalls', callId } : { screen: 'llmCalls' })}
          />
        )}

        {route.screen === 'compare' && (
          <AdminCompare
            callId={route.callId ?? null}
            runId={route.runId ?? null}
            checks={route.checks ?? null}
            onOpenCall={(callId, runId) => navigate(callId ? { screen: 'compare', callId, ...(runId ? { runId } : {}) } : { screen: 'compare' })}
            onOpenChecks={(checks) => navigate({ screen: 'compare', checks })}
          />
        )}

        {route.screen === 'llmStages' && <AdminLlmStages onViewCalls={() => navigate({ screen: 'llmCalls' })} />}

        {route.screen === 'permissions' && (
          <AdminPermissions
            currentUserId={userId}
            onOpenPerson={(personId) => navigate({ screen: 'person', userId: personId })}
            onOpenAccountant={can('screen.accountants') ? (email) => navigate({ screen: 'accountant', email }) : undefined}
          />
        )}

        {route.screen === 'person' && (
          <AdminPerson
            userId={route.userId}
            currentUserId={userId}
            onBack={() => navigate({ screen: 'permissions' })}
            onOpenAccountant={can('screen.accountants') ? (email) => navigate({ screen: 'accountant', email }) : undefined}
          />
        )}

        {route.screen === 'settings' && <AdminSettings />}
          </>
        )}
      </main>
    </div>
  );
}
