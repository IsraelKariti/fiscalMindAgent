// Fictional data of one group of screens (openspec `visual-permissions`). See ./accountants.ts for the pattern.
// The site access, Twilio and audit tabs (task 4.4).
//
// The site access screen lists the fixed catalog of the code (the sites and
// their keys of src/agents/declarationOfCapital/documentFetch/accessCatalog.ts,
// built or not built as the provider registry has them); the sessions, the
// counts, the times, the errors and the proxy hosts are invented. A session
// keeps no screenshot and no file in the sample: an address of one would be a
// request to the server.
import type {
  AnomalyAlert,
  AuditEvent,
  FetchEvidenceReply,
  FetchEvidenceStep,
  SiteAccessEntry,
  SiteAccessGroup,
  SiteAccessOutcome,
  SiteAccessReply,
  SiteHealth,
  SiteRoute,
  TwilioNumber,
} from '../../api';
import type { Fixture } from '../sampleTransport';
import { ACCOUNTANT_ID, AGENT_ID, daysAgo, minutesAgo, SAMPLE_TAX_YEAR, SAMPLE_VIEWER } from './people';

const CAPITAL = 'declaration_of_capital';
const ANNUAL = 'annual_report_assistant';

/** Clients of ./accountants.ts, so the sample is one world. */
const CLIENT = {
  uri: { id: '00000000-0000-4000-8000-000000001001', name: 'אורי בן דוד', phone: '+972500000021' },
  shira: { id: '00000000-0000-4000-8000-000000001002', name: 'שירה גולן', phone: '+972500000022' },
  alon: { id: '00000000-0000-4000-8000-000000001003', name: 'אלון שגיא', phone: '+972500000023' },
  maya: { id: '00000000-0000-4000-8000-000000001101', name: 'מאיה רוזן', phone: '+972500000031' },
} as const;

// ---------------------------------------------------------------------------
// Site access (#/site-access) and the page of one fetch session
// (#/site-access/sessions/<id>).
// ---------------------------------------------------------------------------

const SHARED_PROXY = 'proxy.example.com:8080';
const PHOENIX_PROXY = 'il-proxy.example.com:9000';

/** How far a fictional session got; it decides its steps. */
type SessionEnd = 'delivered' | 'login_failed' | 'reports_failed' | 'no_documents' | 'details_mismatch' | 'awaiting_otp' | 'expired';

interface SampleSession {
  id: string;
  provider: string;
  clientId: string;
  end: SessionEnd;
  /** Minutes before now that the session started. */
  startedMinutesAgo: number;
  error: string | null;
  egress: FetchEvidenceReply['session']['egress'];
}

const sessionId = (n: number): string => `00000000-0000-4000-8000-0000000030${String(n).padStart(2, '0')}`;

const SESSIONS: SampleSession[] = [
  { id: sessionId(1), provider: 'altshuler_shaham', clientId: CLIENT.uri.id, end: 'delivered', startedMinutesAgo: 50, error: null, egress: { mode: 'direct' } },
  { id: sessionId(2), provider: 'phoenix', clientId: CLIENT.alon.id, end: 'login_failed', startedMinutesAgo: 35, error: 'the login page did not load in 30 seconds (sample)', egress: { mode: 'proxy', host: PHOENIX_PROXY } },
  { id: sessionId(3), provider: 'harel', clientId: CLIENT.shira.id, end: 'no_documents', startedMinutesAgo: 60 * 26, error: `no documents found on the site: no annual report of ${SAMPLE_TAX_YEAR} (sample)`, egress: { mode: 'direct' } },
  { id: sessionId(4), provider: 'migdal', clientId: CLIENT.maya.id, end: 'awaiting_otp', startedMinutesAgo: 3, error: null, egress: { mode: 'direct' } },
  { id: sessionId(5), provider: 'meitav', clientId: CLIENT.uri.id, end: 'reports_failed', startedMinutesAgo: 60 * 5, error: 'the reports page did not open after the login (sample)', egress: { mode: 'proxy', host: SHARED_PROXY } },
  { id: sessionId(6), provider: 'altshuler_shaham', clientId: CLIENT.shira.id, end: 'delivered', startedMinutesAgo: 60 * 30, error: null, egress: { mode: 'direct' } },
  { id: sessionId(7), provider: 'harel', clientId: CLIENT.alon.id, end: 'details_mismatch', startedMinutesAgo: 60 * 3, error: 'the site refused the login details: the phone number is not the one on file (sample)', egress: { mode: 'direct' } },
  { id: sessionId(8), provider: 'phoenix', clientId: CLIENT.maya.id, end: 'expired', startedMinutesAgo: 60 * 50, error: null, egress: { mode: 'proxy', host: PHOENIX_PROXY } },
  { id: sessionId(9), provider: 'menora_mivtachim', clientId: CLIENT.uri.id, end: 'delivered', startedMinutesAgo: 60 * 8, error: null, egress: null },
  { id: sessionId(10), provider: 'israel_tax_authority', clientId: CLIENT.shira.id, end: 'delivered', startedMinutesAgo: 95, error: null, egress: { mode: 'direct' } },
];

