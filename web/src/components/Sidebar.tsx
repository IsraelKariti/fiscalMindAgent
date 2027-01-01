import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Client } from '../api';
import { advisorKeyOf, advisorOptionsOf, clientDotClass, clientDotState, clientMatchesQuery, contactLabel, countByDotColor, displayClientName, dotColorOf, formatTimestamp, formatUsd, isAdvisedBy, isAssignedTo, isDeclined, isOverdueStopped, type AdvisorChoice, type DotFilter } from '../format';
import { dotTitle, useT } from '../i18n';
import { useViewer } from '../agents/ApiContext';
import { Gate } from '../agents/Gate';
import { Dropdown } from './Dropdown';
import { scrollTopToShowRow } from './rowIntoView';

/**
 * Admin roster cost (openspec `admin-roster-cost`): the shared formatter prints
 * 0 as "$0.0000", which reads as noise in a roster — a client with no spend
 * shows a plain "$0".
 */
function formatRosterCost(cost: number): string {
  return cost > 0 ? formatUsd(cost) : '$0';
}

interface Props {
  clients: Client[];
  selectedClientId: string | null;
  settingsSelected: boolean;
  onSelectClient: (clientId: string) => void;
  /** Absent for a limited admin with no permission of the settings screen (openspec `granular-permissions`): the menu item hides. */
  onSelectSettings?: () => void;
  /** Absent for inbound-only agents, whose clients enroll themselves — the + button hides. */
  onAddClient?: () => void;
  /** Absent for a staff viewer (read-only) — the per-row delete button hides. */
  onDeleteClient?: (client: Client) => void;
  /**
   * Admin view-as only (openspec `soft-delete-clients`): the "deleted clients"
   * toggle. Absent for the accountant's own session — the toggle never renders.
   */
  showDeleted?: boolean;
  onToggleShowDeleted?: (on: boolean) => void;
  /** A staff viewer's session (openspec `client-search`): the "my clients only" checkbox opens ticked. */
  viewer?: boolean;
  userEmail: string | null;
  impersonatingEmail: string | null;
  onStopImpersonating?: () => void;
  /** Set in the own workspace of a read-only admin: the menu item that goes back to the admin panel. */
  onOpenAdminPanel?: () => void;
  /** Absent in the monday iframe, where the identity is monday's — the logout button hides. */
  onLogout?: () => void;
}

const icon = {
  plus: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </svg>
  ),
  sliders: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="4" y1="21" x2="4" y2="14" />
      <line x1="4" y1="10" x2="4" y2="3" />
      <line x1="12" y1="21" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12" y2="3" />
      <line x1="20" y1="21" x2="20" y2="16" />
      <line x1="20" y1="12" x2="20" y2="3" />
      <line x1="1" y1="14" x2="7" y2="14" />
      <line x1="9" y1="8" x2="15" y2="8" />
      <line x1="17" y1="16" x2="23" y2="16" />
    </svg>
  ),
  gear: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  eye: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  logout: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  ),
  download: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  ),
  chevronsUpDown: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m7 15 5 5 5-5" />
      <path d="m7 9 5-5 5 5" />
    </svg>
  ),
  user: (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  ),
};

