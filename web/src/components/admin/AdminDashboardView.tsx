import { useEffect, useRef, useState } from 'react';
import { api, ApiError, type DashboardCard } from '../../api';
import { Gate } from '../../agents/Gate';
import { useT } from '../../i18n';
import { useSample } from '../../sample/sampleContext';
import { ConfirmModal } from '../ConfirmModal';
import { CopyButton } from '../CopyButton';
import { DashboardFacts } from './AdminDashboards';
import { clientLinkOf } from '../clientLink';
import { createDashboardBridge, mayOpenClientNow, openClientReply, openClientRequest } from './dashboardBridge';
import { routeHash } from './routePaths';

/**
 * The screen of one dashboard (#/dashboards/:id, openspec `admin-dashboards`):
 * its name, its creator and its dates, then the dashboard itself in the full
 * width.
 *
 * Everyone who holds the screen sees every dashboard. The two controls that
 * change one (copy the change request, delete) are shown only to the person
 * who may change it: its creator, or a full admin. The server says so in
 * `card.canChange`; the gate around them marks them, in the sample of the app,
 * as places of `dashboards.create`.
 *
 * The dashboard is a file another admin wrote, so it never runs on the origin
 * of the app. The frame of this screen holds a wrapper page of the server, and
 * the wrapper holds the sandboxed page of the dashboard (see
 * src/api/dashboardsAdmin.ts). The page has no network. The one thing it can
 * get of this screen is the rows of a data page for analysis: a message, which
 * the bridge below answers with the permissions of the person who is looking.
 *
 * The one other thing it can ask is to open the conversation of a client, by
 * the client id. This screen then opens the client link (clientLink.ts) in a
 * new tab, only right after a press of the person inside the dashboard, and
 * tells the dashboard nothing about the client. The tab is a page of the app:
 * what the person sees there is decided there, by his own permissions.
 *
 * One bridge lives as long as one mounting of the screen. It reads each
 * question from the server once, so the numbers of an open dashboard never
 * change by themselves: a refresh of the page, or opening the dashboard again,
 * reads them again.
 */
/** The events after which the browser says "the person pressed a moment ago". Heard on this screen only, never from inside the dashboard. */
const SCREEN_PRESS_EVENTS = ['keydown', 'mousedown', 'pointerdown', 'pointerup', 'touchend'] as const;

