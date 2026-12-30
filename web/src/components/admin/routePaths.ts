// The admin addresses, with no browser or React import, so a unit test can load them (tests/adminRoute.test.ts).
/**
 * Admin navigation state, encoded in the URL hash so refresh, back/forward
 * and deep links all work without a router dependency:
 *   #/                                   platform overview
 *   #/dashboards                         the dashboards the admins pushed: one card each
 *   #/dashboards/:id                     one dashboard, shown in full (shareable)
 *   #/accountants                        roster table
 *   #/accountants/:email                 one accountant's page
 *   #/accountants/:email/agents/:type    one agent of that accountant
 *   #/as/:email/...                      impersonation deep link (workspaceRoute.ts)
 *                                        → that accountant's page, hash untouched
 *   #/agents                             the agent types
 *   #/agents/:agentType                  one agent type, prompt tab: its prompt, input sections and tools
 *   #/agents/:agentType/variables        one agent type, variables tab: the {{name}} variables of its prompt
 *   #/agents/:agentType/tools            one agent type, tools tab: the tools its planner offers to the model
 *   #/agents/:agentType/tools/:name      one agent type, tools tab, opened on one tool (its name, for example `tie_file`)
 *   #/agents/:agentType/documents        one agent type, documents tab: what the models are told about each document type
 *   #/agents/:agentType/documents/:type  one agent type, documents tab, opened on one document type (`generic` = the shared instructions)
 *   #/agents/:agentType/stages           one agent type, stages tab: every kind of request it sends to a model
 *   #/agents/:agentType/stages/:stage    one agent type, stages tab, opened on one stage (its key, for example `file_classification`)
 *   #/agents/:agentType/checks           one agent type, code checks tab: the code checks of the model answers, a group per stage
 *   #/agents/:agentType/checks/:id       one agent type, code checks tab, opened on one check (its id, for example `set_company_in_quote`)
 *                                        or on the group of one stage (its key, for example `file_classification`)
 *   #/agents/:agentType/judge            one agent type, judge tab: the message judge, its mode and its judgments
 *   #/agents/:agentType/judge/:key       one agent type, judge tab, opened on one judgment (its key, for example `grounded`)
 *   #/agents/:agentType/functions        one agent type, functions tab: the functions that build the values of the stage variables
 *   #/agents/:agentType/functions/:name  one agent type, functions tab, opened on one function (its name, for example `catalogLines`)
 *   #/agents/:agentType/models           one agent type, models tab: the model of each stage
 *   #/agents/:agentType/forms            one agent type, forms tab: the WhatsApp forms of its questions
 *   #/agents/:agentType/prompt/:section  one agent type, prompt tab, opened on one section of the system instructions
 *                                        (or on the RUN CONTEXT block of the input: section `run_context`)
 *   #/usage                              LLM spend analytics
 *   #/fallbacks                          share of LLM calls handed to the backup model
 *   #/audit                              audit trail + anomaly alerts
 *   #/review                             pilot message review queue
 *   #/llm-calls                          per-call LLM log browser
 *   #/llm-calls/:callId                  one call's drill-down (shareable)
 *   #/compare                            model testing: the score of every model and the graded answers
 *   #/compare/:callId                    one planner call, where it is rerun on another model (shareable)
 *   #/compare/:callId/:runId             the same call with one saved rerun shown (shareable)
 *   #/compare/checks/:model              the rule checks of one model (shareable)
 *   #/compare/checks/:model/:checkKey    the same screen with one check's failed answers open
 *   #/site-access                        external-site access monitor
 *   #/site-access/sessions/:id           one fetch session's step evidence
 *   #/twilio                             Twilio phone numbers and who uses each
 *   #/permissions                        who has which access
 *   #/permissions/:userId                one person: his permissions, one row each
 *   #/settings                           platform settings
 */
