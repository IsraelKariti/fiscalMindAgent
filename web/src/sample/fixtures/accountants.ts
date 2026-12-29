// Fictional data of the accountants tab, the page of an accountant and the page
// of one of his agents (openspec `visual-permissions`, task 4.1). One accountant
// per state, so every control of these pages is shown somewhere:
//   Dana   – active, two agents: one with a WhatsApp number, one without.
//   Yossi  – active, one agent that is switched off, and a type he does not have yet.
//   Michal – invited: activated, has not signed in.
//   Avi    – activated by address only: no account yet.
//   Noa    – has an account, and her access was cancelled.
import type {
  Accountant,
  AdminClient,
  AdminWaSenderStatus,
  AgentInstance,
  AgentTypeEmailInfo,
  AnthropicKeysState,
  OrphanedWaNumber,
  WhitelistEntry,
} from '../../api';
import type { Fixture } from '../sampleTransport';
import { ACCOUNTANT_ID, AGENT_ID, daysAgo, minutesAgo, SAMPLE_EMAIL_DOMAIN, SAMPLE_TAX_YEAR } from './people';

const CAPITAL = 'declaration_of_capital';
const ANNUAL = 'annual_report_assistant';
const PICTURE = '/petal-seal.svg';

export const SAMPLE_ACCOUNTANTS = [
  {
    id: ACCOUNTANT_ID.dana,
    email: 'dana.levi@example.com',
    name: 'Dana Levi',
    hebrewName: 'דנה לוי, רואת חשבון',
    createdAt: daysAgo(140),
    mailbox: 'dana.levi@example.com',
    whitelisted: true,
    signedIn: true,
    staff: [
      { id: '00000000-0000-4000-8000-000000000011', email: 'tal.office@example.com', name: 'Tal Shani', signedIn: true, createdAt: daysAgo(60) },
      { id: '00000000-0000-4000-8000-000000000012', email: 'roni.office@example.com', name: null, signedIn: false, createdAt: daysAgo(9) },
    ],
    agents: [
      { id: AGENT_ID.danaCapital, agentType: CAPITAL, name: null, enabled: true, clientCount: 6 },
      { id: AGENT_ID.danaAnnual, agentType: ANNUAL, name: null, enabled: true, clientCount: 4 },
    ],
    llmUsage: [
      { model: 'claude-sonnet-5', inputTokens: 4_820_000, outputTokens: 310_000, thinkingTokens: 96_000, cachedTokens: 3_900_000, cacheWriteTokens: 410_000, cost: 18.42 },
      { model: 'gemini-3.5-flash', inputTokens: 2_140_000, outputTokens: 188_000, thinkingTokens: 0, cachedTokens: 0, cacheWriteTokens: 0, cost: 3.07 },
    ],
  },
  {
    id: ACCOUNTANT_ID.yossi,
    email: 'yossi.cohen@example.com',
    name: 'Yossi Cohen',
    hebrewName: 'יוסי כהן ושות׳',
    createdAt: daysAgo(75),
    mailbox: null,
    whitelisted: true,
    signedIn: true,
    staff: [],
    agents: [{ id: AGENT_ID.yossiCapital, agentType: CAPITAL, name: null, enabled: false, clientCount: 2 }],
    llmUsage: [{ model: 'gemini-3.5-flash', inputTokens: 610_000, outputTokens: 52_000, thinkingTokens: 0, cachedTokens: 0, cacheWriteTokens: 0, cost: 0.91 }],
  },
  {
    id: ACCOUNTANT_ID.michal,
    email: 'michal.avraham@example.com',
    name: null,
    hebrewName: 'מיכל אברהם',
    createdAt: daysAgo(4),
    mailbox: null,
    whitelisted: true,
    signedIn: false,
    staff: [],
    agents: [],
    llmUsage: [],
  },
  {
    id: ACCOUNTANT_ID.noa,
    email: 'noa.peretz@example.com',
    name: 'Noa Peretz',
    hebrewName: 'נועה פרץ',
    createdAt: daysAgo(210),
    mailbox: null,
    whitelisted: false,
    signedIn: true,
    staff: [],
    agents: [],
    llmUsage: [],
  },
] satisfies Accountant[];

const WHITELIST = [
  { email: 'dana.levi@example.com', name: 'Dana Levi', hebrewName: 'דנה לוי, רואת חשבון', signedUp: true, createdAt: daysAgo(141) },
  { email: 'yossi.cohen@example.com', name: 'Yossi Cohen', hebrewName: 'יוסי כהן ושות׳', signedUp: true, createdAt: daysAgo(76) },
  { email: 'michal.avraham@example.com', name: null, hebrewName: 'מיכל אברהם', signedUp: false, createdAt: daysAgo(4) },
  { email: 'avi.mizrahi@example.com', name: 'Avi Mizrahi', hebrewName: null, signedUp: false, createdAt: daysAgo(1) },
] satisfies WhitelistEntry[];

/** What the admin listing tells about one agent. */
const agent = (id: string, agentType: string, name: string, more: Partial<AgentInstance>): AgentInstance => ({
  id,
  agentType,
  name,
  enabled: true,
  waPhoneNumber: null,
  waDisplayName: null,
  emailAddress: null,
  suggestedEmailLocalPart: null,
  emailCapable: false,
  taxYearCapable: true,
  taxYear: SAMPLE_TAX_YEAR,
  collectionWindowCapable: true,
  collectionWindowDays: 14,
  firstMessageApprovalCapable: true,
  firstMessageApproval: true,
  reviewMode: false,
  adminPaused: false,
  logoUrl: null,
  effectivePicture: { url: PICTURE, level: 'default' },
  ...more,
});

