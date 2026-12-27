import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type Accountant, type WhitelistEntry } from '../api';
import { useT } from '../i18n';
import { AccountantPage } from './admin/AccountantPage';
import { AccountantsTable } from './admin/AccountantsTable';
import { AdminAgents } from './admin/AdminAgents';
import { AdminAgentType } from './admin/AdminAgentType';
import { AdminAudit } from './admin/AdminAudit';
import { AdminCompare } from './admin/AdminCompare';
import { AdminLlmCalls } from './admin/AdminLlmCalls';
import { AdminLlmStages } from './admin/AdminLlmStages';
import { AdminOverview } from './admin/AdminOverview';
import { AdminPermissions } from './admin/AdminPermissions';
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
import { useAdminRoute } from './admin/route';
import { buildAccountantRows, type AccountantRow } from './admin/shared';

interface Props {
  userEmail: string | null;
  /** The signed-in admin: the permissions screen does not let a person change his own admin level. */
  userId: string | null;
  /** A read-only admin (openspec `admin-viewer-permissions`): the fixed "view only" mark shows on every screen. */
  viewOnly: boolean;
  /** Set for a read-only admin who is also an accountant: opens his own workspace. */
  onOpenMyWorkspace?: () => void;
  onLogout: () => void;
}

/**
 * The admin shell: admins don't run an agent of their own, so instead of the
 * accountant workspace they get a platform overview, the accountant roster
 * (each accountant and each of their agents on its own screen, hash-routed so
 * refresh and back/forward work), and platform settings. Impersonate is the
 * entry point into an accountant's own dashboard.
 */
