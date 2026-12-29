// Fictional data of one group of screens (openspec `visual-permissions`). See ./accountants.ts for the pattern.
// The settings tabs of the account (task 5.4): the connections of the account
// (monday, Google, WhatsApp Business), the client sources of each agent with
// its kickoff link, the staff list, and the two admin-only tabs of figures
// (draft analysis, document cost). The general tab and the dashboard tab are
// answered by ./workspace.ts.
//
// Both agents of the account read their clients from one monday board each, with
// every column mapped, so the mapping and the kickoff link show. The kickoff
// link is fictional: an example.com address with an invented token.
import type {
  ClientSourcesConfig,
  CostSum,
  DocumentCost,
  DocumentCostClient,
  GoogleConnection,
  MessageAnalytics,
  MondayBoardMeta,
  MondayConnection,
  StaffEntry,
  WaBusinessStatus,
} from '../../api';
import type { Fixture } from '../sampleTransport';
import { SAMPLE_ACCOUNTANTS } from './accountants';
import { ACCOUNTANT_ID, AGENT_ID, daysAgo } from './people';
import { CLIENT_ID, sampleClient } from './workspace';

// ── The connections of the account ──────────────────────────────────────────

const MONDAY_CONNECTION: MondayConnection = {
  configured: true,
  connected: true,
  scopes: 'boards:read boards:write docs:read users:read',
  missingScopes: [],
  installUrl: null,
};

/** Neither agent type reads Google Sheets, so the screen asks for the connection and shows nothing of it. */
const GOOGLE_CONNECTION: GoogleConnection = { configured: true, connected: false, scopes: null };

const WA_BUSINESS: WaBusinessStatus = {
  connected: true,
  wabaId: '100000000000042',
  source: 'manual',
  connectedAt: daysAgo(33),
  embeddedSignup: { configured: false },
};

// ── The client sources of each agent ────────────────────────────────────────

/** One invented monday board: the columns a declaration board holds. `withForm` adds the link to the questionnaire. */
function board(id: string, name: string, withForm: boolean): MondayBoardMeta {
  return {
    id,
    name,
    columns: [
      { id: 'name', title: 'שם הלקוח', type: 'name' },
      { id: 'board_relation_crm', title: 'כרטיס לקוח', type: 'board_relation' },
      ...(withForm ? [{ id: 'board_relation_form', title: 'שאלון', type: 'board_relation' }] : []),
      { id: 'text_file_number', title: 'מספר תיק', type: 'text' },
      { id: 'numbers_year', title: 'שנת מס', type: 'numbers' },
      { id: 'people_advisor', title: 'יועץ מס', type: 'people' },
      { id: 'phone_main', title: 'טלפון נייד', type: 'phone' },
      { id: 'status_documents', title: 'סטטוס מסמכים', type: 'status' },
      { id: 'long_text_notes', title: 'הערות', type: 'long_text' },
    ],
  };
}

/** The boards of the fictional monday account: the one each agent reads, and one that no agent reads. */
const CAPITAL_BOARD = board('7000000101', 'הצהרות הון – לקוחות', true);
const ANNUAL_BOARD = board('7000000102', 'דוחות שנתיים – לקוחות', false);
const OTHER_BOARD: MondayBoardMeta = {
  id: '7000000103',
  name: 'לקוחות המשרד',
  columns: [
    { id: 'name', title: 'שם', type: 'name' },
    { id: 'phone_main', title: 'טלפון', type: 'phone' },
    { id: 'text_city', title: 'עיר', type: 'text' },
  ],
};
const BOARDS: MondayBoardMeta[] = [CAPITAL_BOARD, ANNUAL_BOARD, OTHER_BOARD];

/** The chosen board of an agent with every column mapped. The annual report agent asks its questions in the chat: no questionnaire column. */
function chosenBoard(meta: MondayBoardMeta, withForm: boolean): ClientSourcesConfig['boards'][number] {
  return {
    boardId: meta.id,
    boardName: meta.name,
    crmLinkColumnId: 'board_relation_crm',
    ...(withForm ? { formLinkColumnId: 'board_relation_form' } : {}),
    fileNumberColumnId: 'text_file_number',
    yearColumnId: 'numbers_year',
    taxAdvisorColumnId: 'people_advisor',
    phoneColumnId: 'phone_main',
    documentsStatusColumnId: 'status_documents',
  };
}