export function Sidebar({
  clients,
  selectedClientId,
  settingsSelected,
  onSelectClient,
  onSelectSettings,
  onAddClient,
  onDeleteClient,
  showDeleted = false,
  onToggleShowDeleted,
  viewer = false,
  userEmail,
  impersonatingEmail,
  onStopImpersonating,
  onOpenAdminPanel,
  onLogout,
}: Props) {
  const { t } = useT();
  // A limited admin without the client list row (openspec `granular-permissions`): a short text stands in place of the list.
  const canSeeClients = useViewer().can('see.clients');
  const [clientQuery, setClientQuery] = useState('');
  // The status control (openspec `client-search`): one pressed button, 'all' on load, not kept across reloads.
  const [statusFilter, setStatusFilter] = useState<DotFilter>('all');
  // The tax advisor picker (openspec `client-search`): 'all', 'me' or one
  // advisor's key. Opens on 'me' for a staff viewer, 'all' for everybody else;
  // not kept across reloads. `advisorPicked` = the person chose by hand.
  const [advisorChoice, setAdvisorChoice] = useState<AdvisorChoice>(viewer ? 'me' : 'all');
  const [advisorPicked, setAdvisorPicked] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!menuWrapRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);
  // Matches what the accountant sees in the list: name, email, and the
  // contact label (phone for WhatsApp-only clients with a synthetic mailbox).
  // Same rule as the overview list (openspec `client-status-indicator`).
  const dotStateOf = (client: Client) =>
    clientDotState({ goal_status: client.goal_status, overdueStopped: isOverdueStopped(client), declined: isDeclined(client) });
  const dotFor = (client: Client) => {
    const state = dotStateOf(client);
    return { cls: clientDotClass(state), title: dotTitle(t, state) };
  };
  // "Me" for the picker: the signed-in person, or the accountant being viewed
  // under admin view-as (the admin sees what the accountant sees).
  const meEmail = impersonatingEmail ?? userEmail;
  const assignedCount = useMemo(() => clients.filter((client) => isAssignedTo(client, meEmail)).length, [clients, meEmail]);
  const hasAdvisors = useMemo(() => clients.some((client) => advisorKeyOf(client) !== ''), [clients]);
  const otherAdvisors = useMemo(() => advisorOptionsOf(clients, meEmail), [clients, meEmail]);
  // The choice in effect is derived, never reset: an advisor who left the
  // loaded list counts as 'all', and so does the opening 'me' of a viewer with
  // no own clients. A 'me' picked by hand stays, even with no own clients.
  const advisorInEffect: AdvisorChoice = !hasAdvisors
    ? 'all'
    : advisorChoice === 'me'
      ? advisorPicked || assignedCount > 0
        ? 'me'
        : 'all'
      : advisorChoice === 'all' || otherAdvisors.some((advisor) => advisor.key === advisorChoice)
        ? advisorChoice
        : 'all';
  const advisorPickerOptions = useMemo(
    () => [
      { value: 'all', label: t.sidebarAdvisorAll },
      { value: 'me', label: t.sidebarAdvisorMe },
      ...otherAdvisors.map((advisor) => ({ value: advisor.key, label: advisor.name })),
    ],
    [otherAdvisors, t],
  );
  const advisorButtonText =
    advisorInEffect === 'all'
      ? t.sidebarAdvisorAllButton
      : advisorInEffect === 'me'
        ? t.sidebarMyClientsToggle
        : (otherAdvisors.find((advisor) => advisor.key === advisorInEffect)?.name ?? t.sidebarAdvisorAllButton);
  // "Questions from the agent" (openspec `team-questions`): every client with an
  // open question, whoever it is addressed to — the same clients that carry the
  // row badge. Composes with the tax advisor picker: the picked advisor's
  // clients with an open question. Hidden when no client has one.
  const [forMeOnly, setForMeOnly] = useState(false);
  const forMeCount = useMemo(() => clients.filter((client) => Boolean(client.openTeamQuestion)).length, [clients]);
  const forMeActive = forMeOnly && forMeCount > 0;
  const baseClients = useMemo(
    () =>
      clients.filter(
        (client) => isAdvisedBy(client, advisorInEffect, meEmail) && (!forMeActive || Boolean(client.openTeamQuestion)),
      ),
    [clients, advisorInEffect, forMeActive, meEmail],
  );
  // Counts describe the loaded list (live or deleted, narrowed by the tax advisor picker), never the search result.
  const statusCounts = useMemo(() => countByDotColor(baseClients.map(dotStateOf)), [baseClients]);
  const visibleClients = useMemo(() => {
    // Status control and search narrow together; name, contact or office file number (openspec `client-search`).
    return baseClients.filter(
      (client) => (statusFilter === 'all' || dotColorOf(dotStateOf(client)) === statusFilter) && clientMatchesQuery(client, clientQuery),
    );
  }, [baseClients, clientQuery, statusFilter]);
  // The row of the open client is shown when the client is opened (openspec
  // `client-list-order`): a press on a row, a client link, a pasted address, a
  // refresh. The list moves once per opened client, at the moment its row is
  // in the shown list; `shownForRef` holds the client it last moved for. So a
  // new order of the list, and a scroll of the person, leave the list in place.
  const listRef = useRef<HTMLUListElement>(null);
  const openRowRef = useRef<HTMLLIElement>(null);
  const shownForRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!selectedClientId) {
      shownForRef.current = null;
      return;
    }
    if (shownForRef.current === selectedClientId) return;
    const list = listRef.current;
    const row = openRowRef.current;
    // No row: a filter removed it, or the list is not loaded yet. Wait for it.
    if (!list || !row || list.clientHeight === 0) return;
    const listBox = list.getBoundingClientRect();
    const rowBox = row.getBoundingClientRect();
    const target = scrollTopToShowRow(
      { scrollTop: list.scrollTop, height: list.clientHeight },
      { top: rowBox.top - listBox.top - list.clientTop + list.scrollTop, height: rowBox.height },
    );
    // Only the list moves: `scrollIntoView` would also scroll what is around the app (the monday embed).
    if (target !== null) list.scrollTop = target;
    shownForRef.current = selectedClientId;
  }, [selectedClientId, visibleClients]);
  const STATUS_BUTTONS: { key: DotFilter; dot: string | null }[] = [
    { key: 'all', dot: null },
    { key: 'blue', dot: 'in-progress' },
    { key: 'green', dot: 'done' },
    { key: 'orange', dot: 'window-ended' },
    { key: 'red', dot: 'refused' },
  ];
  return (
    <nav className="sidebar">
      <div className="sidebar-scroll">
        <div className="side-heading">
          {onAddClient && !showDeleted && (
            <>
              <span className="side-heading-rule" />
              <Gate permission="ws.client.add">
              <button className="icon-btn" onClick={onAddClient} title={t.addClient}>
                {icon.plus}
              </button>
              </Gate>
            </>
          )}
        </div>
        {onToggleShowDeleted && (
          <Gate permission="see.deleted_clients">
          <label className="muted sidebar-deleted-toggle" title={t.sidebarDeletedToggleTitle}>
            <input type="checkbox" checked={showDeleted} onChange={(e) => onToggleShowDeleted(e.target.checked)} />
            {t.sidebarDeletedToggle}
          </label>
          </Gate>
        )}
        {(hasAdvisors || forMeCount > 0) && (
          // Two equal columns; a control shown alone keeps its own half (openspec `client-search`, `team-questions`).
          <div className="sidebar-filter-toggles">
            {hasAdvisors && (
              <Dropdown
                className="sidebar-advisor-picker"
                triggerClassName={`sidebar-filter-toggle ${advisorInEffect !== 'all' ? 'is-active' : ''}`}
                title={t.sidebarMyClientsToggleTitle}
                listMinWidth={200}
                value={advisorInEffect}
                options={advisorPickerOptions}
                onChange={(choice) => {
                  setAdvisorChoice(choice);
                  setAdvisorPicked(true);
                }}
                triggerContent={
                  <>
                    <span className="sidebar-filter-toggle-icon" aria-hidden="true">
                      {icon.user}
                    </span>
                    <span className="sidebar-filter-toggle-text">{advisorButtonText}</span>
                  </>
                }
              />
            )}
            {forMeCount > 0 && (
              <button
                type="button"
                className={`sidebar-filter-toggle sidebar-filter-toggle-questions ${forMeActive ? 'is-active' : ''}`}
                aria-pressed={forMeActive}
                title={t.sidebarQuestionsForMeTitle}
                onClick={() => setForMeOnly((on) => !on)}
              >
                <span className="client-item-question-badge" aria-hidden="true">
                  {t.clientOpenQuestionBadge}
                </span>
                <span className="sidebar-filter-toggle-text">{t.sidebarQuestionsForMe}</span>
              </button>
            )}
          </div>
        )}
        {/* The search box and the status buttons stand for the client list (openspec `visual-permissions`): they exist only with it. */}
        {clients.length > 0 && (
          <Gate permission="see.clients" shownAlways>
          <input
            type="search"
            className="sidebar-search"
            placeholder={t.sidebarSearchPlaceholder}
            aria-label={t.sidebarSearchPlaceholder}
            value={clientQuery}
            onChange={(e) => setClientQuery(e.target.value)}
          />
          </Gate>
        )}
        {clients.length > 0 && (
          <Gate permission="see.clients" shownAlways>
          <div className="status-filter" role="radiogroup" aria-label={t.statusFilterLabel}>
            {STATUS_BUTTONS.map(({ key, dot }) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={statusFilter === key}
                className={`status-filter-btn ${statusFilter === key ? 'is-active' : ''}`}
                title={t.statusFilterTitles[key]}
                onClick={() => setStatusFilter(key)}
              >
                {dot ? <span className={`status-dot status-filter-dot ${dot}`} /> : <span>{t.statusFilterAll}</span>}
                <span className="status-filter-count">{statusCounts[key]}</span>
              </button>
            ))}
          </div>
          </Gate>
        )}
        <Gate permission="see.clients" kind="place" shownAlways>
        <ul className="client-list" ref={listRef}>
          {visibleClients.map((client) => {
            const dot = dotFor(client);
            return (
              <li key={client.id} className="client-row" ref={client.id === selectedClientId ? openRowRef : undefined}>
                <button
                  className={`client-item ${client.id === selectedClientId ? 'selected' : ''}${client.isTest ? ' client-item-test' : ''}`}
                  onClick={() => onSelectClient(client.id)}
                >
                  <span className={`status-dot ${dot.cls}`} title={dot.title} />
                  <span className="client-item-text">
                    <span className="client-item-name">
                      <span className="client-item-name-text">{displayClientName(client.name)}</span>
                      {client.openTeamQuestion && (
                        <span className="client-item-question-badge" title={t.clientOpenQuestionBadgeTitle(client.openTeamQuestion.toName)}>
                          {t.clientOpenQuestionBadge}
                        </span>
                      )}
                      {client.isTest && (
                        <Gate permission="see.test_clients" shownAlways>
                        <span className="admin-chip client-item-test-badge" title={t.testClientBadgeTitle}>
                          {t.testClientBadge}
                        </span>
                        </Gate>
                      )}
                      {client.cost !== undefined && (
                        <Gate permission="see.cost" shownAlways>
                        <span className="client-item-cost" dir="ltr" title={t.rosterCostTitle}>
                          {formatRosterCost(client.cost)}
                        </span>
                        </Gate>
                      )}
                    </span>
                    <span className="client-item-email muted" dir="ltr">
                      {/* Inner wrapper slides on hover when the line is wider than the
                          sidebar, so the whole phone + file number can be read. */}
                      <span className="client-item-email-inner">
                        {contactLabel(client)}
                        {client.agent_fields?.file_number && (
                          <span className="client-item-file" title={t.fileNumberChipTitle}>
                            {t.fileNumberChip(client.agent_fields.file_number)}
                          </span>
                        )}
                      </span>
                    </span>
                    {client.deletedAt && (
                      <span className="client-item-deleted muted">{t.deletedOn(formatTimestamp(client.deletedAt))}</span>
                    )}
                  </span>
                </button>
                {!client.deletedAt && onDeleteClient && (
                <Gate permission="ws.client.delete">
                <button
                  className="client-delete"
                  title={t.deleteClientAction(displayClientName(client.name))}
                  onClick={() => onDeleteClient(client)}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 6h18" />
                    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                  </svg>
                </button>
                </Gate>
                )}
              </li>
            );
          })}
          {!canSeeClients ? (
            <li className="muted sidebar-empty">{t.noPermissionToSee}</li>
          ) : clients.length === 0 && (
            <li className="muted sidebar-empty">{showDeleted ? t.sidebarNoDeleted : t.sidebarNoClients}</li>
          )}
          {clients.length > 0 && visibleClients.length === 0 && (
            <li className="muted sidebar-empty">{t.sidebarNoMatches}</li>
          )}
        </ul>
        </Gate>

      </div>

      {/* The account menu (openspec `sidebar-account-menu`): viewing-as,
          settings and logout live behind the email row. The logo and the agent
          picker are on the workspace top line (openspec `agent-switcher`). */}
      <div className="sidebar-footer">
        <div className="account-menu-wrap" ref={menuWrapRef}>
          {menuOpen && (
            <div className="account-menu" role="menu">
              {impersonatingEmail && (
                <div className="id-card impersonation-card" title={t.impersonationTitle}>
                  <span className="id-card-icon">{icon.eye}</span>
                  <span className="id-card-text">
                    <span className="microlabel">{t.viewingAs}</span>
                    <span className="id-card-value id-card-email" dir="ltr">{impersonatingEmail}</span>
                  </span>
                  <button className="btn btn-ghost btn-small" onClick={onStopImpersonating}>
                    {t.exitImpersonation}
                  </button>
                </div>
              )}
              {impersonatingEmail && <div className="account-menu-divider" />}
              {onOpenAdminPanel && (
                <button
                  className="account-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAdminPanel();
                  }}
                >
                  <span className="nav-item-icon">{icon.eye}</span>
                  <span>{t.openAdminPanel}</span>
                </button>
              )}
              {onSelectSettings && (
              <button
                className={`account-menu-item ${settingsSelected ? 'is-selected' : ''}`}
                role="menuitem"
                aria-current={settingsSelected ? 'page' : undefined}
                onClick={() => {
                  setMenuOpen(false);
                  onSelectSettings();
                }}
              >
                <span className="nav-item-icon">{icon.gear}</span>
                <span>{t.settings}</span>
              </button>
              )}
              {onLogout && (
                <button
                  className="account-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                >
                  <span className="nav-item-icon">{icon.logout}</span>
                  <span>{t.logout}</span>
                </button>
              )}
            </div>
          )}
          <button
            className="account-row account-row-btn"
            title={t.accountMenuTitle}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <img className="account-row-logo" src="/petal-seal.svg" alt={t.logoAlt} />
            <span className="id-card-text">
              <span className="id-card-value id-card-email" dir="ltr">{userEmail ?? '…'}</span>
            </span>
            <span className="account-row-chevron">{icon.chevronsUpDown}</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