const SESSION_STATUS: Record<SessionEnd, string> = {
  delivered: 'delivered',
  login_failed: 'failed',
  reports_failed: 'failed',
  no_documents: 'failed',
  details_mismatch: 'failed',
  awaiting_otp: 'awaiting_otp',
  expired: 'expired',
};

const SESSION_OUTCOME: Record<SessionEnd, SiteAccessOutcome> = {
  delivered: 'delivered',
  login_failed: 'failed',
  reports_failed: 'failed',
  no_documents: 'no_documents',
  details_mismatch: 'details_mismatch',
  awaiting_otp: 'in_progress',
  expired: 'abandoned',
};

/** The steps of a session, in order: the name of each step, the page it was on and the title of that page. */
const STEP = {
  loginPage: ['01-login-page', '/login', 'כניסה לאזור האישי'],
  credentials: ['02-credentials-filled', '/login', 'כניסה לאזור האישי'],
  otpScreen: ['03-otp-screen', '/login/code', 'הזנת קוד אימות'],
  otpFilled: ['04-otp-filled', '/login/code', 'הזנת קוד אימות'],
  authenticated: ['05-authenticated', '/account', 'האזור האישי'],
  reportsPage: ['06-reports-page', '/account/reports', 'דוחות שנתיים'],
  downloaded: ['07-report-downloaded', '/account/reports', 'דוחות שנתיים'],
  loginFailed: ['login-failed', '/login', null],
  reportsFailed: ['download-failed', '/account', 'האזור האישי'],
  noDocuments: ['download-failed', '/account/reports', 'דוחות שנתיים'],
} as const;

type StepKey = keyof typeof STEP;

const STEPS_OF: Record<SessionEnd, StepKey[]> = {
  delivered: ['loginPage', 'credentials', 'otpScreen', 'otpFilled', 'authenticated', 'reportsPage', 'downloaded'],
  login_failed: ['loginFailed'],
  reports_failed: ['loginPage', 'credentials', 'otpScreen', 'otpFilled', 'authenticated', 'reportsFailed'],
  no_documents: ['loginPage', 'credentials', 'otpScreen', 'otpFilled', 'authenticated', 'noDocuments'],
  details_mismatch: ['loginPage', 'credentials', 'loginFailed'],
  awaiting_otp: ['loginPage', 'credentials', 'otpScreen'],
  expired: ['loginPage', 'credentials', 'otpScreen'],
};

/** A fictional site: no step of the sample names an address of a real one. */
const SITE_ORIGIN = 'https://fund-site.example.com';

function stepsOf(session: SampleSession): FetchEvidenceStep[] {
  const keys = STEPS_OF[session.end];
  return keys.map((key, i): FetchEvidenceStep => {
    const [name, path, title] = STEP[key];
    const at = minutesAgo(session.startedMinutesAgo - i * 0.4);
    const failed = session.error !== null && i === keys.length - 1;
    const url = `${SITE_ORIGIN}${path}`;
    return {
      seq: i + 1,
      name: `${session.provider}-${name}`,
      // No screenshot and no copy of the page: only the record of the step.
      parts: ['record'],
      at,
      url,
      title,
      error: failed ? session.error : null,
      missing: {},
      record: {
        frames: [url],
        console: failed ? [{ at, type: 'error', text: 'Failed to load resource (sample)' }] : [],
        responses: failed ? [{ at, method: 'GET', url, status: key === 'loginFailed' && session.end === 'login_failed' ? null : 500, failure: key === 'loginFailed' && session.end === 'login_failed' ? 'net::ERR_TIMED_OUT' : null }] : [],
        sizes: {},
      },
    };
  });
}

function evidenceOf(id: string): FetchEvidenceReply | undefined {
  const session = SESSIONS.find((s) => s.id === id);
  if (!session) return undefined;
  const steps = stepsOf(session);
  return {
    session: {
      id: session.id,
      clientId: session.clientId,
      provider: session.provider,
      status: SESSION_STATUS[session.end],
      error: session.error,
      taxYear: SAMPLE_TAX_YEAR,
      createdAt: minutesAgo(session.startedMinutesAgo),
      updatedAt: steps.at(-1)?.at ?? minutesAgo(session.startedMinutesAgo),
      egress: session.egress,
    },
    steps,
  };
}