const SOURCES: Record<string, ClientSourcesConfig> = {
  [AGENT_ID.danaCapital]: { boards: [chosenBoard(CAPITAL_BOARD, true)], sheets: [] },
  [AGENT_ID.danaAnnual]: { boards: [chosenBoard(ANNUAL_BOARD, false)], sheets: [] },
};

/** The kickoff link of an agent: the form of the real one, at a host and with a token that open nothing. */
const KICKOFF_TOKEN: Record<string, string> = {
  [AGENT_ID.danaCapital]: '0000aaaa1111bbbb2222cccc3333dddd',
  [AGENT_ID.danaAnnual]: '4444eeee5555ffff6666aaaa7777bbbb',
};
const kickoffLink = (agentId: string): string => `https://example.com/webhooks/monday-kickoff/${agentId}/${KICKOFF_TOKEN[agentId]}`;

// ── The staff of the account ────────────────────────────────────────────────

/** The same two employees the admin side lists for her: one signed in, one not yet. */
const STAFF: StaffEntry[] = (SAMPLE_ACCOUNTANTS.find((entry) => entry.id === ACCOUNTANT_ID.dana)?.staff ?? []).map((entry) => ({
  id: entry.id,
  email: entry.email,
  signedIn: entry.signedIn,
  createdAt: entry.createdAt,
}));

// ── The draft analysis tab ──────────────────────────────────────────────────

const pad2 = (value: number): string => String(value).padStart(2, '0');
/** A date as a calendar day of the browser, the way the tab writes its range. */
const localDay = (date: Date): string => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
const known = (cost: number): CostSum => ({ known: cost, unknown: 0 });

/** The Monday of every week from the week of `firstDay` to this week. */
function weekStarts(firstDay: Date): string[] {
  const mondayOf = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
  const last = mondayOf(new Date());
  const weeks: string[] = [];
  for (let day = mondayOf(firstDay); day <= last; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 7)) weeks.push(localDay(day));
  return weeks;
}

/** The numbers of a list for `count` weeks: the oldest numbers are added into the first week, so the sum stays. */
function overWeeks(numbers: readonly number[], count: number): number[] {
  if (numbers.length <= count) return [...Array<number>(count - numbers.length).fill(0), ...numbers];
  const extra = numbers.length - count;
  const first = numbers.slice(0, extra + 1).reduce((sum, value) => sum + value, 0);
  return [first, ...numbers.slice(extra + 1)];
}

/** How long the client was silent before each draft that his next message threw away, with the cost of the draft. */
type Silence = [seconds: number, cost: number];

/** The wait curve the server draws: for a wait of 0, 5, 10 … 600 seconds, the drafts a client message would not have thrown away. */
function waitCurve(silences: readonly Silence[]): MessageAnalytics['lifetime']['waitCurve'] {
  const points: { avoided: number; cost: CostSum }[] = [];
  for (let wait = 0; wait <= 600; wait += 5) {
    const avoided = silences.filter(([seconds]) => seconds < wait);
    points.push({ avoided: avoided.length, cost: known(Number(avoided.reduce((sum, [, cost]) => sum + cost, 0).toFixed(2))) });
  }
  return { stepSeconds: 5, total: silences.length, totalCost: known(Number(silences.reduce((sum, [, cost]) => sum + cost, 0).toFixed(2))), points };
}

