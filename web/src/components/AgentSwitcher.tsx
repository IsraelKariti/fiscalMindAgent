import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useT } from '../i18n';

export interface AgentOption {
  id: string;
  name: string;
  icon: ReactNode;
}

/**
 * The tabs slot of the workspace top line. `undefined` = no top line around
 * (the tabs draw in place), `null` = the line is not mounted yet, otherwise
 * the element the open screen draws its tabs into (`TabLine`).
 */
const TopLineSlotContext = createContext<HTMLElement | null | undefined>(undefined);
export const TopLineSlotProvider = TopLineSlotContext.Provider;
export function useTopLineSlot(): HTMLElement | null | undefined {
  return useContext(TopLineSlotContext);
}

/** Closes an open list on a click outside `wrapRef` and on Escape. */
export function useMenuDismiss(open: boolean, wrapRef: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
    // `close` is a fresh function every render; the listeners only need `open`.
  }, [open, wrapRef]);
}

export const chevronDown = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const check = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

interface Props {
  /** The open agent's display name. */
  agentName: string;
  /** The open agent type's icon. */
  agentIcon: ReactNode;
  /**
   * Every enabled agent — only when there is something to switch to (more than
   * one agent, surface not locked to one type). The picker is a plain label
   * when absent.
   */
  agentOptions?: AgentOption[];
  activeAgentId: string;
  onSwitchAgent: (agentId: string) => void;
  /** Receives the tabs slot element; the workspace hands it to the screens. */
  slotRef: (el: HTMLElement | null) => void;
}

/**
 * The workspace top line (openspec `agent-switcher`): the open screen's tabs
 * (drawn into the slot by `TabLine`), then the agent picker, then the
 * FiscalMind logo at the far end of the line.
 */
export function TopLine({ agentName, agentIcon, agentOptions, activeAgentId, onSwitchAgent, slotRef }: Props) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canSwitch = Boolean(agentOptions && agentOptions.length > 1);
  useMenuDismiss(open, wrapRef, () => setOpen(false));

  const agentLabel = (
    <>
      <span className="agent-menu-icon">{agentIcon}</span>
      <span className="agent-picker-name">{agentName}</span>
    </>
  );
  return (
    <header className="top-line">
      <div className="top-line-inner">
        <div className="top-line-slot" ref={slotRef} />
        <div className="top-line-end">
          {canSwitch ? (
            <div className="agent-picker-wrap" ref={wrapRef}>
              <button
                type="button"
                className="agent-picker agent-picker-btn"
                title={t.switchAgentTitle}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
              >
                {agentLabel}
                <span className={`agent-picker-caret${open ? ' open' : ''}`}>{chevronDown}</span>
              </button>
              {open && (
                <div className="top-menu agent-picker-menu" role="menu">
                  {agentOptions!.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className="account-menu-item"
                      role="menuitemradio"
                      aria-checked={option.id === activeAgentId}
                      onClick={() => {
                        setOpen(false);
                        if (option.id !== activeAgentId) onSwitchAgent(option.id);
                      }}
                    >
                      <span className="agent-menu-icon">{option.icon}</span>
                      <span className="agent-picker-name">{option.name}</span>
                      {option.id === activeAgentId && <span className="agent-menu-check">{check}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="agent-picker">{agentLabel}</div>
          )}
          <div className="brand top-line-brand">
            <img className="brand-mark" src="/petal-seal.svg" alt={t.logoAlt} />
            <span>FiscalMind</span>
          </div>
        </div>
      </div>
    </header>
  );
}
