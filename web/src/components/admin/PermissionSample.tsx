import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PermissionCatalog, PermissionRow } from '../../api';
import { useT } from '../../i18n';
import { DRAWN_PERMISSIONS } from '../../sample/drawnPermissions';
import { readFrameMessage, SAMPLE_PATH, SIDE_HASH, sideOfHash, trustedSender, type PageMessage, type SampleSide } from '../../sample/sampleMessages';
import { changedRows, switchOff, switchOn } from './permissionSwitches';

interface Props {
  /** Every permission of the server's list. */
  rows: PermissionRow[];
  /** The whole list as the server gave it: the permissions screen inside the sample shows it. */
  catalog: PermissionCatalog;
  /** What the person holds, as the page shows it now. */
  held: ReadonlySet<string>;
  fullAdmin: boolean;
  /** Whether the viewer may change the access of this person. */
  editable: boolean;
  /** Switches one permission by the rules of the page: it saves, and asks first when other permissions go off with it. */
  onToggle: (key: string) => void;
  /** The permissions the sample does not draw, as tabs of cards after the two tabs of the sample: one tab per group. Empty when every permission is drawn. */
  rowPanes: readonly RowPane[];
}

/** One tab of cards of the sample card: its key, the label of its tab and its content. */
export interface RowPane {
  key: string;
  title: string;
  pane: ReactNode;
}

/** The account side is offered once the sample draws something of it. */
const ACCOUNT_DRAWN = Object.values(DRAWN_PERMISSIONS).some((drawn) => sideOfHash(drawn.hash) === 'account');

/**
 * The sample of the app on the page of a person (openspec `visual-permissions`,
 * capability `permission-sample-app`): the real screens with fictional data, in
 * a frame. A tab of the sample is a place: a press opens it, and the bar above
 * the sample gives or takes its permission. A button or a part of a screen
 * that a permission decides is itself the control. The frame only shows and
 * reports; the page keeps the access and saves it.
 */