interface DraftFigures {
  /** Days since the first draft of the agent. */
  firstDraftDaysAgo: number;
  tiles: Pick<MessageAnalytics['tiles'], 'written' | 'sent' | 'discarded' | 'pending'> & { discardedCost: number; allCost: number };
  /** reason, count, cost */
  reasons: [string, number, number][];
  /** trigger, written, sent, discarded, cost of the discarded, the most common reason */
  triggers: [string, number, number, number, number, string | null][];
  lifetime: { medianMs: number; averageMs: number; waitShareKnown: number; medianWaitShare: number };
  silences: Silence[];
  /** Per week, oldest first: written, discarded, cost of the discarded. */
  weeks: { written: number[]; discarded: number[]; cost: number[] };
  /** client id, written, discarded, cost of the discarded */
  clients: [string, number, number, number][];
}

/**
 * The drafts of each agent. The sums agree: the tiles, the reasons, the triggers, the weeks and the clients tell one
 * story, and the sent drafts are the messages the dashboard and the document cost tab count for the same clients.
 */
const DRAFTS: Record<string, DraftFigures> = {
  [AGENT_ID.danaCapital]: {
    firstDraftDaysAgo: 39,
    tiles: { written: 36, sent: 26, discarded: 8, pending: 2, discardedCost: 0.61, allCost: 3.02 },
    reasons: [
      ['client_message', 5, 0.38],
      ['file_verification', 2, 0.16],
      ['admin_redraft', 1, 0.07],
    ],
    triggers: [
      ['client_message', 16, 11, 4, 0.31, 'client_message'],
      ['file_verification', 9, 6, 3, 0.22, 'file_verification'],
      ['agent_message_sent', 6, 5, 1, 0.08, 'client_message'],
      ['kickoff', 5, 4, 0, 0, null],
    ],
    lifetime: { medianMs: 95_000, averageMs: 21 * 60_000, waitShareKnown: 6, medianWaitShare: 0.18 },
    silences: [
      [8, 0.07],
      [22, 0.08],
      [41, 0.06],
      [95, 0.09],
      [310, 0.08],
    ],
    weeks: { written: [3, 4, 6, 5, 7, 6, 5], discarded: [0, 1, 1, 2, 1, 2, 1], cost: [0, 0.07, 0.08, 0.15, 0.08, 0.16, 0.07] },
    clients: [
      [CLIENT_ID.uri, 12, 4, 0.31],
      [CLIENT_ID.shira, 14, 3, 0.22],
      [CLIENT_ID.alon, 4, 1, 0.08],
    ],
  },
  [AGENT_ID.danaAnnual]: {
    firstDraftDaysAgo: 20,
    tiles: { written: 9, sent: 6, discarded: 2, pending: 1, discardedCost: 0.13, allCost: 0.71 },
    reasons: [
      ['client_message', 1, 0.07],
      ['file_verification', 1, 0.06],
    ],
    triggers: [
      ['client_message', 4, 3, 1, 0.07, 'client_message'],
      ['file_verification', 3, 2, 1, 0.06, 'file_verification'],
      ['weekly_reminder', 2, 1, 0, 0, null],
    ],
    lifetime: { medianMs: 70_000, averageMs: 4 * 60_000, waitShareKnown: 2, medianWaitShare: 0.12 },
    silences: [[35, 0.07]],
    weeks: { written: [2, 3, 2, 2], discarded: [0, 1, 0, 1], cost: [0, 0.07, 0, 0.06] },
    clients: [[CLIENT_ID.maya, 9, 2, 0.13]],
  },
};

