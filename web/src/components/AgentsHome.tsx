import type { AgentInstance } from '../api';
import { getAgentUI } from '../agents/registry';
import { groupDescription } from '../agents/groups';
import { useT } from '../i18n';

interface Props {
  agents: AgentInstance[];
  onSelectAgent: (agent: AgentInstance) => void;
  userEmail?: string | null;
  /** Set in the own workspace of a read-only admin: goes back to the admin panel. */
  onOpenAdminPanel?: () => void;
  /** Absent in the monday iframe — identity belongs to monday, so there is nothing to log out of. */
  onLogout?: () => void;
}

/**
 * The top-level agent registry page: one card per enabled agent; picking one
 * swaps the whole working surface to that agent's workspace. Shown only when
 * the accountant has more than one agent — single-agent accounts land
 * straight in their workspace, as the app always has.
 */
export function AgentsHome({ agents, onSelectAgent, userEmail, onOpenAdminPanel, onLogout }: Props) {
  const { t } = useT();
  return (
    <div className="agents-home">
      <div className="agents-home-header">
        <div className="brand">
          <img className="brand-mark" src="/petal-seal.svg" alt={t.logoAlt} />
          <span>FiscalMind</span>
        </div>
        <h1>{t.agentsHomeTitle}</h1>
        <p className="muted">{t.agentsHomeHint}</p>
      </div>
      {agents.length === 0 ? (
        <div className="agents-home-empty muted">{t.agentsNoneEnabled}</div>
      ) : (
        <div className="agents-grid">
          {agents.map((agent) => {
            const ui = getAgentUI(agent.agentType);
            return (
              <button key={agent.id} className="card agent-card" onClick={() => onSelectAgent(agent)}>
                <span className="agent-card-icon">{ui.icon}</span>
                <span className="agent-card-text">
                  <span className="agent-card-name">{agent.name}</span>
                  {/* The description of the group, the same for every flavour: the accountant never sees which flavour he has (openspec `agent-type-groups`). */}
                  <span className="agent-card-desc muted">{groupDescription(ui, t)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {onLogout && (
        <div className="agents-home-footer" title={t.googleAccountTitle}>
          <span className="avatar">{(userEmail?.[0] ?? '·').toUpperCase()}</span>
          <span className="muted" dir="ltr">{userEmail ?? '…'}</span>
          {onOpenAdminPanel && (
            <button className="btn btn-ghost btn-small" onClick={onOpenAdminPanel}>
              {t.openAdminPanel}
            </button>
          )}
          <button className="btn btn-ghost btn-small" onClick={onLogout}>
            {t.logout}
          </button>
        </div>
      )}
    </div>
  );
}
