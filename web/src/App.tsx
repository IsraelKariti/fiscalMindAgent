import { useEffect, useState } from 'react';
import { api, setViewAs, type AdminLevel, type Me } from './api';
import { Login } from './components/Login';
import { Workspace } from './components/Workspace';
import { ViewerProvider } from './agents/ApiContext';
import { AdminDashboard } from './components/AdminDashboard';
import { AccessPending } from './components/AccessPending';
import { ImpersonationEndedModal } from './components/ImpersonationEndedModal';
import { LogoutConfirmModal } from './components/LogoutConfirmModal';
import { StepLinkPage } from './components/StepLinkPage';
import { isStepHash } from './components/stepLink';
import { CallLinkPage } from './components/CallLinkPage';
import { isCallHash } from './components/callLink';
import { useT } from './i18n';

export function App() {
  const { t } = useT();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [user, setUser] = useState<Me['user'] | null>(null);
  // The admin level (openspec `admin-viewer-permissions`): a read-only admin
  // ('viewer') gets the admin panel and "view as" in view-only mode. When he is
  // also an activated accountant (`ownWorkspace`), he has his own workspace too.
  const [adminLevel, setAdminLevel] = useState<AdminLevel>('none');
  const [ownWorkspace, setOwnWorkspace] = useState(false);
  const [whitelisted, setWhitelisted] = useState(false);
  const [impersonating, setImpersonating] = useState<Me['impersonating'] | null>(null);
  // A staff viewer (openspec `accountant-employee-access`): the accountant
  // whose workspace this employee reads, read-only.
  const [viewingFor, setViewingFor] = useState<Me['viewingFor'] | null>(null);
  const [envName, setEnvName] = useState<string | null>(null);
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  // The server rejected a workspace request because the view-as session ended.
  const [impersonationEnded, setImpersonationEnded] = useState(false);

  // A step link (#/steps/:id) is handled here, before the admin / workspace
  // split: an impersonating admin sees the workspace, whose router treats an
  // unknown hash as boot and would rewrite it.
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const anyAdmin = adminLevel !== 'none';
  const viewOnly = adminLevel === 'viewer';
  // The own workspace of a read-only admin who is an accountant lives under
  // #/my/..., so a reload keeps the side he was on. There he is an accountant
  // like any other: no admin controls, and his changes are served.
  const ownSide = viewOnly && ownWorkspace && !impersonating && /^#\/my(\/|$)/.test(hash);
  // Admins get the platform overview shell, and enter an accountant's workspace
  // only by impersonating. A full admin has no agent, clients, or mailbox of his own.
  const adminMode = anyAdmin && !impersonating && !ownSide;

  useEffect(() => {
    api
      .me()
      .then(({ authenticated, user: me, isAdmin: admin, adminLevel: level, ownWorkspace: own, whitelisted: allowed, impersonating: viewing, viewingFor: staffOf, envName: env }) => {
        setAuthed(authenticated);
        setEnvName(env ?? null);
        setUser(me ?? null);
        setAdminLevel(level ?? (admin ? 'full' : 'none'));
        setOwnWorkspace(own ?? false);
        setWhitelisted(allowed ?? false);
        setViewingFor(staffOf ?? null);
        // Before the workspace mounts and fires its first requests: they must
        // name the accountant, so an ended session is reported instead of served
        // under the admin's own identity. Many rejected requests → one dialog.
        setViewAs(viewing?.id ?? null, () => setImpersonationEnded(true));
        setImpersonating(viewing ?? null);
        // Drop a stale ?login_error= once signed in (keep any workspace deep link).
        if (authenticated && window.location.search)
          window.history.replaceState(null, '', '/' + window.location.hash);
      })
      .catch(() => setAuthed(false));
  }, []);

  // Persistent strip on non-production stacks so a sandbox tab can never be
  // mistaken for the real dashboard.
  const envBanner = envName && (
    <div className="env-banner" role="status">
      {envName.toUpperCase()} — {t.envBannerNotProduction}
    </div>
  );

  if (authed === null) return <div className="screen-center muted">{t.loading}</div>;
  if (!authed)
    return (
      <>
        {envBanner}
        <Login />
      </>
    );

  const logout = async () => {
    await api.logout();
    setConfirmingLogout(false);
    setAuthed(false);
    setUser(null);
    setAdminLevel('none');
    setOwnWorkspace(false);
    setWhitelisted(false);
    setImpersonating(null);
    setViewingFor(null);
  };

  // The logout buttons only open the confirmation modal; `logout` runs on confirm.
  const requestLogout = () => setConfirmingLogout(true);
  const logoutModal = confirmingLogout && (
    <LogoutConfirmModal onConfirm={logout} onClose={() => setConfirmingLogout(false)} />
  );

  if (!whitelisted)
    return (
      <>
        {envBanner}
        <AccessPending userEmail={user?.email ?? null} onLogout={logout} />
      </>
    );

  // Admin only (impersonating or not). Anyone else falls through to their own
  // workspace, which boots past the unknown hash. Closing goes to #/: the admin
  // overview, or the workspace's default agent while impersonating.
  if (anyAdmin && !ownSide && isStepHash(hash))
    return (
      <>
        {envBanner}
        <ViewerProvider value={{ isAdmin: true, readOnly: false, viewOnly }}>
          <StepLinkPage
            hash={hash}
            onClose={() => {
              window.location.hash = '#/';
            }}
          />
        </ViewerProvider>
      </>
    );

  // A call link (#/llm-calls/:id) while impersonating: the workspace router
  // would rewrite the hash. Without impersonation the admin dashboard's own
  // router opens the same address over the call browser (below).
  if (anyAdmin && impersonating && isCallHash(hash))
    return (
      <>
        {envBanner}
        <CallLinkPage
          hash={hash}
          onClose={() => {
            window.location.hash = '#/';
          }}
        />
      </>
    );

  if (adminMode)
    return (
      <>
        {envBanner}
        <ViewerProvider value={{ isAdmin: true, readOnly: false, viewOnly }}>
          <AdminDashboard
            userEmail={user?.email ?? null}
            userId={user?.id ?? null}
            viewOnly={viewOnly}
            onOpenMyWorkspace={
              viewOnly && ownWorkspace
                ? () => {
                    window.location.hash = '#/my';
                  }
                : undefined
            }
            onLogout={requestLogout}
          />
        </ViewerProvider>
        {logoutModal}
      </>
    );

  const stopImpersonating = async () => {
    await api.stopImpersonating();
    // Full reload so the admin lands back on their own dashboard with fresh state.
    window.location.reload();
  };

  // The #/as/:email/agents/:id/clients/:id hash survives the reload, so the
  // workspace reopens on the same agent + client under the new session.
  const restartImpersonating = async () => {
    if (!impersonating) return;
    await api.impersonate(impersonating.id);
    window.location.reload();
  };

  return (
    <>
      {envBanner}
      {/* isAdmin here always means "an admin impersonating": it reveals the LLM
          trace toggle. In his own workspace (ownSide) a read-only admin is an
          accountant like any other. viewOnly = a read-only admin impersonating. */}
      <ViewerProvider value={{ isAdmin: anyAdmin && impersonating != null, readOnly: viewingFor != null, viewOnly: viewOnly && impersonating != null }}>
        <Workspace
          ownSide={ownSide}
          onOpenAdminPanel={
            ownSide
              ? () => {
                  window.location.hash = '#/';
                }
              : undefined
          }
          userEmail={user?.email ?? null}
          viewer={viewingFor ?? null}
          impersonatingEmail={impersonating?.email ?? null}
          onStopImpersonating={stopImpersonating}
          onLogout={requestLogout}
          hashRouting
        />
      </ViewerProvider>
      {logoutModal}
      {impersonationEnded && impersonating && (
        <ImpersonationEndedModal email={impersonating.email} onRestart={restartImpersonating} onExit={stopImpersonating} />
      )}
    </>
  );
}