/** The answer of the draft analysis tab. The range of the answer is the range that was asked for, or the whole life of the agent. */
function messageAnalytics(agentId: string, query: URLSearchParams): MessageAnalytics | undefined {
  const figures = DRAFTS[agentId];
  if (!figures) return undefined;
  const first = new Date(daysAgo(figures.firstDraftDaysAgo));
  const firstDraftDay = localDay(first);
  const weeks = weekStarts(first);
  const written = overWeeks(figures.weeks.written, weeks.length);
  const discarded = overWeeks(figures.weeks.discarded, weeks.length);
  const weekCost = overWeeks(figures.weeks.cost, weeks.length);
  const { tiles } = figures;
  return {
    from: query.get('from') ?? firstDraftDay,
    to: query.get('to') ?? localDay(new Date()),
    firstDraftDay,
    timeZone: 'Asia/Jerusalem',
    currentQuietSeconds: 15,
    tiles: {
      written: tiles.written,
      sent: tiles.sent,
      discarded: tiles.discarded,
      pending: tiles.pending,
      discardRate: tiles.discarded / tiles.written,
      discardedCost: known(tiles.discardedCost),
      allCost: known(tiles.allCost),
      wasteShare: tiles.discardedCost / tiles.allCost,
    },
    reasons: figures.reasons.map(([reason, count, cost]) => ({ reason, count, share: count / tiles.discarded, cost: known(cost) })),
    triggers: figures.triggers.map(([trigger, triggerWritten, sent, triggerDiscarded, cost, topReason]) => ({
      trigger,
      written: triggerWritten,
      sent,
      discarded: triggerDiscarded,
      discardRate: triggerDiscarded / triggerWritten,
      discardedCost: known(cost),
      topReason,
    })),
    lifetime: { known: tiles.discarded, ...figures.lifetime, waitCurve: waitCurve(figures.silences) },
    weeks: weeks.map((weekStart, i) => ({ weekStart, written: written[i] ?? 0, discarded: discarded[i] ?? 0, discardedCost: known(Number((weekCost[i] ?? 0).toFixed(2))) })),
    topClients: figures.clients.map(([clientId, clientWritten, clientDiscarded, cost]) => ({
      clientId,
      name: sampleClient(agentId, clientId)?.name ?? '',
      deleted: false,
      written: clientWritten,
      discarded: clientDiscarded,
      discardRate: clientDiscarded / clientWritten,
      discardedCost: known(cost),
    })),
  };
}

// ── The document cost tab ───────────────────────────────────────────────────

const ratio = (value: number, by: number): number | null => (by > 0 ? value / by : null);
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** What one client's cost bought: the items settled by a file, by the questionnaire, in the chat and by the accountant, and the open ones. */
type ClientItems = [clientId: string, state: DocumentCostClient['state'], file: number, form: number, chat: number, accountant: number, open: number, sent: number, received: number, calls: number, fileCost: number, daysActive: number | null];

const ITEMS: Record<string, ClientItems[]> = {
  [AGENT_ID.danaCapital]: [
    [CLIENT_ID.shira, 'completed', 5, 1, 1, 1, 0, 11, 9, 52, 1.48, 27],
    [CLIENT_ID.uri, 'running', 3, 1, 0, 0, 5, 7, 5, 41, 1.02, 12],
    [CLIENT_ID.alon, 'paused', 1, 0, 0, 0, 6, 3, 1, 14, 0.31, 6],
    [CLIENT_ID.deleted, 'declined', 1, 0, 0, 0, 4, 4, 2, 11, 0.2, 9],
    [CLIENT_ID.test, 'running', 0, 0, 0, 0, 6, 1, 0, 3, 0, null],
  ],
  [AGENT_ID.danaAnnual]: [[CLIENT_ID.maya, 'running', 3, 0, 2, 0, 7, 6, 4, 23, 0.52, 19]],
};

/** One row of the table: the cost is the cost the client list shows for the same client. */
function documentCostClient(agentId: string, [clientId, state, itemsFile, itemsForm, itemsChat, itemsAccountant, itemsOpen, messagesSent, messagesReceived, calls, fileCost, daysActive]: ClientItems): DocumentCostClient {
  const client = sampleClient(agentId, clientId);
  const cost = client?.cost ?? 0;
  const itemsSettled = itemsFile + itemsForm + itemsChat + itemsAccountant;
  return {
    clientId,
    name: client?.name ?? '',
    state,
    deleted: Boolean(client?.deletedAt),
    test: Boolean(client?.isTest),
    itemsFile,
    itemsForm,
    itemsChat,
    itemsAccountant,
    itemsOpen,
    itemsSettled,
    messagesSent,
    messagesReceived,
    calls,
    failed: 0,
    cost,
    unpriced: 0,
    fileCost,
    costPerFile: ratio(cost, itemsFile),
    costPerItem: ratio(cost, itemsSettled),
    daysActive,
  };
}

