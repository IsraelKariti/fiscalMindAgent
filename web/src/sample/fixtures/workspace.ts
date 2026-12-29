// Fictional data of one group of screens (openspec `visual-permissions`). See ./accountants.ts for the pattern.
// The account of an accountant: its agents, its client list and the agent dashboard (task 5.1).
//
// The account is the one of the fictional accountant Dana Levi
// (SAMPLE_ACCOUNT_EMAIL), as an admin sees it under "view as". Its clients are
// the same fictional people the admin side lists for her agents.
import type { AgentInstance, Client, DashboardSummary, EmailSenderStatus, MailboxStatus, WaSenderStatus } from '../../api';
import type { Fixture } from '../sampleTransport';
import { AGENT_ID, daysAgo, daysAhead, minutesAgo, SAMPLE_EMAIL_DOMAIN } from './people';

/** The ids of the fictional clients. An address of the account needs the form of a real id. */
export const CLIENT_ID = {
  uri: '00000000-0000-4000-8000-000000001001',
  shira: '00000000-0000-4000-8000-000000001002',
  alon: '00000000-0000-4000-8000-000000001003',
  /** A test client: listed only with "see the test clients". */
  test: '00000000-0000-4000-8000-000000001004',
  /** A deleted client: listed only on the deleted list. */
  deleted: '00000000-0000-4000-8000-000000001005',
  maya: '00000000-0000-4000-8000-000000001101',
} as const;

const AGENTS: AgentInstance[] = [
  { id: AGENT_ID.danaCapital, agentType: 'declaration_of_capital', name: 'הצהרת הון', enabled: true },
  { id: AGENT_ID.danaAnnual, agentType: 'annual_report_assistant', name: 'דוח שנתי', enabled: true },
];

const dateOnly = (iso: string) => iso.slice(0, 10);

/** One fictional client, whole: the list and the page of the client use the same object. */
function client(id: string, name: string, phoneTail: string, fields: Partial<Client> = {}): Client {
  const created = fields.created_at ?? daysAgo(12);
  return {
    id,
    name,
    // A WhatsApp-only client has a placeholder address; the list shows the phone number in its place.
    email_address: `${id.slice(-4)}@wa.invalid`,
    goal_status: 'pending',
    agent_fields: {},
    occupation: null,
    phone: null,
    company: null,
    notes: null,
    wa_phone: `+9725000000${phoneTail}`,
    wa_enabled: true,
    wa_opted_in_at: created,
    wa_opted_out_at: null,
    paused: false,
    drafting_since: null,
    processing_since: null,
    draft_failed_at: null,
    draft_failed_reason: null,
    waiting_since: null,
    waiting_reason: null,
    outage_held_at: null,
    deletedAt: null,
    deletedBy: null,
    isTest: false,
    openTeamQuestion: null,
    created_at: created,
    updated_at: minutesAgo(95),
    ...fields,
  };
}

const DANA = { name: 'דנה לוי', email: 'dana.levi@example.com' };

/** The clients of each agent of the account: the live list and the deleted list. */
export const SAMPLE_CLIENTS: Record<string, { live: Client[]; deleted: Client[] }> = {
  [AGENT_ID.danaCapital]: {
    live: [
      client(CLIENT_ID.uri, 'אורי בן דוד', '21', {
        occupation: 'מהנדס תוכנה',
        company: 'חברה לדוגמה בע"מ',
        agent_fields: {
          due_date: dateOnly(daysAhead(9)),
          file_number: '700101',
          id_number: '000000018',
          marital_status: 'married',
          tax_advisor: { name: DANA.name, email: DANA.email, monday_user_id: '1001', match: 'accountant' },
          form_answers: [
            { question: 'מצב משפחתי', answer: 'נשוי' },
            { question: 'באילו בנקים מתנהלים חשבונותיך?', answer: 'חשבון אחד, בבנק לדוגמה' },
            { question: 'באילו קופות גמל וקרנות פנסיה אתה חבר?', answer: 'קרן פנסיה לדוגמה, דרך המעסיק' },
            { question: 'האם יש בבעלותך דירה?', answer: 'כן, דירה אחת' },
            { question: 'האם יש לך משכנתא?', answer: 'כן, בבנק לדוגמה' },
            { question: 'האם יש לך רכב?', answer: 'כן' },
            { question: 'האם יש לך תיק ניירות ערך?', answer: 'לא בטוח, צריך לבדוק' },
            { question: 'האם הוגשה בעבר הצהרת הון?', answer: 'כן, דרך המשרד\nלפני כמה שנים' },
          ],
        },
        cost: 0.0412,
        openTeamQuestion: { toEmail: DANA.email, toName: DANA.name, askedAt: minutesAgo(180) },
      }),
      client(CLIENT_ID.shira, 'שירה גולן', '22', {
        goal_status: 'complete',
        created_at: daysAgo(30),
        updated_at: daysAgo(3, 16, 20),
        agent_fields: {
          due_date: dateOnly(daysAgo(10)),
          file_number: '700102',
          id_number: '000000026',
          marital_status: 'not_married',
          form_answers: [
            { question: 'מצב משפחתי', answer: 'רווקה' },
            { question: 'באילו בנקים מתנהלים חשבונותיך?', answer: 'חשבון אחד, בבנק לדוגמה' },
            { question: 'האם יש בבעלותך דירה?', answer: 'כן, דירה אחת, עם משכנתא' },
            { question: 'האם יש לך רכב?', answer: 'כן' },
          ],
        },
        cost: 0.0161,
      }),
      client(CLIENT_ID.alon, 'אלון שגיא', '23', {
        paused: true,
        created_at: daysAgo(8),
        updated_at: daysAgo(5, 11, 38),
        agent_fields: {
          due_date: dateOnly(daysAhead(6)),
          file_number: '700103',
          id_number: '000000034',
          form_answers: [
            { question: 'האם יש בבעלותך דירה?', answer: 'כן, דירה אחת.' },
            { question: 'האם יש בבעלותך רכב?', answer: 'לא.' },
          ],
        },
        cost: 0.0479,
      }),
      client(CLIENT_ID.test, 'לקוח בדיקה', '29', {
        isTest: true,
        created_at: daysAgo(1),
        updated_at: daysAgo(1, 12, 0),
        agent_fields: { due_date: dateOnly(daysAhead(13)), id_number: '000000042' },
        cost: 0,
      }),
    ],
    deleted: [
      client(CLIENT_ID.deleted, 'רון אביטל', '24', {
        created_at: daysAgo(40),
        updated_at: daysAgo(15),
        deletedAt: daysAgo(15, 14, 30),
        deletedBy: DANA.name,
        cost: 0.0093,
      }),
    ],
  },
  [AGENT_ID.danaAnnual]: {
    live: [
      client(CLIENT_ID.maya, 'מאיה רוזן', '31', {
        created_at: daysAgo(20),
        updated_at: daysAgo(1, 11, 40),
        agent_fields: { due_date: dateOnly(daysAhead(100)), file_number: '700201' },
        cost: 0.0048,
      }),
    ],
    deleted: [],
  },
};