const EMAIL_INFO: Record<string, AgentTypeEmailInfo> = {
  [CAPITAL]: { emailCapable: false, suggestedEmailLocalPart: null, taxYearCapable: true },
  [ANNUAL]: { emailCapable: false, suggestedEmailLocalPart: null, taxYearCapable: true },
};

const AGENTS_OF: Record<string, AgentInstance[]> = {
  [ACCOUNTANT_ID.dana]: [
    agent(AGENT_ID.danaCapital, CAPITAL, 'הצהרת הון', {
      waPhoneNumber: '+972500000011',
      waDisplayName: 'דנה לוי by FiscalMind',
      emailCapable: true,
      emailAddress: `dana-levi@${SAMPLE_EMAIL_DOMAIN}`,
      suggestedEmailLocalPart: 'dana-levi',
      reviewMode: true,
    }),
    agent(AGENT_ID.danaAnnual, ANNUAL, 'דוח שנתי', { collectionWindowDays: 120, firstMessageApprovalCapable: false }),
  ],
  [ACCOUNTANT_ID.yossi]: [agent(AGENT_ID.yossiCapital, CAPITAL, 'הצהרת הון', { enabled: false })],
  [ACCOUNTANT_ID.michal]: [],
  [ACCOUNTANT_ID.noa]: [],
};

const CLIENTS_OF: Record<string, AdminClient[]> = {
  [AGENT_ID.danaCapital]: [
    { id: '00000000-0000-4000-8000-000000001001', name: 'אורי בן דוד', emailAddress: 'uri.bendavid@example.com', waPhone: '+972500000021', goalStatus: 'pending', paused: false, adminPaused: false, createdAt: daysAgo(12), lastMessageAt: minutesAgo(95), cost: 0.0412 },
    { id: '00000000-0000-4000-8000-000000001002', name: 'שירה גולן', emailAddress: 'shira.golan@example.com', waPhone: '+972500000022', goalStatus: 'complete', paused: false, adminPaused: false, createdAt: daysAgo(30), lastMessageAt: daysAgo(3, 16, 20), cost: 0.0161 },
    { id: '00000000-0000-4000-8000-000000001003', name: 'אלון שגיא', emailAddress: 'alon.sagi@example.com', waPhone: '+972500000023', goalStatus: 'pending', paused: true, adminPaused: false, createdAt: daysAgo(8), lastMessageAt: daysAgo(5, 11, 38), cost: 0.0479 },
  ],
  [AGENT_ID.danaAnnual]: [
    { id: '00000000-0000-4000-8000-000000001101', name: 'מאיה רוזן', emailAddress: 'maya.rozen@example.com', waPhone: '+972500000031', goalStatus: 'pending', paused: false, adminPaused: false, createdAt: daysAgo(20), lastMessageAt: daysAgo(1, 11, 40), cost: 0.0048 },
  ],
  [AGENT_ID.yossiCapital]: [],
};

const WA_STATUS: Record<string, AdminWaSenderStatus> = {
  [AGENT_ID.danaCapital]: { phoneNumber: '+972500000011', senderStatus: 'ONLINE', offlineReasons: [] },
};

const ORPHANED_NUMBERS = [
  { phoneNumber: '+972500000091', friendlyName: 'FiscalMind pool 1', dateCreated: daysAgo(40), claimedElsewhere: false, owner: null },
  { phoneNumber: '+972500000092', friendlyName: 'FiscalMind pool 2', dateCreated: daysAgo(18), claimedElsewhere: false, owner: null },
] satisfies OrphanedWaNumber[];

/** Dana holds a main key of her own and no backup key, so the page shows a stored key and an empty field. */
const KEYS_OF: Record<string, AnthropicKeysState> = {
  [ACCOUNTANT_ID.dana]: {
    available: true,
    dedicatedSince: daysAgo(33),
    main: { hint: 'A1b2', setAt: daysAgo(33), setAside: null, calls: 412, cost: 14.9 },
    backup: null,
    totals: { calls: 412, cost: 14.9 },
    genericCallsSince: 0,
    waitingClients: 0,
  },
};
const NO_KEYS: AnthropicKeysState = { available: true, dedicatedSince: null, main: null, backup: null, totals: { calls: 0, cost: 0 }, genericCallsSince: 0, waitingClients: 0 };

export const ACCOUNTANTS_FIXTURES: Fixture[] = [
  { path: '/admin/accountants', answer: { accountants: SAMPLE_ACCOUNTANTS } },
  { path: '/admin/whitelist', answer: { entries: WHITELIST } },
  {
    path: '/admin/accountants/:userId/agents',
    reply: ({ params }) => {
      const agents = AGENTS_OF[params.userId!];
      if (!agents) return undefined;
      return { agents, availableTypes: [CAPITAL, ANNUAL], emailInfoByType: EMAIL_INFO, emailDomain: SAMPLE_EMAIL_DOMAIN, defaultTaxYear: SAMPLE_TAX_YEAR };
    },
  },
  { path: '/admin/accountants/:userId/anthropic-keys', reply: ({ params }) => KEYS_OF[params.userId!] ?? NO_KEYS },
  { path: '/admin/agents/:agentInstanceId/clients', reply: ({ params }) => ({ clients: CLIENTS_OF[params.agentInstanceId!] ?? [] }) },
  { path: '/admin/wa-senders/:agentInstanceId/status', reply: ({ params }) => WA_STATUS[params.agentInstanceId!] },
  { path: '/admin/wa-numbers/orphaned', answer: { numbers: ORPHANED_NUMBERS } },
];