/** The answer of the document cost tab for the chosen clients (live, test or all; completed only), summed the way the server sums it. */
function documentCost(agentId: string, query: URLSearchParams): DocumentCost | undefined {
  const items = ITEMS[agentId];
  if (!items) return undefined;
  const clientKind = query.get('clients') === 'test' ? 'test' : query.get('clients') === 'all' ? 'all' : 'live';
  const completedOnly = query.get('completed') === '1';
  const clients = items
    .map((entry) => documentCostClient(agentId, entry))
    .filter((client) => clientKind === 'all' || client.test === (clientKind === 'test'))
    .filter((client) => !completedOnly || client.state === 'completed')
    .sort((a, b) => b.cost - a.cost);
  const sum = (pick: (client: DocumentCostClient) => number): number => clients.reduce((total, client) => total + pick(client), 0);
  const itemsFile = sum((client) => client.itemsFile);
  const itemsForm = sum((client) => client.itemsForm);
  const itemsChat = sum((client) => client.itemsChat);
  const itemsAccountant = sum((client) => client.itemsAccountant);
  const itemsOpen = sum((client) => client.itemsOpen);
  const itemsSettled = itemsFile + itemsForm + itemsChat + itemsAccountant;
  const cost = sum((client) => client.cost);
  const messagesSent = sum((client) => client.messagesSent);
  const messagesReceived = sum((client) => client.messagesReceived);
  const completed = clients.filter((client) => client.state === 'completed');
  const costPerFile = ratio(cost, itemsFile);
  const costPerItem = ratio(cost, itemsSettled);
  return {
    agentInstanceId: agentId,
    clientKind,
    completedOnly,
    clients,
    tiles: {
      clients: clients.length,
      cost,
      unpriced: 0,
      itemsFile,
      itemsForm,
      itemsChat,
      itemsAccountant,
      itemsOpen,
      costPerFile,
      costPerItem,
      medianCostPerItem: median(clients.flatMap((client) => (client.costPerItem === null ? [] : [client.costPerItem]))),
      costPerCompleted: ratio(
        completed.reduce((total, client) => total + client.cost, 0),
        completed.length,
      ),
      completed: completed.length,
      fileShare: ratio(
        sum((client) => client.fileCost),
        cost,
      ),
      messagesPerItem: ratio(messagesSent, itemsSettled),
      medianDaysCompleted: median(completed.flatMap((client) => (client.daysActive === null ? [] : [client.daysActive]))),
    },
    footer: { itemsFile, itemsForm, itemsChat, itemsAccountant, itemsOpen, messagesSent, messagesReceived, cost, unpriced: 0, costPerFile, costPerItem },
  };
}

export const ACCOUNT_SETTINGS_FIXTURES: Fixture[] = [
  // The connections tab: the monday account, the boards of the agent with its kickoff link, the WhatsApp Business account.
  { path: '/monday-connection', answer: MONDAY_CONNECTION },
  { path: '/google-connection', answer: GOOGLE_CONNECTION },
  { path: '/wa-business', answer: WA_BUSINESS },
  {
    path: '/agents/:agentId/client-sources/settings',
    reply: ({ params }) => {
      const settings = SOURCES[params.agentId!];
      if (!settings) return undefined;
      return { settings, mondayConnected: true, googleConnected: false, kickoffWebhookUrl: kickoffLink(params.agentId!) };
    },
  },
  { path: '/agents/:agentId/client-sources/monday/boards', reply: ({ params }) => (SOURCES[params.agentId!] ? { boards: BOARDS } : undefined) },
  // The staff tab.
  { path: '/staff', answer: { staff: STAFF } },
  // The two admin-only tabs of figures.
  { path: '/admin/agents/:agentInstanceId/message-analytics', reply: ({ params, query }) => messageAnalytics(params.agentInstanceId!, query) },
  { path: '/admin/agents/:agentInstanceId/document-cost', reply: ({ params, query }) => documentCost(params.agentInstanceId!, query) },
];