/** A fictional client by its id, in any list of the account; undefined when there is none. */
export function sampleClient(agentId: string, clientId: string): Client | undefined {
  const lists = SAMPLE_CLIENTS[agentId];
  return lists ? [...lists.live, ...lists.deleted].find((entry) => entry.id === clientId) : undefined;
}

/** How far each client is, for the agent dashboard: documents, messages, last reply, next message. */
const PROGRESS: Record<string, [docsTotal: number, docsCollected: number, sent: number, received: number, lastInbound: string | null, next: string | null]> = {
  [CLIENT_ID.uri]: [9, 4, 7, 5, minutesAgo(95), daysAhead(1, 9, 30)],
  [CLIENT_ID.shira]: [8, 8, 11, 9, daysAgo(3, 16, 20), null],
  [CLIENT_ID.alon]: [7, 1, 3, 1, daysAgo(5, 11, 38), null],
  [CLIENT_ID.test]: [6, 0, 1, 0, null, daysAhead(1, 11, 0)],
  [CLIENT_ID.maya]: [12, 5, 6, 4, daysAgo(1, 11, 40), daysAhead(5, 10, 0)],
};

/** The agent dashboard: every live client with its numbers, and the messages of the last weeks for the weekly chart. */
function dashboard(agentId: string): DashboardSummary | undefined {
  const lists = SAMPLE_CLIENTS[agentId];
  if (!lists) return undefined;
  const clients = lists.live.map((entry) => {
    const [docsTotal, docsCollected, sent, received, lastInbound, next] = PROGRESS[entry.id] ?? [0, 0, 0, 0, null, null];
    return {
      id: entry.id,
      name: entry.name,
      email_address: entry.email_address,
      goal_status: entry.goal_status,
      overdue_stopped: false,
      declined: false,
      created_at: entry.created_at,
      docs_total: docsTotal,
      docs_collected: docsCollected,
      messages_sent: sent,
      messages_received: received,
      last_inbound_at: lastInbound,
      next_scheduled_for: next,
    };
  });
  // The messages of the weekly chart: as many as the clients' own numbers say, spread over the last five weeks.
  const spread = (count: number, direction: 'inbound' | 'outbound', hour: number): DashboardSummary['activity'] =>
    Array.from({ length: count }, (_, i) => ({ at: daysAgo(Math.round(((i + 0.5) * 34) / count), hour, (i * 17) % 60), direction }));
  const activity = [
    ...spread(clients.reduce((sum, entry) => sum + entry.messages_sent, 0), 'outbound', 9),
    ...spread(clients.reduce((sum, entry) => sum + entry.messages_received, 0), 'inbound', 14),
  ];
  return { clients, activity, filesTotal: clients.reduce((sum, entry) => sum + entry.docs_collected, 0) };
}

/** The same numbers the admin side shows for her agents. */
const WA_SENDER: Record<string, WaSenderStatus> = {
  [AGENT_ID.danaCapital]: { assigned: true, phoneNumber: '+972500000011' },
  [AGENT_ID.danaAnnual]: { assigned: false, phoneNumber: null },
};
/** Both agent types write on WhatsApp only. */
const NO_EMAIL_SENDER: EmailSenderStatus = { assigned: false, emailAddress: null };

const MAILBOX: MailboxStatus = { claimed: true, emailAddress: `dana.levi@${SAMPLE_EMAIL_DOMAIN}`, localPart: 'dana.levi', domain: SAMPLE_EMAIL_DOMAIN };

export const WORKSPACE_FIXTURES: Fixture[] = [
  { path: '/agents', answer: { agents: AGENTS } },
  { path: '/mailbox', answer: MAILBOX },
  {
    path: '/agents/:agentId/clients',
    reply: ({ params, query }) => {
      const lists = SAMPLE_CLIENTS[params.agentId!];
      if (!lists) return undefined;
      return { clients: query.get('deleted') === '1' ? lists.deleted : lists.live };
    },
  },
  { path: '/agents/:agentId/dashboard', reply: ({ params }) => dashboard(params.agentId!) },
  // The agent's own WhatsApp number and mail address: the settings screen reads them on every tab.
  { path: '/agents/:agentId/wa-sender', reply: ({ params }) => WA_SENDER[params.agentId!] },
  { path: '/agents/:agentId/email-sender', reply: ({ params }) => (SAMPLE_CLIENTS[params.agentId!] ? NO_EMAIL_SENDER : undefined) },
];
