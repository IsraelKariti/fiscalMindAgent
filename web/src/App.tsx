import { useEffect, useMemo, useState } from 'react';
import { api, setViewAs, type AdminLevel, type Me } from './api';
import { Login } from './components/Login';
import { Workspace } from './components/Workspace';
import { ViewerProvider, type ViewerValue } from './agents/ApiContext';
import { AdminDashboard } from './components/AdminDashboard';
import { AccessPending } from './components/AccessPending';
import { ImpersonationEndedModal } from './components/ImpersonationEndedModal';
import { LogoutConfirmModal } from './components/LogoutConfirmModal';
import { StepLinkPage } from './components/StepLinkPage';
import { isStepHash } from './components/stepLink';
import { CallLinkPage } from './components/CallLinkPage';
import { isCallHash } from './components/callLink';
import { ClientLinkPage } from './components/ClientLinkPage';
import { isClientHash } from './components/clientLink';
import { useT } from './i18n';

export function App() {
  const { t } = useT();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [user, setUser] = useState<Me['user'] | null>(null);
  // The admin level (openspec `granular-permissions`): a limited admin holds
  // separate permissions; each opens one screen, one item of a workspace he
  // views as an accountant, or one action. When he is also an activated
  // accountant (`ownWorkspace`), he has his own workspace too.
  const [adminLevel, setAdminLevel] = useState<AdminLevel>('none');
  const [permissions, setPermissions] = useState<string[]>([]);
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
  const limited = adminLevel === 'limited';
  // The own workspace of a limited admin who is an accountant lives under
  // #/my/..., so a reload keeps the side he was on. There he is an accountant
  // like any other: no admin controls, and his changes are served.
  const ownSide = limited && ownWorkspace && !impersonating && /^#\/my(\/|$)/.test(hash);
  // One value per side, kept stable so a screen's effects do not run again on every render.
  const adminViewer = useMemo<ViewerValue>(
    () => ({ isAdmin: true, readOnly: false, ...(limited ? { permissions: new Set(permissions) } : {}) }),
    [limited, permissions],
  );
  const viewingAs = impersonating != null;
  const staffViewer = viewingFor != null;
  // isAdmin here always means "an admin viewing as an accountant": it reveals
  // the LLM trace toggle. In his own workspace (ownSide) a limited admin is an
  // accountant like any other, so his permissions do not apply there.
  const workspaceViewer = useMemo<ViewerValue>(
    () => ({ isAdmin: anyAdmin && viewingAs, readOnly: staffViewer, ...(limited && viewingAs ? { permissions: new Set(permissions) } : {}) }),
    [anyAdmin, viewingAs, staffViewer, limited, permissions],
  );
  const can = (key: string): boolean => !limited || permissions.includes(key);
  // Admins get the platform overview shell, and enter an accountant's workspace
  // only by impersonating. A full admin has no agent, clients, or mailbox of his own.
  const adminMode = anyAdmin && !impersonating && !ownSide;

  useEffect(() => {
    api
      .me()
      .then(({ authenticated, user: me, isAdmin: admin, adminLevel: level, permissions: held, ownWorkspace: own, whitelisted: allowed, impersonating: viewing, viewingFor: staffOf, envName: env }) => {
        setAuthed(authenticated);
        setEnvName(env ?? null);
        setUser(me ?? null);
        setAdminLevel(level ?? (admin ? 'full' : 'none'));
        setPermissions(held ?? []);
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
    setPermissions([]);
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

  // Admin only (impersonating or not), and for a limited admin only with a
  // permission that opens a step. Anyone else falls through to their own
  // screens, which boot past the unknown hash. Closing goes to #/: the admin
  // overview, or the workspace's default agent while impersonating.
  const opensSteps = can('screen.audit') || can('screen.review') || can('screen.llm_calls') || can('see.code_steps');
  const opensCalls = can('screen.llm_calls') || can('screen.model_testing') || can('see.llm_calls');
  if (anyAdmin && !ownSide && opensSteps && isStepHash(hash))
    return (
      <>
        {envBanner}
        <ViewerProvider value={adminViewer}>
          <StepLinkPage
            hash={hash}
            onClose={() => {
              window.location.hash = '#/';
            }}
          />
        </ViewerProvider>
      </>
    );

  // A client link (#/clients/:id, openspec `client-links`): an admin, viewing as
  // an accountant or not. The page enters the account of the client's accountant
  // by itself and moves to the conversation; the workspace router would rewrite
  // the hash, so it is handled before it. Anyone else falls through: for him the
  // address is one the app does not know.
  // The page is drawn in place of the workspace, so the workspace is built anew
  // after a client link and the filters of its client list start cleared
  // (openspec `client-list-order`: a client link opens the list with no filter).
  // Do not keep the workspace on the screen under this page.
  if (anyAdmin && !ownSide && isClientHash(hash))
    return (
      <>
        {envBanner}
        <ClientLinkPage
          hash={hash}
          viewingAsId={impersonating?.id ?? null}
          mayEnter={can('view_as.start')}
          onClose={() => {
            window.location.hash = '#/';
          }}
        />
      </>
    );

  // A call link (#/llm-calls/:id) while impersonating: the workspace router
  // would rewrite the hash. Without impersonation the admin dashboard's own
  // router opens the same address over the call browser (below).
  if (anyAdmin && impersonating && opensCalls && isCallHash(hash))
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
        <ViewerProvider value={adminViewer}>
          <AdminDashboard
            userEmail={user?.email ?? null}
            userId={user?.id ?? null}
            onOpenMyWorkspace={
              limited && ownWorkspace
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
      <ViewerProvider value={workspaceViewer}>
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