/** The last access line of a card: the session with that number. */
function lastOf(n: number): NonNullable<SiteAccessEntry['last']> {
  const session = SESSIONS.find((s) => s.id === sessionId(n))!;
  return { sessionId: session.id, at: minutesAgo(session.startedMinutesAgo - 2), outcome: SESSION_OUTCOME[session.end], error: session.error };
}

const NO_COUNTS = { total: 0, today: 0, last7: 0, last30: 0 };

/** A site with a built download. */
const built = (site: string, product: string, nameHe: string, health: SiteHealth, counts: SiteAccessEntry['counts'], last: SiteAccessEntry['last']): SiteAccessEntry => ({ site, product, nameHe, built: true, counts, health, last });

/** A site of the list with no download built yet: no access, no health. */
const notBuilt = (site: string, product: string, nameHe: string): SiteAccessEntry => ({ site, product, nameHe, built: false, counts: NO_COUNTS, health: 'no_data', last: null });

const PENSION = 'pension_annual';
const STUDY = 'study_fund_annual';

const PENSION_ENTRIES: SiteAccessEntry[] = [
  notBuilt('infinity', PENSION, 'אינפיניטי'),
  built('altshuler_shaham', PENSION, 'אלטשולר שחם', 'healthy', { total: 48, today: 2, last7: 9, last30: 27 }, lastOf(1)),
  built('phoenix', PENSION, 'הפניקס', 'warning', { total: 31, today: 1, last7: 6, last30: 18 }, lastOf(2)),
  built('harel', PENSION, 'הראל', 'healthy', { total: 39, today: 0, last7: 7, last30: 22 }, lastOf(3)),
  notBuilt('clal', PENSION, 'כלל'),
  built('migdal', PENSION, 'מגדל', 'healthy', { total: 26, today: 1, last7: 5, last30: 14 }, lastOf(4)),
  notBuilt('mor', PENSION, 'מור'),
  built('meitav', PENSION, 'מיטב', 'failing', { total: 17, today: 2, last7: 4, last30: 11 }, lastOf(5)),
  built('menora_mivtachim', PENSION, 'מנורה מבטחים', 'no_data', NO_COUNTS, null),
];

const STUDY_FUND_ENTRIES: SiteAccessEntry[] = [
  notBuilt('infinity', STUDY, 'אינפיניטי'),
  built('altshuler_shaham', STUDY, 'אלטשולר שחם', 'healthy', { total: 34, today: 0, last7: 6, last30: 19 }, lastOf(6)),
  notBuilt('analyst', STUDY, 'אנליסט'),
  built('harel', STUDY, 'הראל', 'healthy', { total: 22, today: 1, last7: 4, last30: 12 }, lastOf(7)),
  built('phoenix', STUDY, 'הפניקס', 'healthy', { total: 19, today: 0, last7: 2, last30: 9 }, lastOf(8)),
  notBuilt('clal', STUDY, 'כלל'),
  notBuilt('yelin_lapidot', STUDY, 'ילין לפידות'),
  built('migdal', STUDY, 'מגדל', 'no_data', NO_COUNTS, null),
  notBuilt('mor', STUDY, 'מור'),
  built('meitav', STUDY, 'מיטב', 'failing', { total: 17, today: 2, last7: 4, last30: 11 }, lastOf(5)),
  built('menora_mivtachim', STUDY, 'מנורה מבטחים', 'healthy', { total: 12, today: 1, last7: 3, last30: 8 }, lastOf(9)),
];

const OTHER_ENTRIES: SiteAccessEntry[] = [built('israel_tax_authority', 'form106', 'רשות המסים', 'healthy', { total: 64, today: 3, last7: 12, last30: 38 }, lastOf(10))];

const group = (key: SiteAccessGroup['key'], entries: SiteAccessEntry[]): SiteAccessGroup => ({
  key,
  size: entries.length,
  builtCount: entries.filter((e) => e.built).length,
  totalAccesses: entries.reduce((n, e) => n + e.counts.total, 0),
  entries,
});

