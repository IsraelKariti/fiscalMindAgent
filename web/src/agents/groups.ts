/**
 * The groups of agent types, as the screens name them (openspec
 * `agent-type-groups`). A group is the work an agent does for the office. The
 * accountant sees the group only: its name is the name of his agent, its
 * description is the text of his home screen. A type of a group with more than
 * one type is a flavour of it, and its flavour name is shown on admin screens
 * only.
 *
 * The group of a type is the server's (`src/agents/collectorTypes.ts` ·
 * `AGENT_TYPE_GROUPS`); tests/agentTypeGroups.test.ts keeps the two equal, and
 * fails for a group of several types where one has no flavour name.
 *
 * No React and no import here, so the tests read the file directly. The keys
 * are checked against the strings of the screens in `registry.ts`.
 */
export type AgentGroupKey = 'capital_declaration' | 'annual_report';

export const AGENT_GROUPS = {
  capital_declaration: { nameKey: 'agentDeclarationOfCapitalName', descriptionKey: 'agentDeclarationOfCapitalDesc' },
  annual_report: { nameKey: 'agentAnnualReportName', descriptionKey: 'agentAnnualReportDesc' },
} as const satisfies Record<AgentGroupKey, { nameKey: string; descriptionKey: string }>;

export const AGENT_TYPE_GROUP = {
  declaration_of_capital: { group: 'capital_declaration', flavourNameKey: 'agentFlavourWithForm' },
  capital_declaration_formless: { group: 'capital_declaration', flavourNameKey: 'agentFlavourFormless' },
  annual_report_assistant: { group: 'annual_report' },
} as const satisfies Record<string, { group: AgentGroupKey; flavourNameKey?: string }>;

/** Every string key the two tables name: `registry.ts` fails to compile when one is no plain string of the screens. */
export type AgentGroupStringKey =
  | (typeof AGENT_GROUPS)[AgentGroupKey]['nameKey' | 'descriptionKey']
  | Extract<(typeof AGENT_TYPE_GROUP)[keyof typeof AGENT_TYPE_GROUP], { flavourNameKey: string }>['flavourNameKey'];

/** The same table, readable by any agent type id. */
const TYPE_GROUP: Readonly<Record<string, { group: AgentGroupKey; flavourNameKey?: string }>> = AGENT_TYPE_GROUP;

/** The texts these functions read: the strings of the screen, by key. */
type Strings = Readonly<Record<string, unknown>>;
const text = (t: Strings, key: string): string => String(t[key] ?? key);

/** What the screens know of a type that is in no group (a retired type of an old usage row): its own name and description. */
interface TypeTexts {
  agentType: string;
  nameKey: string;
  descriptionKey: string;
}

/** The group of an agent type; undefined for a type that is in none. */
export function groupOfAgentType(agentType: string): AgentGroupKey | undefined {
  return Object.hasOwn(TYPE_GROUP, agentType) ? TYPE_GROUP[agentType]!.group : undefined;
}

/** The name of the group of a type: the name an accountant sees for an agent of any flavour of it. */
export function groupName(ui: TypeTexts, t: Strings): string {
  const group = groupOfAgentType(ui.agentType);
  return text(t, group ? AGENT_GROUPS[group].nameKey : ui.nameKey);
}

/** The description of the group of a type: the text of the accountant's home screen, the same for every flavour. */
export function groupDescription(ui: TypeTexts, t: Strings): string {
  const group = groupOfAgentType(ui.agentType);
  return text(t, group ? AGENT_GROUPS[group].descriptionKey : ui.descriptionKey);
}

/** ADMIN SCREENS ONLY. The flavour name of a type; null for a type that is alone in its group. */
export function flavourName(agentType: string, t: Strings): string | null {
  const key = Object.hasOwn(TYPE_GROUP, agentType) ? TYPE_GROUP[agentType]!.flavourNameKey : undefined;
  return key ? text(t, key) : null;
}

/** ADMIN SCREENS ONLY. The name of an agent type for an admin: the group name, and the flavour name when the type has one. */
export function adminAgentTypeName(ui: TypeTexts, t: Strings): string {
  const flavour = flavourName(ui.agentType, t);
  return flavour ? `${groupName(ui, t)} · ${flavour}` : groupName(ui, t);
}

/** ADMIN SCREENS ONLY. An agent of an accountant for an admin: the name the accountant sees, and the flavour name when the type has one. */
export function adminAgentName(storedName: string | null | undefined, ui: TypeTexts, t: Strings): string {
  const flavour = flavourName(ui.agentType, t);
  const name = storedName ?? groupName(ui, t);
  return flavour ? `${name} · ${flavour}` : name;
}

/** One agent of an accountant, as far as the flavour rule reads it. */
interface AgentOfAccountant {
  agentType: string;
  enabled: boolean;
  clientCount?: number;
}

/** The turned-on agent of the accountant that is another flavour of the group of `agentType`: while it is on, the server refuses to turn `agentType` on. */
export function flavourThatBlocks<A extends AgentOfAccountant>(agentType: string, agents: readonly A[]): A | undefined {
  const group = groupOfAgentType(agentType);
  if (!group) return undefined;
  return agents.find((a) => a.enabled && a.agentType !== agentType && groupOfAgentType(a.agentType) === group);
}

/** The turned-off agents of the same group that hold clients: those clients stay with them when `agentType` is turned on. */
export function flavoursLeftBehind<A extends AgentOfAccountant>(agentType: string, agents: readonly A[]): A[] {
  const group = groupOfAgentType(agentType);
  if (!group) return [];
  return agents.filter((a) => !a.enabled && a.agentType !== agentType && groupOfAgentType(a.agentType) === group && (a.clientCount ?? 0) > 0);
}