export function AdminDashboardView({ id, onBack }: { id: string; onBack: () => void }) {
  const { t } = useT();
  const sample = useSample();
  const [card, setCard] = useState<DashboardCard | 'loading' | 'missing' | 'failed'>('loading');
  const [confirming, setConfirming] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [readAt, setReadAt] = useState<Date | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let cancelled = false;
    setCard('loading');
    api
      .adminGetDashboard(id)
      .then((reply) => {
        if (!cancelled) setCard(reply.dashboard);
      })
      .catch((err) => {
        if (!cancelled) setCard(err instanceof ApiError && err.status === 404 ? 'missing' : 'failed');
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    // The fictional page of the sample of the app asks for nothing, and the sample sends no request.
    if (sample) return;
    setReadAt(null);
    const bridge = createDashboardBridge(api.adminReadDataPageForDashboard, () => setReadAt(new Date()));
    // When this screen last opened a tab for the dashboard: one press opens at most one.
    let lastOpenAt: number | null = null;
    // When the person last pressed on this screen itself. A press inside the dashboard never reaches these
    // listeners (it is another page), so it is told apart from a press here. The press that opened the
    // dashboard counts: a dashboard cannot open a tab when it loads.
    let screenPressAt: number | null = navigator.userActivation?.isActive === true ? Date.now() : null;
    const onScreenPress = () => {
      screenPressAt = Date.now();
    };
    for (const name of SCREEN_PRESS_EVENTS) window.addEventListener(name, onScreenPress, true);
    const onMessage = (event: MessageEvent) => {
      // Only the dashboard this screen shows is answered: the page inside the wrapper of the frame.
      // The origin of that page is opaque ("null"), so the window is the check, not the origin.
      const wrapper = frameRef.current?.contentWindow;
      if (!wrapper || !event.source) return;
      let page: Window | null = null;
      try {
        page = wrapper.frames[0] ?? null;
      } catch {
        page = null;
      }
      if (!page || event.source !== page) return;
      const target = page;
      const open = openClientRequest(event.data);
      if (open) {
        if ('code' in open) {
          target.postMessage(openClientReply(open.id, { ok: false, code: open.code }), '*');
          return;
        }
        // A press inside the dashboard makes the browser report a press to the pages that hold it, so this
        // window sees it. A browser that cannot say whether the person pressed opens nothing.
        const pressed = navigator.userActivation?.isActive === true;
        const now = Date.now();
        const since = (at: number | null): number | null => (at === null ? null : now - at);
        if (!mayOpenClientNow({ pressed, sinceScreenPressMs: since(screenPressAt), sinceLastOpenMs: since(lastOpenAt) })) {
          target.postMessage(openClientReply(open.id, { ok: false, code: 'no_press' }), '*');
          return;
        }
        lastOpenAt = now;
        // No handle to the new tab is kept, and the new tab gets none to this one.
        window.open(clientLinkOf(open.clientId, window.location.origin), '_blank', 'noopener,noreferrer');
        target.postMessage(openClientReply(open.id, { ok: true }), '*');
        return;
      }
      const pending = bridge.answer(event.data);
      if (!pending) return;
      void pending.then((reply) => target.postMessage(reply, '*'));
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      for (const name of SCREEN_PRESS_EVENTS) window.removeEventListener(name, onScreenPress, true);
    };
  }, [id, sample]);

  const remove = () => {
    setDeleteFailed(false);
    api
      .adminDeleteDashboard(id)
      .then(onBack)
      .catch(() => setDeleteFailed(true));
  };

  // The address of this screen on this site: what a Claude Code session is given to change the dashboard.
  const address = `${window.location.origin}${window.location.pathname}${routeHash({ screen: 'dashboard', id })}`;

  return (
    <div className="dashboard-page">
      <div className="btn-row">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          ← {t.dashboardBack}
        </button>
      </div>

      {card === 'missing' ? (
        <div className="error-banner">{t.dashboardNotFound}</div>
      ) : card === 'failed' ? (
        <div className="error-banner">{t.dashboardLoadFailed}</div>
      ) : card === 'loading' ? (
        <p className="muted">{t.loading}</p>
      ) : (
        <>
          <section className="card dashboard-head">
            <div className="dashboard-head-text">
              <h2 className="dashboard-title">{card.name}</h2>
              {card.description && <p className="muted">{card.description}</p>}
              <DashboardFacts card={card} />
            </div>
            {card.canChange && (
              <div className="btn-row dashboard-actions">
                <Gate permission="dashboards.create">
                  <CopyButton text={`Change this FiscalMind dashboard with the fiscalmind-dashboards skill: ${address}`} label={t.dashboardCopyEdit} />
                </Gate>
                <Gate permission="dashboards.create">
                  <button type="button" className="btn btn-danger" onClick={() => setConfirming(true)}>
                    {t.dashboardDelete}
                  </button>
                </Gate>
              </div>
            )}
          </section>

          {deleteFailed && <div className="error-banner">{t.dashboardDeleteFailed}</div>}
          {readAt && (
            <p className="muted dashboard-read-at" role="status">
              {t.dashboardNumbersReadAt(readAt.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }))}
            </p>
          )}

          {sample ? (
            <iframe className="dashboard-frame" title={t.dashboardFrameTitle} sandbox="allow-scripts" srcDoc={sample.dashboardPage ?? ''} />
          ) : (
            <iframe ref={frameRef} className="dashboard-frame" title={t.dashboardFrameTitle} src={api.adminDashboardFrameUrl(id)} />
          )}

          {confirming && (
            <ConfirmModal
              title={t.dashboardDeleteTitle}
              note={t.dashboardDeleteNote(card.name)}
              confirmLabel={t.dashboardDelete}
              danger
              onConfirm={remove}
              onClose={() => setConfirming(false)}
            />
          )}
        </>
      )}
    </div>
  );
}
