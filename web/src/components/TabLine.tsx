import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Gate } from '../agents/Gate';
import { useT } from '../i18n';
import { chevronDown, useMenuDismiss, useTopLineSlot } from './AgentSwitcher';
import { fitTabs } from './tabFit';

export interface TabLineItem {
  id: string;
  label: ReactNode;
  /** Admin view-as only: the tab carries the "admin" chip. */
  adminOnly?: boolean;
  /** Number badge on the tab; hidden when 0 or absent. */
  badge?: number;
  /**
   * The permission that shows the tab (openspec `visual-permissions`). The
   * caller already left out a tab the viewer may not see; this only lets the
   * sample of the app mark the tab as a place of that permission.
   */
  permission?: string;
}

/** Space between two tabs — keep in step with `.client-tabs { gap }` in styles.css. */
const TAB_GAP = 4;

function sameIndexes(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

/**
 * A screen's tabs on the workspace top line (openspec `agent-switcher`). The
 * tabs are drawn into the line's slot through a portal, so they share the line
 * with the agent picker and the logo. Tabs that do not fit in the slot leave
 * the line and go into the list behind the downward arrow; the open tab always
 * stays on the line. Outside a workspace (no top line) the tabs draw in place.
 */
export function TabLine({
  tabs,
  activeId,
  onSelect,
  ariaLabel,
}: {
  tabs: TabLineItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel?: string;
}) {
  const { t } = useT();
  const slot = useTopLineSlot();
  const lineRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const moreWrapRef = useRef<HTMLDivElement>(null);
  const [fitted, setFitted] = useState<number[] | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const activeIndex = tabs.findIndex((tab) => tab.id === activeId);
  const tabCount = tabs.length;

  // Reads the real widths from the hidden copy and decides which tabs fit.
  const refit = useCallback(() => {
    const line = lineRef.current;
    const measure = measureRef.current;
    if (!line || !measure) return;
    const cells = Array.from(measure.children) as HTMLElement[];
    const widths = cells.slice(0, tabCount).map((cell) => Math.ceil(cell.getBoundingClientRect().width));
    const moreWidth = Math.ceil(cells[tabCount]?.getBoundingClientRect().width ?? 0);
    const next = fitTabs({
      widths,
      available: Math.floor(line.getBoundingClientRect().width),
      moreWidth,
      gap: TAB_GAP,
      activeIndex,
    });
    setFitted((prev) => (prev && sameIndexes(prev, next) ? prev : next));
  }, [tabCount, activeIndex]);

  // Before every paint: a label, a badge or the open tab may have changed.
  useLayoutEffect(refit);
  // And whenever the line or the tabs' own widths change (window resize, fonts).
  useEffect(() => {
    const line = lineRef.current;
    const measure = measureRef.current;
    if (!line || !measure) return;
    const observer = new ResizeObserver(refit);
    observer.observe(line);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [refit, slot]);

  const visible = (fitted ?? tabs.map((_, i) => i)).filter((i) => i < tabCount);
  const hidden = tabs.map((_, i) => i).filter((i) => !visible.includes(i));
  const hiddenHasBadge = hidden.some((i) => (tabs[i]?.badge ?? 0) > 0);
  const hasHidden = hidden.length > 0;
  useMenuDismiss(moreOpen, moreWrapRef, () => setMoreOpen(false));
  useEffect(() => {
    if (!hasHidden) setMoreOpen(false);
  }, [hasHidden]);

  const inner = (tab: TabLineItem) => (
    <>
      {tab.label}
      {tab.adminOnly && <span className="admin-chip">{t.adminOnlyChip}</span>}
      {(tab.badge ?? 0) > 0 && <span className="tab-badge">{tab.badge}</span>}
    </>
  );
  // A tab with a permission is a place of the sample of the app: the caller filtered the tabs, so the gate hides nothing.
  const asPlace = (tab: TabLineItem, element: ReactElement) =>
    tab.permission ? (
      <Gate key={tab.id} permission={tab.permission} kind="place" shownAlways>
        {element}
      </Gate>
    ) : (
      element
    );
  const tabButton = (tab: TabLineItem) => asPlace(tab,
    <button
      key={tab.id}
      type="button"
      role="tab"
      aria-selected={activeId === tab.id}
      className={`client-tab ${tab.adminOnly ? 'client-tab-admin' : ''} ${activeId === tab.id ? 'active' : ''}`}
      title={tab.adminOnly ? t.adminOnlyTabTitle : undefined}
      onClick={() => onSelect(tab.id)}
    >
      {inner(tab)}
    </button>,
  );

  // No top line around (not inside a workspace): the plain tab row, in place.
  if (slot === undefined) {
    return (
      <div className="client-tabs" role="tablist" aria-label={ariaLabel}>
        {tabs.map(tabButton)}
      </div>
    );
  }
  // The top line is not mounted yet: it is there on the next render.
  if (slot === null) return null;

  return createPortal(
    <div className="tab-line" ref={lineRef}>
      <div className="client-tabs" role="tablist" aria-label={ariaLabel}>
        {visible.map((i) => tabButton(tabs[i]!))}
      </div>
      {hasHidden && (
        <div className="tab-more-wrap" ref={moreWrapRef}>
          <button
            type="button"
            className={`client-tab tab-more-btn${moreOpen ? ' open' : ''}`}
            title={t.moreTabsTitle}
            aria-label={t.moreTabsTitle}
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((value) => !value)}
          >
            {chevronDown}
            {hiddenHasBadge && <span className="tab-more-dot" />}
          </button>
          {moreOpen && (
            <div className="top-menu tab-more-menu" role="menu">
              {hidden.map((i) => {
                const tab = tabs[i]!;
                return asPlace(tab,
                  <button
                    key={tab.id}
                    type="button"
                    className={`account-menu-item ${tab.adminOnly ? 'tab-more-item-admin' : ''}`}
                    role="menuitem"
                    title={tab.adminOnly ? t.adminOnlyTabTitle : undefined}
                    onClick={() => {
                      setMoreOpen(false);
                      onSelect(tab.id);
                    }}
                  >
                    <span className="tab-more-item-label">{inner(tab)}</span>
                  </button>,
                );
              })}
            </div>
          )}
        </div>
      )}
      {/* Hidden copy of every tab and of the arrow: only there to be measured. */}
      <div className="tab-line-measure-clip" aria-hidden="true">
        <div className="tab-line-measure" ref={measureRef}>
          {tabs.map((tab) => (
            <span key={tab.id} className={`client-tab ${tab.adminOnly ? 'client-tab-admin' : ''}`}>
              {inner(tab)}
            </span>
          ))}
          <span className="client-tab tab-more-btn">{chevronDown}</span>
        </div>
      </div>
    </div>,
    slot,
  );
}