/** One route card per built site: Phoenix and Meitav go through a proxy, the others leave directly. */
const SITE_ROUTES = [
  { provider: 'altshuler_shaham', nameHe: 'אלטשולר שחם', proxyAvailable: true, proxyHost: SHARED_PROXY, route: 'direct' },
  { provider: 'phoenix', nameHe: 'הפניקס', proxyAvailable: true, proxyHost: PHOENIX_PROXY, route: 'proxy' },
  { provider: 'harel', nameHe: 'הראל', proxyAvailable: true, proxyHost: SHARED_PROXY, route: 'direct' },
  { provider: 'migdal', nameHe: 'מגדל', proxyAvailable: true, proxyHost: SHARED_PROXY, route: 'direct' },
  { provider: 'meitav', nameHe: 'מיטב', proxyAvailable: true, proxyHost: SHARED_PROXY, route: 'proxy' },
  { provider: 'menora_mivtachim', nameHe: 'מנורה מבטחים', proxyAvailable: true, proxyHost: SHARED_PROXY, route: 'direct' },
  { provider: 'israel_tax_authority', nameHe: 'רשות המסים', proxyAvailable: true, proxyHost: SHARED_PROXY, route: 'direct' },
] satisfies SiteRoute[];

const SITE_ACCESS = {
  groups: [group('pension', PENSION_ENTRIES), group('study_fund', STUDY_FUND_ENTRIES), group('other', OTHER_ENTRIES)],
  routes: SITE_ROUTES,
} satisfies SiteAccessReply;

// ---------------------------------------------------------------------------
// Twilio (#/twilio): one number per state. The first is the number of Dana's
// capital agent and the next two are the free numbers of ./accountants.ts.
// ---------------------------------------------------------------------------

const TWILIO_NUMBERS = [
  {
    phoneNumber: '+972500000011',
    friendlyName: 'דנה לוי by FiscalMind',
    dateCreated: daysAgo(120),
    onTwilioAccount: true,
    status: 'in_use_here',
    assignment: { agentInstanceId: AGENT_ID.danaCapital, agentType: CAPITAL, accountantEmail: 'dana.levi@example.com', accountantName: 'דנה לוי, רואת חשבון' },
  },
  { phoneNumber: '+972500000091', friendlyName: 'FiscalMind pool 1', dateCreated: daysAgo(40), onTwilioAccount: true, status: 'available', assignment: null },
  { phoneNumber: '+972500000092', friendlyName: 'FiscalMind pool 2', dateCreated: daysAgo(18), onTwilioAccount: true, status: 'available', assignment: null },
  { phoneNumber: '+972500000095', friendlyName: 'FiscalMind sandbox', dateCreated: daysAgo(65), onTwilioAccount: true, status: 'other_environment', assignment: null },
] satisfies TwilioNumber[];

// ---------------------------------------------------------------------------
// Audit (#/audit): two open alerts, one that was handled, and a handful of
// rows of the audit trail, one per kind of actor and of severity.
// ---------------------------------------------------------------------------

const ALERTS = [
  {
    id: '00000000-0000-4000-8000-000000004001',
    createdAt: minutesAgo(35),
    rule: 'document_fetch_failures',
    scopeKey: '',
    severity: 'critical',
    title: 'כשלונות חוזרים במשיכה מרשות המסים — 4 בשעה האחרונה',
    detail: { failures: 4 },
    status: 'open',
    notifiedAt: minutesAgo(34),
    ackedAt: null,
  },
  {
    id: '00000000-0000-4000-8000-000000004002',
    createdAt: minutesAgo(140),
    rule: 'send_volume_spike',
    scopeKey: AGENT_ID.danaCapital,
    severity: 'warning',
    title: 'קצב שליחה חריג — 46 הודעות ללקוחות בשעה האחרונה',
    detail: { agentInstanceId: AGENT_ID.danaCapital, key: AGENT_ID.danaCapital, current: 46, threshold: 20, baselineHourlyAvg: 3.5 },
    status: 'open',
    notifiedAt: minutesAgo(139),
    ackedAt: null,
  },
  {
    id: '00000000-0000-4000-8000-000000004003',
    createdAt: daysAgo(3, 14, 10),
    rule: 'llm_token_spike',
    scopeKey: ACCOUNTANT_ID.dana,
    severity: 'warning',
    title: 'זינוק בצריכת טוקנים — 2,640K טוקנים היום',
    detail: { userId: ACCOUNTANT_ID.dana, key: ACCOUNTANT_ID.dana, today: 2_640_000, threshold: 2_000_000, priorDailyAvg: 410_000 },
    status: 'acked',
    notifiedAt: daysAgo(3, 14, 11),
    ackedAt: daysAgo(2, 9, 30),
  },
] satisfies AnomalyAlert[];

const OPEN_ALERTS = ALERTS.filter((a) => a.status === 'open').length;

const eventId = (n: number): string => `00000000-0000-4000-8000-0000000050${String(n).padStart(2, '0')}`;

