import { ApiError, type AgentInstance } from '../../api';
import { adminAgentName, adminAgentTypeName, flavoursLeftBehind } from '../../agents/groups';
import { getAgentUI } from '../../agents/registry';
import { useT, type Messages } from '../../i18n';

/**
 * The texts of the flavour rule on the admin screens (openspec
 * `agent-type-groups`): an accountant has at most one turned-on flavour of a
 * group, and switching to another flavour moves no client. Admin screens only:
 * the accountant never reads a flavour name.
 */

/** The Hebrew line for the server's refusal `group_flavour_on`: which flavour is on for the accountant. */
export function flavourOnMessage(err: ApiError, t: Messages): string {
  const onAgentType = (err.data as { onAgentType?: unknown } | undefined)?.onAgentType;
  return t.adminFlavourOn(adminAgentTypeName(getAgentUI(typeof onAgentType === 'string' ? onAgentType : ''), t));
}

/**
 * Shown where an admin turns a flavour on: one line per turned-off agent of the
 * same group that holds clients. Those clients stay with that agent and are
 * not moved to the flavour that is turned on.
 */
export function FlavourClientsNote({ agentType, agents }: { agentType: string; agents: readonly AgentInstance[] }) {
  const { t } = useT();
  const left = flavoursLeftBehind(agentType, agents);
  if (left.length === 0) return null;
  return (
    <>
      {left.map((agent) => (
        <p key={agent.id} className="muted flavour-clients-note">
          {t.adminFlavourClientsStay(agent.clientCount ?? 0, adminAgentName(agent.name, getAgentUI(agent.agentType), t))}
        </p>
      ))}
    </>
  );
}