export type AdminRoute =
  | { screen: 'overview' }
  | { screen: 'dashboards' }
  | { screen: 'dashboard'; id: string }
  | { screen: 'accountants' }
  | { screen: 'accountant'; email: string }
  | { screen: 'agent'; email: string; agentType: string }
  | { screen: 'agents' }
  | { screen: 'agentType'; agentType: string; tab?: AgentTypeTab; section?: string }
  | { screen: 'usage' }
  | { screen: 'siteAccess' }
  | { screen: 'fetchEvidence'; sessionId: string }
  | { screen: 'twilio' }
  | { screen: 'versions' }
  | { screen: 'fallbacks' }
  | { screen: 'audit' }
  | { screen: 'review' }
  | { screen: 'llmCalls'; callId?: string }
  | { screen: 'compare'; callId?: string; runId?: string; checks?: { model: string; check?: string } }
  | { screen: 'llmStages' }
  | { screen: 'permissions' }
  | { screen: 'person'; userId: string }
  | { screen: 'settings' };

/**
 * The tabs of the admin panel in the order the panel shows them, each with the
 * permission that opens it (openspec `granular-permissions`, "Screen
 * permissions"). A limited admin sees only the tabs he holds; the first of
 * them is the screen he lands on.
 */
export const ADMIN_TABS = [
  { tab: 'overview', permission: 'screen.overview' },
  { tab: 'dashboards', permission: 'screen.dashboards' },
  { tab: 'accountants', permission: 'screen.accountants' },
  { tab: 'agents', permission: 'screen.agent_types' },
  { tab: 'usage', permission: 'screen.usage' },
  { tab: 'siteAccess', permission: 'screen.site_access' },
  { tab: 'twilio', permission: 'screen.twilio' },
  { tab: 'versions', permission: 'screen.versions' },
  { tab: 'fallbacks', permission: 'screen.fallbacks' },
  { tab: 'audit', permission: 'screen.audit' },
  { tab: 'review', permission: 'screen.review' },
  { tab: 'llmCalls', permission: 'screen.llm_calls' },
  { tab: 'compare', permission: 'screen.model_testing' },
  { tab: 'llmStages', permission: 'screen.llm_stages' },
  { tab: 'permissions', permission: 'screen.permissions' },
  { tab: 'settings', permission: 'screen.settings' },
] as const;
export type AdminTab = (typeof ADMIN_TABS)[number]['tab'];

/** The tab a screen belongs to: the pages of one accountant and of one of his agents sit under the accountants tab, and so on. */
export function tabOf(route: AdminRoute): AdminTab {
  switch (route.screen) {
    case 'accountant':
    case 'agent':
      return 'accountants';
    case 'agentType':
      return 'agents';
    case 'fetchEvidence':
      return 'siteAccess';
    case 'dashboard':
      return 'dashboards';
    case 'person':
      return 'permissions';
    default:
      return route.screen;
  }
}

/** The permission that opens a screen: the one of its tab. */
export function screenPermission(route: AdminRoute): string {
  const tab = tabOf(route);
  return ADMIN_TABS.find((entry) => entry.tab === tab)!.permission;
}

/** The screen a person lands on when he may not open the one in the address: the first tab he holds, or none. */
export function firstAllowedTab(can: (permission: string) => boolean): AdminTab | null {
  return ADMIN_TABS.find((entry) => can(entry.permission))?.tab ?? null;
}

/** The tabs of the agent type screen, in the order the screen shows them (openspec `admin-agent-type-page`, "The screen has tabs"); no tab in the address = the prompt tab. */
export const AGENT_TYPE_TABS = ['prompt', 'variables', 'tools', 'documents', 'stages', 'checks', 'judge', 'functions', 'models', 'forms'] as const;
export type AgentTypeTab = (typeof AGENT_TYPE_TABS)[number];

/**
 * The address of one section of an agent type's system instructions (openspec
 * `admin-agent-type-page`, "Every section has its own address"). The section id
 * is the name of the section's backend file, so the link also names the file
 * (CLAUDE.md, "Section links").
 */
export function sectionHash(agentType: string, sectionId: string): string {
  return `#/agents/${encodeURIComponent(agentType)}/prompt/${encodeURIComponent(sectionId)}`;
}

/**
 * The address of one card of the documents tab (openspec `admin-agent-type-page`,
 * "Every document type card has its own address"): the key of the document
 * type, or `generic` for the shared instructions (CLAUDE.md, "Document type links").
 */
export function documentHash(agentType: string, typeKey: string): string {
  return `#/agents/${encodeURIComponent(agentType)}/documents/${encodeURIComponent(typeKey)}`;
}

