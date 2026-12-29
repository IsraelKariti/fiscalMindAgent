// Fictional data of one group of screens (openspec `visual-permissions`). See ./accountants.ts for the pattern.
// The permissions and settings tabs (task 4.6).
import type { AppLogoState, KillSwitchState, LlmBudgetState, MessageTimingState, Person, TiedRowsRepairState } from '../../api';
import type { Fixture } from '../sampleTransport';
import { sampleSpendToday } from './overview';
import { sampleCatalog } from '../sampleCatalog';
import { ACCOUNTANT_ID, daysAgo, SAMPLE_VIEWER } from './people';

// ---------------------------------------------------------------------------
// The platform settings tab (#/settings): one request per card.
// ---------------------------------------------------------------------------

/** The emergency stop is off, so its card shows the red "stop everything" button. */
const KILL_SWITCH = { on: false, updatedAt: daysAgo(52, 18, 40) } satisfies KillSwitchState;

/** Daily caps in dollars, and what the fictional agents spent today (the same figure as today's column of the costs tab). */
const LLM_BUDGET = { platformDailyUsd: 25, instanceDailyUsd: 5, spentTodayUsd: sampleSpendToday() } satisfies LlmBudgetState;

/** The three waits of a conversation, in seconds. */
const MESSAGE_TIMING = { quietSeconds: 45, maxWaitSeconds: 180, afterSendDelaySeconds: 3600 } satisfies MessageTimingState;

/** A repair that ended six days ago, and three rows that wait now: the card shows the last run and a start button that can be pressed. */
const TIED_ROWS_REPAIR = {
  state: {
    status: 'done',
    startedAt: daysAgo(6, 14, 5),
    startedBy: { id: SAMPLE_VIEWER.id, name: SAMPLE_VIEWER.email },
    finishedAt: daysAgo(6, 14, 9),
    total: 14,
    handled: 14,
    clients: 5,
    approved: 9,
    reopened: 3,
    stalled: 1,
    failed: 0,
    skipped: 1,
    stopReason: null,
  },
  candidates: { rows: 3, clients: 2 },
} satisfies TiedRowsRepairState;

/** An uploaded app logo, so the card shows both "replace" and "remove". */
const APP_LOGO = { logoUrl: '/petal-seal.svg', defaultLogoUrl: '/petal-seal.svg' } satisfies AppLogoState;

const PLATFORM_SETTINGS_FIXTURES: Fixture[] = [
  { path: '/admin/kill-switch', answer: KILL_SWITCH },
  { path: '/admin/llm-budget', answer: LLM_BUDGET },
  { path: '/admin/message-timing', answer: MESSAGE_TIMING },
  { path: '/admin/tied-rows-repair', answer: TIED_ROWS_REPAIR },
  { path: '/admin/app-logo', answer: APP_LOGO },
];

// ---------------------------------------------------------------------------
// The permissions tab (#/permissions) and the page of one person.
// ---------------------------------------------------------------------------

function person(id: string, email: string, hebrewName: string, name: string, fields: Partial<Person> = {}): Person {
  return {
    key: id,
    userId: id,
    email,
    name,
    hebrewName,
    signedIn: true,
    adminLevel: 'limited',
    permissions: [],
    accountant: false,
    agents: [],
    staffOf: null,
    createdAt: daysAgo(90),
    ...fields,
  };
}

/**
 * The fictional admins: the viewer of the sample (a full admin), a full admin
 * who is also an accountant, an admin who reads everything of a few screens,
 * an admin who works in the accounts of accountants, and one who was made an
 * admin and holds nothing yet.
 */
const PEOPLE: Person[] = [
  person(SAMPLE_VIEWER.id, SAMPLE_VIEWER.email, 'מנהל המערכת', 'System Admin', { adminLevel: 'full', createdAt: daysAgo(400) }),
  person(ACCOUNTANT_ID.dana, 'dana.levi@example.com', 'דנה לוי', 'Dana Levi', {
    adminLevel: 'full',
    accountant: true,
    agents: [
      { agentType: 'declaration_of_capital', enabled: true },
      { agentType: 'annual_report_assistant', enabled: true },
    ],
    createdAt: daysAgo(210),
  }),
  person('00000000-0000-4000-8000-0000000000b1', 'tamar.katz@example.com', 'תמר כץ', 'Tamar Katz', {
    permissions: ['screen.overview', 'screen.usage', 'screen.audit', 'screen.llm_calls'],
    createdAt: daysAgo(60),
  }),
  person('00000000-0000-4000-8000-0000000000b2', 'eitan.mor@example.com', 'איתן מור', 'Eitan Mor', {
    permissions: ['screen.accountants', 'view_as.start', 'see.clients', 'see.conversation', 'see.documents', 'ws.conversation.pause'],
    createdAt: daysAgo(21),
  }),
  person('00000000-0000-4000-8000-0000000000b3', 'gali.sharon@example.com', 'גלי שרון', 'Gali Sharon', { signedIn: false, createdAt: daysAgo(2) }),
];

/** The people list, by the same filters the server reads: one person by id, a kind, a text, a page. */
function people(query: URLSearchParams): { people: Person[]; total: number } {
  const userId = query.get('userId');
  if (userId) {
    const one = PEOPLE.filter((entry) => entry.userId === userId);
    return { people: one, total: one.length };
  }
  const kind = query.get('kind');
  const text = (query.get('q') ?? '').trim().toLowerCase();
  const found = PEOPLE.filter(
    (entry) =>
      (!kind || entry.adminLevel === kind) &&
      (text === '' || [entry.email, entry.name ?? '', entry.hebrewName ?? ''].some((value) => value.toLowerCase().includes(text))),
  );
  const offset = Number(query.get('offset') ?? 0) || 0;
  const limit = Number(query.get('limit') ?? 50) || 50;
  return { people: found.slice(offset, offset + limit), total: found.length };
}

const PERMISSIONS_FIXTURES: Fixture[] = [
  // The list of permissions comes from the page of the person, which read it from the server.
  { path: '/admin/permissions/catalog', reply: () => sampleCatalog() },
  { path: '/admin/people', reply: ({ query }) => people(query) },
];

export const SETTINGS_FIXTURES: Fixture[] = [...PLATFORM_SETTINGS_FIXTURES, ...PERMISSIONS_FIXTURES];
