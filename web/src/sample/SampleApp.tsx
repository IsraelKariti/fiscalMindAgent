import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ViewerProvider, type ViewerValue } from '../agents/ApiContext';
import { AdminDashboard } from '../components/AdminDashboard';
import { Workspace } from '../components/Workspace';
import { setSampleCatalog } from './sampleCatalog';
import { SampleContext, type SampleState } from './sampleContext';
import { placeOf, readPageMessage, SAMPLE_ACCOUNT_EMAIL, sideOfHash, trustedSender, type FrameMessage } from './sampleMessages';
import { SAMPLE_VIEWER } from './fixtures/people';
import { SAMPLE_DASHBOARD_PAGE } from './fixtures/dashboards';

/** A set that holds every permission: the sample shows the app as an admin who holds them all. */
class EveryPermission extends Set<string> {
  override has(): boolean {
    return true;
  }
}

/** A limited admin (so a control that only a full admin has is not drawn) who holds every permission. */
const VIEWER: ViewerValue = { isAdmin: true, readOnly: false, permissions: new EveryPermission() };

interface Shown {
  held: ReadonlySet<string>;
  fullAdmin: boolean;
  editable: boolean;
  names: Readonly<Record<string, string>>;
  picked: string | null;
}

/** Before the page of the person sends his access, and when the sample is opened on its own: nothing is held, and no press changes anything. */
const NOTHING: Shown = { held: new Set(), fullAdmin: false, editable: false, names: {}, picked: null };

const nothing = () => {};

/**
 * The sample of the app (openspec `visual-permissions`, capability
 * `permission-sample-app`): the real admin dashboard and the real workspace,
 * with fictional data, inside the frame of the page of a person. It is only a
 * view: it shows what the person holds, and tells the page what was pressed.
 * The page keeps the access, saves it and asks in its dialog.
 */
export function SampleApp() {
  const [hash, setHash] = useState(() => window.location.hash);
  const [shown, setShown] = useState<Shown>(NOTHING);
  const [openTab, setOpenTab] = useState<string | null>(null);
  const page = window.parent !== window ? window.parent : null;
  const pageRef = useRef(page);

  const post = useCallback((message: FrameMessage) => {
    pageRef.current?.postMessage(message, window.location.origin);
  }, []);

  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!trustedSender(event, window.location.origin, pageRef.current)) return;
      const message = readPageMessage(event.data);
      if (!message) return;
      if (message.type === 'fm-sample-state') {
        setSampleCatalog(message.catalog);
        setShown({ held: new Set(message.held), fullAdmin: message.fullAdmin, editable: message.editable, names: message.names, picked: message.picked });
      }
      else if (message.type === 'fm-sample-go') window.location.hash = message.hash;
      else {
        const root = document.documentElement;
        root.style.setProperty('--sample-view-top', `${Math.max(0, message.top)}px`);
        root.style.setProperty('--sample-view-height', `${Math.max(0, message.height)}px`);
      }
    };
    window.addEventListener('message', onMessage);
    post({ type: 'fm-sample-ready' });
    return () => window.removeEventListener('message', onMessage);
  }, [post]);

  // The frame takes the height of its content, so the page scrolls as a whole.
  useEffect(() => {
    const root = document.getElementById('root');
    if (!root) return;
    let last = 0;
    const report = () => {
      const height = Math.ceil(root.getBoundingClientRect().height);
      if (height > 0 && height !== last) {
        last = height;
        post({ type: 'fm-sample-height', height });
      }
    };
    const observer = new ResizeObserver(report);
    observer.observe(root);
    report();
    return () => observer.disconnect();
  }, [post]);

  const side = sideOfHash(hash);
  const place = placeOf(hash, side === 'account' ? openTab : null);
  useEffect(() => post({ type: 'fm-sample-place', key: place, side }), [post, place, side]);

  // Another screen or another tab: the part that was picked may be gone, so the bar speaks of the open tab again.
  useEffect(() => post({ type: 'fm-sample-pick', key: null }), [post, hash, openTab]);
  // While a part is picked, the green line is on it and not on the open tab.
  const picked = shown.picked;
  useEffect(() => {
    document.documentElement.classList.toggle('sample-picked', picked !== null);
  }, [picked]);

  // The screen of an open place the person does not hold is shown grey.
  const placeHeld = shown.fullAdmin || shown.held.has(place);
  useEffect(() => {
    document.documentElement.classList.toggle('sample-place-off', !placeHeld);
  }, [placeHeld]);

  // The line of the page names the permission under the pointer, else the one under keyboard focus.
  // With neither, the line is empty.
  const pointed = useRef<{ pointer: string | null; focus: string | null }>({ pointer: null, focus: null });
  const point = useCallback(
    (next: Partial<{ pointer: string | null; focus: string | null }>) => {
      const before = pointed.current.pointer ?? pointed.current.focus;
      pointed.current = { ...pointed.current, ...next };
      const key = pointed.current.pointer ?? pointed.current.focus;
      if (key !== before) post({ type: 'fm-sample-hover', key });
    },
    [post],
  );
  // The pointer is on no marked thing: it moved to a plain part of the screen, or it left the sample.
  // A marked thing that a screen change removed from under the pointer reports no leave of its own.
  useEffect(() => {
    const onOver = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.perm-gate[data-permission]')) point({ pointer: null });
    };
    const onLeave = () => point({ pointer: null });
    document.addEventListener('mouseover', onOver);
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      document.removeEventListener('mouseover', onOver);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, [point]);
  const state = useMemo<SampleState>(() => {
    return {
      ...shown,
      dashboardPage: SAMPLE_DASHBOARD_PAGE,
      pick: (key) => post({ type: 'fm-sample-pick', key }),
      hover: (key) => point({ pointer: key }),
      focus: (key) => point({ focus: key }),
      openTab: setOpenTab,
    };
  }, [shown, post, point]);

  return (
    <SampleContext.Provider value={state}>
      <ViewerProvider value={VIEWER}>
        {side === 'admin' ? (
          <AdminDashboard userEmail={SAMPLE_VIEWER.email} userId={SAMPLE_VIEWER.id} onLogout={nothing} />
        ) : (
          <Workspace userEmail={SAMPLE_VIEWER.email} impersonatingEmail={SAMPLE_ACCOUNT_EMAIL} onStopImpersonating={nothing} onLogout={nothing} hashRouting />
        )}
      </ViewerProvider>
    </SampleContext.Provider>
  );
}