export function PermissionSample({ rows, catalog, held, fullAdmin, editable, onToggle, rowPanes }: Props) {
  const { t } = useT();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  /** Goes up each time the frame says it is ready (also after it reloads), so the access is sent again. */
  const [readyCount, setReadyCount] = useState(0);
  const [place, setPlace] = useState<{ key: string; side: SampleSide } | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  /** The permission of the part that was pressed in the sample: the bar speaks of it. Null: the bar speaks of the open tab. */
  const [picked, setPicked] = useState<string | null>(null);
  const [height, setHeight] = useState(640);
  /** What the card shows: the sample of the app, or the rows of the permissions with no picture. */
  // 'sample', or the key of the open tab of cards.
  const [view, setView] = useState<string>('sample');
  const rowPane = rowPanes.find((pane) => pane.key === view) ?? null;
  const showRows = rowPane != null;
  const showRowsRef = useRef(showRows);
  showRowsRef.current = showRows;

  const byKey = useMemo(() => new Map(rows.map((row) => [row.key, row])), [rows]);
  const names = useMemo(() => Object.fromEntries(rows.map((row) => [row.key, row.nameHe])), [rows]);

  const post = useCallback((message: PageMessage) => {
    frameRef.current?.contentWindow?.postMessage(message, window.location.origin);
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!trustedSender(event, window.location.origin, frameRef.current?.contentWindow)) return;
      const message = readFrameMessage(event.data);
      if (!message) return;
      switch (message.type) {
        case 'fm-sample-ready':
          setReadyCount((count) => count + 1);
          break;
        case 'fm-sample-pick':
          // A press in the sample never changes access: it only says what the bar speaks of. The one button of the bar gives and takes.
          setPicked(message.key);
          break;
        case 'fm-sample-place':
          setPlace({ key: message.key, side: message.side });
          break;
        case 'fm-sample-hover':
          setHovered(message.key);
          break;
        case 'fm-sample-height':
          // A hidden frame has no height of its own to report.
          if (!showRowsRef.current) setHeight(message.height);
          break;
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // The frame shows what the page shows: after it loads, and after every change (also one the server refused).
  useEffect(() => {
    if (readyCount === 0) return;
    post({ type: 'fm-sample-state', held: [...held], fullAdmin, editable, names, catalog, picked });
  }, [readyCount, held, fullAdmin, editable, names, catalog, picked, post]);

  // The frame is as tall as its content, so a dialog of the sample must open in the part of it that is in view.
  useEffect(() => {
    if (readyCount === 0) return;
    let waiting = 0;
    const report = () => {
      waiting = 0;
      const frame = frameRef.current;
      if (!frame) return;
      const rect = frame.getBoundingClientRect();
      // The strip with the bar stays at the top of the screen, over the top of the frame: the part in view starts under it.
      const stripBottom = topRef.current?.getBoundingClientRect().bottom ?? 0;
      const top = Math.max(0, stripBottom - rect.top);
      const bottom = Math.min(rect.height, window.innerHeight - rect.top);
      post({ type: 'fm-sample-view', top, height: Math.max(0, bottom - top) });
    };
    const schedule = () => {
      if (!waiting) waiting = window.requestAnimationFrame(report);
    };
    report();
    // The page scrolls inside the admin shell, not the window: listen in the capture phase.
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      if (waiting) window.cancelAnimationFrame(waiting);
    };
  }, [readyCount, height, post]);

  const has = (key: string) => fullAdmin || held.has(key);
  // The bar speaks of the part that was pressed, else of the open tab. Its button is the only thing that gives or takes a permission.
  const barKey = picked ?? place?.key ?? null;
  const barRow = barKey ? byKey.get(barKey) : undefined;
  const barHeld = barKey ? has(barKey) : false;
  /** The other permissions that a switch of this one switches with it, by the rules of the page. */
  const goesWith = useCallback(
    (key: string) => {
      if (fullAdmin) return null;
      const on = held.has(key);
      const next = on ? switchOff(rows, held, key) : switchOn(rows, held, key);
      const { added, removed } = changedRows(rows, held, next);
      const others = (on ? removed : added).filter((other) => other !== key).map((other) => names[other] ?? other);
      return others.length > 0 ? { on, names: others.join(', ') } : null;
    },
    [held, fullAdmin, rows, names],
  );
  const barTogether = useMemo(() => (barKey ? goesWith(barKey) : null), [barKey, goesWith]);

  // The line under the bar: the part under the pointer or under keyboard focus. With neither, the line is empty.
  const lineKey = hovered;
  const lineRow = lineKey ? byKey.get(lineKey) : undefined;
  const together = useMemo(() => (lineRow ? goesWith(lineRow.key) : null), [lineRow, goesWith]);

  return (
    <div className="card permission-card perm-sample">
      <h3>{t.personSampleTitle}</h3>
      <p className="muted permission-hint">{t.personSampleNote}</p>

      <div className="perm-sample-book">
        {/* The tabs of one box: the open one is joined to the box under it. */}
        {(ACCOUNT_DRAWN || rowPanes.length > 0) && (
          <div className="perm-sample-sides" role="tablist" aria-label={t.personSampleSideLabel}>
            {(ACCOUNT_DRAWN ? (['admin', 'account'] as const) : (['admin'] as const)).map((side) => {
              const open = !showRows && place?.side === side;
              return (
                <button
                  key={side}
                  type="button"
                  role="tab"
                  className={`perm-sample-tab ${open ? 'active' : ''}`}
                  aria-selected={open}
                  onClick={() => {
                    setView('sample');
                    post({ type: 'fm-sample-go', hash: SIDE_HASH[side] });
                  }}
                >
                  {t.personSampleSide[side]}
                </button>
              );
            })}
            {/* The permissions the sample does not draw: a tab of cards with switches per group, in place of the sample. */}
            {rowPanes.map((pane) => (
              <button
                key={pane.key}
                type="button"
                role="tab"
                className={`perm-sample-tab ${rowPane?.key === pane.key ? 'active' : ''}`}
                aria-selected={rowPane?.key === pane.key}
                data-rows={pane.key}
                onClick={() => setView(pane.key)}
              >
                {pane.title}
              </button>
            ))}
          </div>
        )}

        <div className="perm-sample-panel" role="tabpanel">
          {/* One thin strip that stays at the top of the screen while the page scrolls: the bar, and next to it the line of the thing under the pointer. */}
          <div ref={topRef} className="perm-sample-top" hidden={showRows}>
            {/* The bar speaks of the part that was pressed, else of the open place: its name and one switch. The switch says whether the person holds it and changes it, so there is no state label next to an action button. It is above the sample, never between its tab row and its screen. */}
            <div className={`perm-sample-bar ${barHeld ? 'perm-sample-bar-held' : 'perm-sample-bar-off'}`} title={barRow?.doesHe}>
              <span className="perm-sample-bar-name">{barRow?.nameHe ?? barKey ?? '…'}</span>
              {/* Said before the press: the switch also switches these. */}
              {barTogether && <span className="perm-sample-bar-with">{barTogether.on ? t.personSampleGoesOffWith(barTogether.names) : t.personSampleGoesOnWith(barTogether.names)}</span>}
              <button
                type="button"
                role="switch"
                className={`perm-switch ${barHeld ? 'perm-switch-on' : ''}`}
                aria-checked={barHeld}
                aria-label={t.personSwitchLabel(barRow?.nameHe ?? barKey ?? '')}
                title={barHeld ? t.personSampleHeld : t.personSampleNotHeld}
                disabled={!barKey || !editable || fullAdmin}
                onClick={() => {
                  if (!barKey) return;
                  onToggle(barKey);
                }}
              >
                <span className="perm-switch-thumb" aria-hidden="true" />
              </button>
            </div>

            {/* One line, cut with dots when it is long: the whole text is in its tooltip. What goes on or off together comes first, so it is not the part that is cut. */}
            <p
              className="perm-sample-line"
              aria-live="polite"
              title={lineRow ? `${lineRow.nameHe}: ${lineRow.doesHe}${together ? ` ${together.on ? t.personSampleGoesOffWith(together.names) : t.personSampleGoesOnWith(together.names)}` : ''}` : undefined}
            >
              {lineRow ? (
                <>
                  <strong>{lineRow.nameHe}</strong>
                  <span className={`badge ${has(lineRow.key) ? 'perm-sample-held' : 'badge-neutral'}`}>{has(lineRow.key) ? t.personSampleHeld : t.personSampleNotHeld}</span>
                  {together && <span className="perm-sample-line-with">{together.on ? t.personSampleGoesOffWith(together.names) : t.personSampleGoesOnWith(together.names)}</span>}
                  <span className="perm-sample-line-does">{lineRow.doesHe}</span>
                </>
              ) : (
                <span className="muted">{t.personSampleLineEmpty}</span>
              )}
            </p>
          </div>

          {rowPane?.pane}
          {/* The frame stays loaded while the rows are shown, so the sample is where the admin left it. */}
          <iframe ref={frameRef} className="perm-sample-frame" title={t.personSampleFrameTitle} src={`${SAMPLE_PATH}${SIDE_HASH.admin}`} scrolling="no" style={{ height }} hidden={showRows} />
        </div>
      </div>
    </div>
  );
}