export function AdminDashboard({ userEmail, userId, viewOnly, onOpenMyWorkspace, onLogout }: Props) {
  const { t } = useT();
  const [route, navigate] = useAdminRoute();
  const [accountants, setAccountants] = useState<Accountant[] | null>(null);
  const [whitelist, setWhitelist] = useState<WhitelistEntry[] | null>(null);
  const [openAlerts, setOpenAlerts] = useState(0);
  const [pendingReviews, setPendingReviews] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // The review queue is time-critical (a held message delays a client reply),
  // so unlike the load-once alert badge this one polls while the admin is here.
  useEffect(() => {
    const check = () => api.adminReviewCount().then(({ pendingCount }) => setPendingReviews(pendingCount)).catch(() => {});
    check();
    const timer = window.setInterval(check, 30_000);
    return () => clearInterval(timer);
  }, []);

  const refresh = useCallback(async () => {
    const [{ accountants: users }, { entries }] = await Promise.all([
      api.adminListAccountants(),
      api.adminListWhitelist(),
    ]);
    setAccountants(users);
    setWhitelist(entries);
    // Aggregate only, per the dashboard convention — the alert list lives on #/audit.
    api.adminListAlerts().then(({ openCount }) => setOpenAlerts(openCount)).catch(() => {});
  }, []);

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
  const activeTab =
    route.screen === 'settings' ||
    route.screen === 'permissions' ||
    route.screen === 'usage' ||
    route.screen === 'siteAccess' ||
    route.screen === 'fetchEvidence' ||
    route.screen === 'twilio' ||
    route.screen === 'versions' ||
    route.screen === 'fallbacks' ||
    route.screen === 'audit' ||
    route.screen === 'review' ||
    route.screen === 'llmCalls' ||
    route.screen === 'compare' ||
    route.screen === 'llmStages' ||
    route.screen === 'overview' ||
    route.screen === 'agents' ||
    route.screen === 'agentType'
      ? route.screen === 'fetchEvidence'
        ? 'siteAccess'
        : route.screen === 'agentType'
          ? 'agents'
          : route.screen
      : 'accountants';

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="brand">
          <img className="brand-mark" src="/petal-seal.svg" alt={t.logoAlt} />
          <span>FiscalMind</span>
          <span className="badge badge-neutral">{t.adminBadge}</span>
          {viewOnly && (
            <span className="badge badge-warning view-only-mark" role="status" title={t.viewOnlyMarkTitle}>
              {t.viewOnlyMark}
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

      {/* The agent type screen holds long prompt text, and the model comparison screen two answers side by side: both use the whole width (openspec `admin-agent-type-page`, `admin-model-comparison`). */}
      <main className={`admin-main ${route.screen === 'agentType' || route.screen === 'compare' ? 'admin-main-wide' : ''}`}>
        {/* A held model provider (openspec `llm-provider-outage`): red bar on every admin page, hidden otherwise. */}
        <OutageBar />
        <nav className="client-tabs" role="tablist">
          <button
            className={`client-tab ${activeTab === 'overview' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'overview'}
            onClick={() => navigate({ screen: 'overview' })}
          >
            {t.tabDashboard}
          </button>
          <button
            className={`client-tab ${activeTab === 'accountants' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'accountants'}
            onClick={() => navigate({ screen: 'accountants' })}
          >
            {t.accountantsLabel}
          </button>
          <button
            className={`client-tab ${activeTab === 'agents' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'agents'}
            onClick={() => navigate({ screen: 'agents' })}
          >
            {t.adminAgentsTitle}
          </button>
          <button
            className={`client-tab ${activeTab === 'usage' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'usage'}
            onClick={() => navigate({ screen: 'usage' })}
          >
            {t.adminUsageTab}
          </button>
          <button
            className={`client-tab ${activeTab === 'siteAccess' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'siteAccess'}
            onClick={() => navigate({ screen: 'siteAccess' })}
          >
            {t.adminSiteAccessTab}
          </button>
          <button
            className={`client-tab ${activeTab === 'twilio' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'twilio'}
            onClick={() => navigate({ screen: 'twilio' })}
          >
            {t.adminTwilioTab}
          </button>
          <button
            className={`client-tab ${activeTab === 'versions' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'versions'}
            onClick={() => navigate({ screen: 'versions' })}
          >
            {t.adminVersionsTab}
          </button>
          <button
            className={`client-tab ${activeTab === 'fallbacks' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'fallbacks'}
            onClick={() => navigate({ screen: 'fallbacks' })}
          >
            {t.adminFallbacksTab}
          </button>
          <button
            className={`client-tab ${activeTab === 'audit' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'audit'}
            onClick={() => navigate({ screen: 'audit' })}
          >
            {t.adminAuditTab}
            {openAlerts > 0 && <span className="badge badge-danger">{openAlerts}</span>}
          </button>
          <button
            className={`client-tab ${activeTab === 'review' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'review'}
            onClick={() => navigate({ screen: 'review' })}
          >
            {t.adminReviewTab}
            {pendingReviews > 0 && <span className="badge badge-danger">{pendingReviews}</span>}
          </button>
          <button
            className={`client-tab ${activeTab === 'llmCalls' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'llmCalls'}
            onClick={() => navigate({ screen: 'llmCalls' })}
          >
            {t.adminLlmCallsTab}
          </button>
          <button
            className={`client-tab ${activeTab === 'compare' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'compare'}
            onClick={() => navigate({ screen: 'compare' })}
          >
            {t.adminCompareTab}
          </button>
          <button
            className={`client-tab ${activeTab === 'llmStages' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'llmStages'}
            onClick={() => navigate({ screen: 'llmStages' })}
          >
            {t.adminLlmStagesTab}
          </button>
          <button
            className={`client-tab ${activeTab === 'permissions' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'permissions'}
            onClick={() => navigate({ screen: 'permissions' })}
          >
            {t.permissionsTab}
          </button>
          <button
            className={`client-tab ${activeTab === 'settings' ? 'active' : ''}`}
            role="tab"
            aria-selected={activeTab === 'settings'}
            onClick={() => navigate({ screen: 'settings' })}
          >
            {t.settings}
          </button>
        </nav>

        {error && <div className="error-banner">{error}</div>}
        {!rows && !error && route.screen !== 'settings' && route.screen !== 'permissions' && <div className="muted">{t.loading}</div>}

        {route.screen === 'overview' && accountants && <AdminOverview accountants={accountants} />}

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
            onOpenAccountant={(email) => navigate({ screen: 'accountant', email })}
            onChanged={() => refresh().catch(() => setError(t.accountantsRefreshFailed))}
          />
        )}

        {route.screen === 'settings' && <AdminSettings />}
      </main>
    </div>
  );
}