/** One row of the trail; what a row does not name is empty. */
const event = (n: number, occurredAt: string, actorType: AuditEvent['actorType'], action: string, more: Partial<AuditEvent>): AuditEvent => ({
  id: eventId(n),
  occurredAt,
  actorType,
  actorEmail: null,
  agentInstanceId: null,
  agentType: null,
  instanceName: null,
  clientId: null,
  clientName: null,
  action,
  targetType: null,
  targetId: null,
  severity: 'info',
  suspectedInjection: false,
  detail: {},
  ...more,
});

const DANA_CAPITAL = { agentInstanceId: AGENT_ID.danaCapital, agentType: CAPITAL, instanceName: 'הצהרת הון' };
const DANA_ANNUAL = { agentInstanceId: AGENT_ID.danaAnnual, agentType: ANNUAL, instanceName: 'דוח שנתי' };
const of = (client: { id: string; name: string }) => ({ clientId: client.id, clientName: client.name });

const AUDIT_EVENTS: AuditEvent[] = [
  event(1, minutesAgo(12), 'agent', 'wa.text_sent', { ...DANA_CAPITAL, ...of(CLIENT.uri), targetType: 'wa_message', detail: { to: CLIENT.uri.phone } }),
  event(2, minutesAgo(33), 'agent', 'document_fetch.failed', {
    ...DANA_CAPITAL,
    ...of(CLIENT.alon),
    targetType: 'document_fetch_session',
    targetId: sessionId(2),
    severity: 'warning',
    detail: { stage: 'login' },
  }),
  event(3, minutesAgo(42), 'system', 'llm.provider_outage', { severity: 'critical', detail: { provider: 'openai' } }),
  event(4, minutesAgo(58), 'admin', 'admin.agent_review_mode_set', {
    ...DANA_CAPITAL,
    actorEmail: SAMPLE_VIEWER.email,
    targetType: 'agent_instance',
    targetId: AGENT_ID.danaCapital,
    severity: 'warning',
    detail: { reviewMode: true },
  }),
  event(5, minutesAgo(95), 'agent', 'document.resolved', { ...DANA_CAPITAL, ...of(CLIENT.shira), targetType: 'client_document', detail: { resolution: 'received' } }),
  event(6, minutesAgo(180), 'accountant', 'staff.added', { actorEmail: 'dana.levi@example.com', targetType: 'user', detail: { email: 'roni.office@example.com' } }),
  event(7, minutesAgo(260), 'agent', 'injection.cycle_suppressed', { ...DANA_ANNUAL, ...of(CLIENT.maya), severity: 'warning', suspectedInjection: true, detail: { channel: 'whatsapp' } }),
  event(8, daysAgo(1, 16, 5), 'admin', 'admin.impersonation_started', { actorEmail: SAMPLE_VIEWER.email, targetType: 'user', targetId: ACCOUNTANT_ID.dana, severity: 'warning', detail: { statusCode: 200 } }),
  event(9, daysAgo(1, 11, 40), 'agent', 'goal.completed', { ...DANA_CAPITAL, ...of(CLIENT.shira), detail: { agent: CAPITAL } }),
  event(10, daysAgo(2, 9, 30), 'admin', 'admin.alert_acked', { actorEmail: SAMPLE_VIEWER.email, targetType: 'api_route', targetId: 'POST /admin/alerts/:id/ack', detail: { rule: 'llm_token_spike' } }),
  event(11, daysAgo(4, 0, 50), 'system', 'client.auto_enrolled', { ...DANA_ANNUAL, ...of(CLIENT.maya), detail: { source: 'client_import_scan' } }),
];

/** The trail of the last 7, 30 or 90 days, as the screen asks for it. */
function eventsOf(days: number): AuditEvent[] {
  const since = Date.now() - days * 86_400_000;
  return AUDIT_EVENTS.filter((e) => new Date(e.occurredAt).getTime() >= since);
}

export const MONITORING_FIXTURES: Fixture[] = [
  { path: '/admin/site-access', answer: SITE_ACCESS },
  { path: '/admin/document-fetch/:sessionId/evidence', reply: ({ params }) => evidenceOf(params.sessionId!) },
  { path: '/admin/wa-numbers', answer: { numbers: TWILIO_NUMBERS } },
  // In place of the short answer of ./shell.ts: the count on the tab is the number of open alerts of the screen.
  { path: '/admin/alerts', answer: { alerts: ALERTS, openCount: OPEN_ALERTS } satisfies { alerts: AnomalyAlert[]; openCount: number } },
  { path: '/admin/audit-events', reply: ({ query }) => ({ events: eventsOf(Number(query.get('days')) || 7) }) satisfies { events: AuditEvent[] } },
];