/**
 * The address of one card of the stages tab (openspec `admin-agent-type-page`,
 * "Every stage card has its own address"): the key of the stage, as the code
 * and the database write it (CLAUDE.md, "Stage links").
 */
export function stageHash(agentType: string, stageKey: string): string {
  return `#/agents/${encodeURIComponent(agentType)}/stages/${encodeURIComponent(stageKey)}`;
}

/**
 * The address of one card of the code checks tab (openspec `admin-agent-type-page`,
 * "Every code check card has its own address"): the id of the check, which also
 * names its file (CLAUDE.md, "Code check links"). The key of a stage in place
 * of a check id is the address of the group of that stage.
 */
export function checkHash(agentType: string, checkId: string): string {
  return `#/agents/${encodeURIComponent(agentType)}/checks/${encodeURIComponent(checkId)}`;
}

/**
 * The address of one card of the judge tab (openspec `admin-agent-type-page`,
 * "Every judgment card has its own address"): the key of the judgment, as the
 * judge answers it (CLAUDE.md, "Judge links").
 */
export function judgmentHash(agentType: string, judgmentKey: string): string {
  return `#/agents/${encodeURIComponent(agentType)}/judge/${encodeURIComponent(judgmentKey)}`;
}

/**
 * The address of one card of the functions tab (openspec `admin-agent-type-page`,
 * "Every function card has its own address"): the name of the function as the
 * code writes it, which is also the name of its file (CLAUDE.md, "Function links").
 */
export function functionHash(agentType: string, functionName: string): string {
  return `#/agents/${encodeURIComponent(agentType)}/functions/${encodeURIComponent(functionName)}`;
}

/**
 * The address of one card of the tools tab (openspec `admin-agent-type-page`,
 * "Every tool card has its own address"): the name of the tool as the request
 * of the agent type writes it (CLAUDE.md, "Tool links").
 */
export function toolHash(agentType: string, toolName: string): string {
  return `#/agents/${encodeURIComponent(agentType)}/tools/${encodeURIComponent(toolName)}`;
}

/**
 * The address of the screen of one dashboard (openspec `admin-dashboards`, "A
 * press on a card opens the screen of the dashboard"): the id of the dashboard.
 * The server sends a tab opened on the stored page of a dashboard to the same
 * address (`dashboardScreenPath` in src/api/dashboardsAdmin.ts).
 */
export function dashboardHash(id: string): string {
  return `#/dashboards/${encodeURIComponent(id)}`;
}

export function routeHash(route: AdminRoute): string {
  switch (route.screen) {
    case 'overview':
      return '#/';
    case 'dashboards':
      return '#/dashboards';
    case 'dashboard':
      return dashboardHash(route.id);
    case 'accountants':
      return '#/accountants';
    case 'accountant':
      return `#/accountants/${encodeURIComponent(route.email)}`;
    case 'agent':
      return `#/accountants/${encodeURIComponent(route.email)}/agents/${encodeURIComponent(route.agentType)}`;
    case 'agents':
      return '#/agents';
    case 'agentType':
      // A section belongs to the prompt tab, a tool to the tools tab, a document type to the documents tab, a stage to the stages tab, a check to the code checks tab, a function to the functions tab: another tab drops it.
      if (route.section && (route.tab ?? 'prompt') === 'prompt') return sectionHash(route.agentType, route.section);
      if (route.section && route.tab === 'tools') return toolHash(route.agentType, route.section);
      if (route.section && route.tab === 'documents') return documentHash(route.agentType, route.section);
      if (route.section && route.tab === 'stages') return stageHash(route.agentType, route.section);
      if (route.section && route.tab === 'checks') return checkHash(route.agentType, route.section);
      if (route.section && route.tab === 'judge') return judgmentHash(route.agentType, route.section);
      if (route.section && route.tab === 'functions') return functionHash(route.agentType, route.section);
      return `#/agents/${encodeURIComponent(route.agentType)}${route.tab && route.tab !== 'prompt' ? `/${route.tab}` : ''}`;
    case 'usage':
      return '#/usage';
    case 'siteAccess':
      return '#/site-access';
    case 'fetchEvidence':
      return `#/site-access/sessions/${encodeURIComponent(route.sessionId)}`;
    case 'twilio':
      return '#/twilio';
    case 'versions':
      return '#/versions';
    case 'fallbacks':
      return '#/fallbacks';
    case 'audit':
      return '#/audit';
    case 'review':
      return '#/review';
    case 'llmCalls':
      return route.callId ? `#/llm-calls/${encodeURIComponent(route.callId)}` : '#/llm-calls';
    case 'compare':
      if (route.checks) {
        const { model, check } = route.checks;
        return `#/compare/checks/${encodeURIComponent(model)}${check ? `/${encodeURIComponent(check)}` : ''}`;
      }
      if (!route.callId) return '#/compare';
      return `#/compare/${encodeURIComponent(route.callId)}${route.runId ? `/${encodeURIComponent(route.runId)}` : ''}`;
    case 'llmStages':
      return '#/llm-stages';
    case 'permissions':
      return '#/permissions';
    case 'person':
      return `#/permissions/${encodeURIComponent(route.userId)}`;
    case 'settings':
      return '#/settings';
  }
}

export function parseHash(hash: string): AdminRoute {
  const parts = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map(decodeURIComponent);
  if (parts[0] === 'permissions') return parts[1] ? { screen: 'person', userId: parts[1] } : { screen: 'permissions' };
  if (parts[0] === 'settings') return { screen: 'settings' };
  if (parts[0] === 'dashboards') return parts[1] ? { screen: 'dashboard', id: parts[1] } : { screen: 'dashboards' };
  if (parts[0] === 'usage') return { screen: 'usage' };
  if (parts[0] === 'site-access') {
    if (parts[1] === 'sessions' && parts[2]) return { screen: 'fetchEvidence', sessionId: parts[2] };
    return { screen: 'siteAccess' };
  }
  if (parts[0] === 'twilio') return { screen: 'twilio' };
  if (parts[0] === 'versions') return { screen: 'versions' };
  if (parts[0] === 'fallbacks') return { screen: 'fallbacks' };
  if (parts[0] === 'audit') return { screen: 'audit' };
  if (parts[0] === 'review') return { screen: 'review' };
  if (parts[0] === 'llm-calls') return parts[1] ? { screen: 'llmCalls', callId: parts[1] } : { screen: 'llmCalls' };
  if (parts[0] === 'compare') {
    if (!parts[1]) return { screen: 'compare' };
    // Read before a call id: a call id is a UUID, so the word cannot be one.
    if (parts[1] === 'checks') {
      if (!parts[2]) return { screen: 'compare' };
      return { screen: 'compare', checks: { model: parts[2], ...(parts[3] ? { check: parts[3] } : {}) } };
    }
    return parts[2] ? { screen: 'compare', callId: parts[1], runId: parts[2] } : { screen: 'compare', callId: parts[1] };
  }
  if (parts[0] === 'llm-stages') return { screen: 'llmStages' };
  if (parts[0] === 'agents') {
    if (!parts[1]) return { screen: 'agents' };
    if (parts[2] === 'models' || parts[2] === 'variables' || parts[2] === 'forms') return { screen: 'agentType', agentType: parts[1], tab: parts[2] };
    if (parts[2] === 'prompt' && parts[3]) return { screen: 'agentType', agentType: parts[1], section: parts[3] };
    if (parts[2] === 'tools' || parts[2] === 'documents' || parts[2] === 'stages' || parts[2] === 'checks' || parts[2] === 'judge' || parts[2] === 'functions') return { screen: 'agentType', agentType: parts[1], tab: parts[2], ...(parts[3] ? { section: parts[3] } : {}) };
    return { screen: 'agentType', agentType: parts[1] };
  }
  // A workspace deep link (#/as/:email/agents/:instanceId/clients/:clientId)
  // opened by an admin who isn't impersonating: show that accountant's page.
  // The hash is deliberately not rewritten — it survives the "view as" reload,
  // and the workspace then continues straight to the linked agent + client.
  if (parts[0] === 'as' && parts[1]) return { screen: 'accountant', email: parts[1] };
  if (parts[0] === 'accountants') {
    const email = parts[1];
    if (!email) return { screen: 'accountants' };
    if (parts[2] === 'agents' && parts[3]) return { screen: 'agent', email, agentType: parts[3] };
    return { screen: 'accountant', email };
  }
  return { screen: 'overview' };
}
