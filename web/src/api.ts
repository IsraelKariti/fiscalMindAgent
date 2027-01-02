/**
 * The text of a change the server refused in view-only mode (403 `read_only`: a staff viewer).
 * It lives here and not in i18n.tsx because this file imports nothing: unit tests load it without React.
 */
export const VIEW_ONLY_REFUSED_MESSAGE = 'הפעולה אינה זמינה במצב צפייה בלבד';
/** The text of a request the server refused because the signed-in admin does not hold its permission (403 `no_permission`: openspec `granular-permissions`). */
export const NO_PERMISSION_MESSAGE = 'אין לך הרשאה לפעולה זו';

export type GoalStatus = 'pending' | 'complete';

/** Per-agent scalar fields (clients.agent_fields JSONB). */
export interface ClientAgentFields {
  /** The optional collection deadline ("YYYY-MM-DD"). */
  due_date?: string | null;
  /** Capital declaration: the office file number ("מס תיק") read from the monday board at kickoff. */
  file_number?: string;
  /** Capital declaration: the client's ID number (ת"ז) as read from the monday CRM card at kickoff; may lack the leading zero (openspec `client-details-identifiers`). */
  id_number?: string;
  /** Capital declaration: the team member named in the board's "יועץ מס" column (openspec `client-tax-advisor`). */
  tax_advisor?: { name: string; email: string | null; monday_user_id: string; match: 'accountant' | 'staff' | 'none'; staff_id?: string };
  /** Capital declaration: the last monday kickoff did not start the client — no advisor with an email on the row (openspec `client-tax-advisor`). Cleared by a kickoff that starts. */
  kickoff_blocked?: { reason: 'advisor_column_unmapped' | 'advisor_cell_empty' | 'advisor_email_unavailable'; at: string };
  /** Set when the accountant was emailed that the due date passed (idempotency key). */
  overdue_notified_at?: string;
  /** Set while the agent is stopped because the due date passed — the "handed off" UI state. */
  overdue_stopped_at?: string;
  /** Set while the agent is stopped because the client declined the WhatsApp collection (openspec `client-decline`). */
  declined_at?: string;
  /** Capital declaration: the client's marital status from the questionnaire (openspec `spouse-identity`). */
  marital_status?: 'married' | 'not_married';
  /** Capital declaration: the one spouse on file (name / id / sources), shape owned by spouseIdentity.ts. */
  spouse?: unknown;
  /**
   * Capital declaration: the questionnaire the client submitted, written once
   * at enrollment (monday kickoff or the admin test form), in the form's order.
   * Blank answers are never stored. Shown on the admin-only questionnaire tab
   * (openspec `admin-questionnaire-tab`).
   */
  form_answers?: Array<{ question: string; answer: string }>;
}

export interface Client {
  id: string;
  name: string;
  email_address: string;
  goal_status: GoalStatus;
  agent_fields: ClientAgentFields;
  occupation: string | null;
  phone: string | null;
  company: string | null;
  notes: string | null;
  /** Validated E.164 number used for WhatsApp (the free-text `phone` field is unrelated). */
  wa_phone: string | null;
  wa_enabled: boolean;
  wa_opted_in_at: string | null;
  wa_opted_out_at: string | null;
  /** True while the accountant has paused the agent's outreach to this client. */
  paused: boolean;
  /** Set while a planning attempt is in flight; stale = the attempt died mid-flight. */
  drafting_since: string | null;
  /** Set while the turn's inputs are being analyzed (openspec `turn-activity-states`); the timeline shows "processing". Absent on a server without migration 080. */
  processing_since?: string | null;
  /** Set when the last planning attempt threw; the timeline shows a Retry button. */
  draft_failed_at: string | null;
  /** Why a fixed message (first message, weekly reminder) could not go out, in Hebrew; null for a planner failure. Absent on a server without migration 102. */
  draft_failed_reason?: string | null;
  /** Set when the agent's last run ended waiting by its own choice (openspec `wait-for-team-answer`): no message, nothing scheduled. Absent on a server without migration 087. */
  waiting_since?: string | null;
  /** The agent's own reason for that wait. */
  waiting_reason?: string | null;
  /** Held by a model-provider outage (openspec `llm-provider-outage`): the agent waits for the system and continues by itself; the timeline shows the waiting notice, never the cause. */
  outage_held_at: string | null;
  /** Soft-deleted (openspec `soft-delete-clients`): out of the roster, read-only for an admin viewing as. null = live. */
  deletedAt: string | null;
  /** Display name of the user who deleted the client; set on the deleted list only. */
  deletedBy: string | null;
  /** Admin test client (openspec `admin-test-client`): listed under view-as only, badged in the sidebar. */
  isTest: boolean;
  /** Lifetime LLM spend in USD (openspec `admin-roster-cost`): present only on an admin's view-as list, never for the accountant. */
  cost?: number;
  /** The agent's question still waiting for the team (openspec `team-questions`); on roster rows only. null = none open. */
  openTeamQuestion?: { toEmail: string; toName: string; askedAt: string } | null;
  created_at: string;
  updated_at: string;
}

/** A question the agent asked the client's team member (openspec `team-questions`). */
/** One intake question of the agent with the client's stored answer (openspec `client-answers-tab`). */
export interface ClientAnswer {
  key: string;
  question: string;
  /** The main question this one follows up on; null for a main question. */
  parentKey: string | null;
  /** The whole stored answer in readable Hebrew; null while unanswered. */
  answer: string | null;
  /** The texts of the options the client chose. */
  options: string[];
  /** What the client wrote beyond the options, or the whole answer of an open question; '' = nothing. */
  freeText: string;
  /** 'tap' = the client chose an offered answer; 'text' = the agent read it from the client's words; null while unanswered. */
  source: 'tap' | 'text' | null;
  /** The client's own words; null when unanswered or tapped. */
  quote: string | null;
  /** The message the quote was found in; null when unanswered or the message is gone. */
  messageId: string | null;
  answeredAt: string | null;
}

/** Where the fixed questionnaire of the agent stands (openspec `client-answers-tab`). */
export interface QuestionnaireState {
  status: 'not_started' | 'in_progress' | 'waiting_approval' | 'approved';
  approvedAt: string | null;
}

export interface TeamQuestion {
  id: string;
  question: string;
  reason: string;
  /** The inbound message the question rests on; null when none. */
  evidenceMessageId: string | null;
  askedAt: string;
  toEmail: string;
  toName: string;
  toMatch: 'accountant' | 'staff';
  /** null while open; 'answered' = an answer for the agent to relay; 'handled_outside' = the team member spoke to the client. */
  closedHow: 'answered' | 'handled_outside' | null;
  /** The answer, or the optional note of a question handled outside. */
  closedText: string | null;
  closedAt: string | null;
  closedByName: string | null;
}

/**
 * Ad-hoc rows use pending/claimed/collected. The capital-declaration
 * intake adds: 'unresolved' (catalog-seeded, interview pending),
 * 'not_required' (client said the asset doesn't apply), 'approved' (the
 * automatic verification pipeline accepted the file), 'retired' (the
 * requirements ladder replaced the document with different ones). 'claimed' =
 * the client says they delivered it outside email or the office already holds
 * it; awaits the accountant's confirmation.
 */
export type DocumentStatus =
  | 'unresolved'
  | 'not_required'
  | 'pending'
  | 'claimed'
  | 'collected'
  | 'approved'
  | 'stated'
  | 'retired';

/** The verification pipeline's latest verdict for a row (subset the UI renders). */
export interface DocumentVerification {
  passed?: boolean;
  /** Could not be auto-verified (unsupported type, quarantined file). */
  unavailable?: boolean;
  /** Dead-ended (3 failed attempts / unverifiable) — the accountant owns it. */
  stalled?: boolean;
  attempts?: number;
  /** Hebrew failure reasons. */
  reasons?: string[];
  extracted?: {
    issuer?: string | null;
    subject_name?: string | null;
    as_of_date?: string | null;
    amounts?: { label: string; value: number; currency: string }[];
  };
}

export interface ClientDocument {
  id: string;
  client_id: string;
  name: string;
  description: string | null;
  status: DocumentStatus;
  /** Capital-declaration catalog type key; null for ad-hoc (accountant-added) rows. */
  type_key: string | null;
  verification: DocumentVerification | null;
  /** Retired rows only: what replaced the row — other documents, or the client's own declaration. Null on rows retired before this was recorded (shown with the documents). */
  replaced_by?: 'documents' | 'client_declaration' | null;
  /** The client quote behind an agent-made 'not_required' — from a stored inbound message or the intake questionnaire; or the file behind a per-company split row. */
  resolution_evidence: {
    message_id?: string;
    /** 'approved_file': an approved property paper whose proven seller kind retired this row; 'self_evident_file': a file in the client's name that created this row; 'fetched_file': a document the platform fetched from the client's own login (issuer = the site) that created this row; 'chat': a cost the client stated in the conversation. */
    source?: 'form' | 'form_empty' | 'not_asked' | 'file' | 'approved_file' | 'self_evident_file' | 'fetched_file' | 'chat' | 'chat_vehicle';
    /** 'self_evident_file' only: whom the printed holders matched. */
    matched?: 'client' | 'spouse';
    question?: string;
    quote?: string;
    file_id?: string;
    issuer?: string;
    employer?: string;
    fact?: 'seller_private' | 'seller_builder';
    /** 'chat' only: the stated purchase cost and its currency code. */
    amount?: number;
    currency?: string;
    /** 'chat_vehicle' only: every client statement the vehicle declaration rests on, and the facts merged from them. */
    statements?: { message_id?: string; quote?: string }[];
    facts?: { manufacturer?: string; model?: string; production_year?: number; license_plate?: string; purchase_cost?: number; currency?: string };
  } | null;
  created_at: string;
  updated_at: string;
}

/** 'blocked': the injection screen flagged the file before classification — quarantined, never analyzed. */
/** 'not_needed': the platform fetched the file itself — content analysis does not apply. */
export type FileAnalysisStatus = 'pending' | 'done' | 'failed' | 'unsupported' | 'blocked' | 'not_needed' | 'split';

/** What the injection screen found on a withheld message / blocked file. */
export interface InjectionBlock {
  detector: 'regex' | 'llm';
  kind: string | null;
  evidence: string | null;
}

/** Gemini's verdict from reading the file's actual contents at ingestion. */
export interface FileAnalysis {
  document_kind: string;
  summary: string;
  tax_year: string | null;
  subject_name: string | null;
  matched_document_id: string | null;
  legible: boolean;
  confidence: 'high' | 'medium' | 'low';
  /** The analyzer saw instruction-like text addressed at an AI inside the file; absent on older rows. */
  injection_suspected?: boolean;
}

export interface ClientFile {
  id: string;
  client_id: string;
  message_id: string | null;
  client_document_id: string | null;
  filename: string;
  /** Display label when the filename isn't descriptive (e.g. employer name on a document-fetched 106). */
  label: string | null;
  content_type: string;
  size_bytes: string;
  analysis_status: FileAnalysisStatus;
  analysis: FileAnalysis | null;
  /** Set with analysis_status 'blocked'. */
  blocked?: InjectionBlock | null;
  /** Set on a child cut out of a multi-document PDF: the file it came from and its 1-based, inclusive page range. */
  parent_file_id?: string | null;
  page_from?: number | null;
  page_to?: number | null;
  /** The pages of a child that are not one run, in the order of its original; null for every other file. */
  page_list?: number[] | null;
  analyzed_at: string | null;
  created_at: string;
}

export type MessageChannel = 'email' | 'whatsapp';

export interface Message {
  id: string;
  client_id: string;
  direction: 'inbound' | 'outbound';
  status: 'draft' | 'sent' | 'received';
  channel: MessageChannel;
  /** Always '' on whatsapp messages. */
  subject: string;
  body: string;
  /** LLM's internal explanation for the follow-up decision (send time etc.); outbound only. */
  reasoning: string | null;
  /** The question of the fixed questionnaire this message asks or answers (openspec `questionnaire-conversation`). */
  question_key?: string | null;
  /** Outbound only: the Twilio content (a template, or the control of a question); null for a plain text. */
  wa_content_sid?: string | null;
  /** Outbound only: the answers the client could choose from. */
  offered_options?: { id: string; label: string }[] | null;
  /** Inbound only: the injection screen withheld this message from the agent. */
  blocked?: InjectionBlock | null;
  sent_at: string | null;
  created_at: string;
}

export interface NextScheduled {
  scheduledFor: string;
  /** Set when the send attempt threw — the timeline shows the draft as failed with a Retry. */
  sendFailedAt: string | null;
  /** The draft awaits admin approval (review mode) — the timeline badge, and "send now" is refused. */
  reviewPending: boolean;
  /** Set when the worker already held the draft because its time arrived unapproved. */
  heldAt: string | null;
  channel: MessageChannel;
  subject: string | null;
  body: string | null;
  reasoning: string | null;
  /** A fixed text (the weekly reminder, a question of the questionnaire): code wrote it, so it has no redraft control. */
  fixedReminder?: boolean;
}

/** One client with everything the workspace dashboard shows about it, pre-aggregated server-side. */
export interface DashboardClientSummary {
  id: string;
  name: string;
  email_address: string;
  goal_status: GoalStatus;
  /** The agent stopped chasing because the collection due date passed. */
  overdue_stopped: boolean;
  /** The agent stopped because the client declined the WhatsApp collection. */
  declined: boolean;
  created_at: string;
  docs_total: number;
  docs_collected: number;
  messages_sent: number;
  messages_received: number;
  last_inbound_at: string | null;
  next_scheduled_for: string | null;
}

export interface DashboardSummary {
  clients: DashboardClientSummary[];
  /** Delivered emails in the recent-activity window, for the weekly chart. */
  activity: { at: string; direction: 'inbound' | 'outbound' }[];
  filesTotal: number;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** The server's machine-readable reason, when it sends one (e.g. `awaiting_review`). */
    public code?: string,
    /** The whole error reply, for the few screens that read more than the message and the code. */
    public data?: unknown,
  ) {
    super(message);
  }
}

/**
 * Where and how API calls are sent. The default is the standalone SPA: same
 * origin under /api, authenticated by the session cookie. The monday custom
 * object reconfigures this at boot (see monday/objectMain.tsx) to hit the
 * /api/monday/app mount with a fresh sessionToken per request — cookies don't
 * cross into the monday iframe.
 */
interface ApiTransport {
  basePath: string;
  /** Extra headers per request (monday: Authorization: Bearer <sessionToken>). */
  getAuthHeaders?: () => Promise<Record<string, string>>;
  /** Token appended as ?sessionToken= to URLs that cannot carry headers (SSE, downloads). */
  getUrlToken?: () => Promise<string>;
}

let transport: ApiTransport = { basePath: '/api' };

export function configureApi(next: ApiTransport): void {
  transport = next;
}

/**
 * The sample of the app (openspec `visual-permissions`): the copy with
 * fictional data that the page of a person shows in a frame. Once set, no
 * request leaves the browser: a GET is answered by `reply` from fictional
 * data, every other method is refused before it is sent, and the addresses
 * that are built for an image, a file or a live stream lead nowhere.
 */
type SampleReplier = (path: string, method: string) => { status: 200; data: unknown } | { status: 404 } | { status: 405 };
let sampleReplier: SampleReplier | null = null;

export function configureSampleApi(reply: SampleReplier): void {
  sampleReplier = reply;
  transport = { basePath: 'about:blank#' };
}

/** The text of a change that was pressed in the sample and reached a request: the sample changes nothing. */
export const SAMPLE_REFUSED_MESSAGE = 'זו דוגמה: שום דבר לא נשלח ולא משתנה';

async function sampleRequest<T>(reply: SampleReplier, path: string, method: string): Promise<T> {
  // An answer never comes in the same tick as its request, as with a real one.
  await Promise.resolve();
  const answer = reply(path, method);
  if (answer.status === 200) return answer.data as T;
  if (answer.status === 405) throw new ApiError(405, SAMPLE_REFUSED_MESSAGE, 'sample');
  throw new ApiError(404, '', 'sample_not_found');
}

/**
 * Admin "view as accountant": every workspace request names the accountant the
 * SPA believes it is showing, and the server rejects it (409, code
 * impersonation_ended) when its own view-as session says otherwise — idled
 * out, exited in another tab, or switched to another accountant. The app shell
 * sets the id after /api/me and listens for the ended signal.
 */
let viewAsUserId: string | null = null;
let onImpersonationEnded: (() => void) | null = null;

export function setViewAs(userId: string | null, onEnded: (() => void) | null): void {
  viewAsUserId = userId;
  onImpersonationEnded = onEnded;
}

/**
 * The view-as session ended. The app shell shows its dialog through the
 * listener; the message is empty so the many `err instanceof ApiError ?
 * err.message : …` call sites render no banner for it.
 */
export class ImpersonationEndedError extends ApiError {
  constructor() {
    super(409, '');
  }
}

export interface RequestOpts {
  /**
   * The app's own traffic (interval refreshes, SSE-triggered reloads) rather
   * than something the user did. The server does not count it as activity, so
   * an untouched open tab still idles out of a view-as session — every new
   * timer-driven call must pass it.
   */
  background?: boolean;
}

/** Appends the transport's URL token for header-less consumers (EventSource, downloads). */
async function tokenizedUrl(path: string): Promise<string> {
  const token = transport.getUrlToken ? await transport.getUrlToken() : null;
  const params = [
    token ? `sessionToken=${encodeURIComponent(token)}` : null,
    viewAsUserId ? `viewAs=${encodeURIComponent(viewAsUserId)}` : null,
  ].filter(Boolean);
  return `${transport.basePath}${path}${params.length > 0 ? `?${params.join('&')}` : ''}`;
}

async function request<T>(path: string, init?: RequestInit, opts?: RequestOpts): Promise<T> {
  if (sampleReplier) return sampleRequest<T>(sampleReplier, path, init?.method ?? 'GET');
  const auth = transport.getAuthHeaders ? await transport.getAuthHeaders() : undefined;
  const res = await fetch(transport.basePath + path, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(viewAsUserId ? { 'X-FM-View-As': viewAsUserId } : {}),
      ...(opts?.background ? { 'X-FM-Background': '1' } : {}),
      ...auth,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 409 && (data as { code?: string }).code === 'impersonation_ended') {
    onImpersonationEnded?.();
    throw new ImpersonationEndedError();
  }
  if (!res.ok) {
    const body = data as { error?: string; code?: string };
    // A change refused in view-only mode (a staff viewer), or a request an
    // admin holds no permission for (openspec `granular-permissions`). The
    // screens hide every such control and send no such request; these messages
    // are the net under one a screen missed.
    if (res.status === 403 && body.code === 'read_only') throw new ApiError(403, VIEW_ONLY_REFUSED_MESSAGE, body.code);
    if (res.status === 403 && body.code === 'no_permission') throw new ApiError(403, NO_PERMISSION_MESSAGE, body.code);
    throw new ApiError(res.status, body.error ?? `Request failed (${res.status})`, body.code, data);
  }
  return data as T;
}

/** PUT of one image file as the raw request body (request() would label it JSON). */
async function uploadImage<T>(path: string, file: File): Promise<T> {
  if (sampleReplier) return sampleRequest<T>(sampleReplier, path, 'PUT');
  const auth = transport.getAuthHeaders ? await transport.getAuthHeaders() : undefined;
  const res = await fetch(transport.basePath + path, {
    method: 'PUT',
    body: file,
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      ...(viewAsUserId ? { 'X-FM-View-As': viewAsUserId } : {}),
      ...auth,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export interface Me {
  authenticated: boolean;
  user?: { id: string; email: string; name: string | null; pictureUrl: string | null };
  /** A full admin. A limited admin is `adminLevel: 'limited'` with `isAdmin: false`. */
  isAdmin?: boolean;
  /** The admin level of the signed-in person (openspec `granular-permissions`): a limited admin holds separate permissions, a full admin needs none. */
  adminLevel?: AdminLevel;
  /** The permissions of a limited admin (the keys of the server's list). Not sent for anyone else. */
  permissions?: string[];
  /** A limited admin who is also an activated accountant: he has a workspace of his own next to the admin panel. */
  ownWorkspace?: boolean;
  /** Whether this account may use the app (admins are always true; a staff viewer too). */
  whitelisted?: boolean;
  /** 'viewer' = an employee on an accountant's staff list: read-only access to that accountant's workspace. */
  role?: 'accountant' | 'viewer';
  /** The accountant whose workspace a viewer sees (set only with role 'viewer'). */
  viewingFor?: { id: string; email: string; name: string | null; hebrewName: string | null };
  impersonating?: { id: string; email: string; name: string | null };
  /** Non-null on non-production stacks (e.g. 'sandbox') — shows the env banner. */
  envName?: string | null;
}

/** Lifetime tokens one accountant used on one model, priced at that model's own rates. */
export interface AccountantModelUsage {
  model: string;
  /** The stored total: the whole prompt, cache-read and cache-write tokens included. Screens show it through fullPriceInputTokens (components/tokens.ts). */
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  /** Prompt-cache read tokens — a subset of inputTokens, billed at the cached rate. */
  cachedTokens: number;
  /** Prompt-cache write tokens, both lifetimes together — a subset of inputTokens, billed at the cache-write rates. */
  cacheWriteTokens: number;
  /** USD; null while the pricing registry has no entry for this model. */
  cost: number | null;
}

/** One agent instance in the admin roster: identity + how many clients it owns. */
export interface AccountantAgentSummary {
  id: string;
  agentType: string;
  name: string | null;
  enabled: boolean;
  clientCount: number;
}

/** One person on an accountant's staff list, as the admin panel shows them (openspec `accountant-staff-access`). */
export interface AccountantStaffMember {
  id: string;
  email: string;
  /** The person's Google name; null until they sign in. */
  name: string | null;
  signedIn: boolean;
  createdAt: string;
}

export interface Accountant {
  id: string;
  email: string;
  name: string | null;
  /** Admin-entered Hebrew name of the accountant/firm — the name agents sign with. */
  hebrewName: string | null;
  createdAt: string;
  mailbox: string | null;
  whitelisted: boolean;
  /** False for invited accounts — admin-created at activation, no Google sign-in yet. */
  signedIn: boolean;
  /** The people on this accountant's staff list (read-only viewers), oldest first. */
  staff: AccountantStaffMember[];
  /** Every agent instance incl. disabled ones (agent-specific stats live on the agent pages). */
  agents: AccountantAgentSummary[];
  llmUsage: AccountantModelUsage[];
}

/**
 * One day×accountant×agent-instance×model bucket of the admin spend time
 * series (GET /admin/llm-usage/daily). The endpoint returns the raw cube; the
 * usage page groups and filters client-side.
 */
export interface LlmDailyUsage {
  /** "YYYY-MM-DD", bucketed in the server's ACCOUNTANT_TIMEZONE. */
  day: string;
  userId: string;
  /** Null only for legacy CLI-era clients that predate agent_instances. */
  agentInstanceId: string | null;
  agentType: string;
  instanceName: string | null;
  model: string;
  /** The stored total: the whole prompt, cache-read and cache-write tokens included. Screens show it through fullPriceInputTokens (components/tokens.ts). */
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  /** Prompt-cache read tokens — a subset of inputTokens, billed at the cached rate. */
  cachedTokens: number;
  /** Prompt-cache write tokens, both lifetimes together — a subset of inputTokens, billed at the cache-write rates. */
  cacheWriteTokens: number;
  /** USD; null while the pricing registry has no entry for this model. */
  cost: number | null;
}

/** The four LLM call sites an arm can pin a model to (llm_calls.purpose values). */
export const LLM_CALL_PURPOSES = [
  'planner',
  'message_judge',
  'questionnaire_schema_mapping',
  'injection_detection_llm',
  'page_orientation',
  'file_splitting',
  'file_classification',
  'file_content_extraction',
] as const;
export type LlmCallPurpose = (typeof LLM_CALL_PURPOSES)[number];

/** One client as the admin panel sees it. */
/** A sum of per-draft costs; `unknown` = drafts whose cost is unknown (pre-076, or unpriced) — the UI shows a `+`. */
export interface CostSum {
  known: number;
  unknown: number;
}

/** GET /admin/agents/:id/message-analytics (openspec `discarded-message-analytics`): src/analytics/discardedMessages.ts `Summary` plus the range. */
export interface MessageAnalytics {
  from: string;
  to: string;
  /** The day of the instance's first draft (the "all" preset's start); null for an instance with none. */
  firstDraftDay: string | null;
  /** The IANA zone the days and weeks are bucketed in. */
  timeZone: string;
  /** The quiet wait the agent keeps today before writing (INBOUND_QUIET_SECONDS); the wait curve marks it. */
  currentQuietSeconds: number;
  tiles: {
    written: number;
    sent: number;
    discarded: number;
    pending: number;
    discardRate: number | null;
    discardedCost: CostSum;
    allCost: CostSum;
    wasteShare: number | null;
  };
  reasons: { reason: string; count: number; share: number; cost: CostSum }[];
  triggers: {
    trigger: string | null;
    written: number;
    sent: number;
    discarded: number;
    discardRate: number | null;
    discardedCost: CostSum;
    topReason: string | null;
  }[];
  lifetime: {
    known: number;
    medianMs: number | null;
    averageMs: number | null;
    waitShareKnown: number;
    medianWaitShare: number | null;
    /** Share of client-reply discards avoided by a wait of i × stepSeconds (src/analytics/discardedMessages.ts `WaitCurve`). */
    waitCurve: { stepSeconds: number; total: number; totalCost: CostSum; points: { avoided: number; cost: CostSum }[] };
  };
  weeks: { weekStart: string; written: number; discarded: number; discardedCost: CostSum }[];
  topClients: {
    clientId: string;
    name: string;
    deleted: boolean;
    written: number;
    discarded: number;
    discardRate: number | null;
    discardedCost: CostSum;
  }[];
}

/** One client's row on the admin documents tab (src/analytics/documentCost.ts `ClientFigures`). */
export interface DocumentCostClient {
  clientId: string;
  name: string;
  state: 'completed' | 'running' | 'paused' | 'declined';
  deleted: boolean;
  test: boolean;
  itemsFile: number;
  itemsForm: number;
  itemsChat: number;
  itemsAccountant: number;
  itemsOpen: number;
  itemsSettled: number;
  messagesSent: number;
  messagesReceived: number;
  calls: number;
  failed: number;
  cost: number;
  unpriced: number;
  fileCost: number;
  costPerFile: number | null;
  costPerItem: number | null;
  daysActive: number | null;
}

/** The admin documents tab's reply (openspec `document-cost-analytics`): lifetime figures per client, pooled tiles and the footer. */
export interface DocumentCost {
  agentInstanceId: string;
  clientKind: 'all' | 'live' | 'test';
  completedOnly: boolean;
  clients: DocumentCostClient[];
  tiles: {
    clients: number;
    cost: number;
    unpriced: number;
    itemsFile: number;
    itemsForm: number;
    itemsChat: number;
    itemsAccountant: number;
    itemsOpen: number;
    costPerFile: number | null;
    costPerItem: number | null;
    medianCostPerItem: number | null;
    costPerCompleted: number | null;
    completed: number;
    fileShare: number | null;
    messagesPerItem: number | null;
    medianDaysCompleted: number | null;
  };
  footer: {
    itemsFile: number;
    itemsForm: number;
    itemsChat: number;
    itemsAccountant: number;
    itemsOpen: number;
    messagesSent: number;
    messagesReceived: number;
    cost: number;
    unpriced: number;
    costPerFile: number | null;
    costPerItem: number | null;
  };
}

export interface AdminClient {
  id: string;
  name: string;
  emailAddress: string;
  waPhone: string | null;
  goalStatus: 'pending' | 'complete';
  paused: boolean;
  adminPaused: boolean;
  createdAt: string;
  lastMessageAt?: string | null;
  /** Priced spend (USD) of every LLM call of this client so far; 0 when none. */
  cost?: number;
}

export interface AdminConversationMessage {
  id: string;
  direction: 'inbound' | 'outbound';
  status: string;
  channel: 'email' | 'whatsapp';
  subject: string;
  body: string;
  isTemplate: boolean;
  reasoning: string | null;
  reviewStatus: string | null;
  heldAt: string | null;
  sentAt: string | null;
  createdAt: string;
  /** An unsent draft a replan threw away (never the live scheduled one). */
  discarded?: boolean;
  /** The planner run that wrote the draft; null on an inbound row and on drafts older than migration 076. Absent on answers of an older server. */
  planRunId?: string | null;
}

/** The full thread the agent is having with one client (GET /admin/clients/:id/conversation). */
export interface AdminConversation {
  client: AdminClient;
  agentInstanceId: string | null;
  agentType: string | null;
  instanceName: string | null;
  accountantEmail: string | null;
  accountantName: string | null;
  messages: AdminConversationMessage[];
  /** Every LLM call of this client (payloads excluded), oldest last as listed by the call log. */
  calls: LlmCallSummary[];
  /** Every audit row of this client (code gates, apply_* steps, security events), oldest first. */
  steps: AdminConversationStep[];
}

/**
 * What the mail provider says about an accountant notification (openspec
 * `conversation-trace`): `blocked` = the outbound fence kept it in,
 * `unavailable` = an old row without a provider id, or the provider could not be asked.
 */
export type StepEmailStatus =
  | { status: 'delivered' | 'pending' | 'failed'; event: string }
  | { status: 'blocked' | 'unavailable' };

/** One audit row shown as a code step in the admin conversation timeline. */
export interface AdminConversationStep {
  id: string;
  occurredAt: string;
  actorType: 'agent' | 'admin' | 'accountant' | 'system';
  action: string;
  targetType: string | null;
  targetId: string | null;
  severity: 'info' | 'warning' | 'critical';
  suspectedInjection: boolean;
  detail: Record<string, unknown>;
  /** send_reply of a draft a replan discarded — the conversation endpoint flags it. */
  discarded?: boolean;
  /** The planner run the step was written in (openspec `conversation-step-blocks`); null outside a run and on steps older than migration 113. Absent on answers of an older server. */
  planRunId?: string | null;
  /** The LLM call an adapter step belongs to (`translate_request`, `restore_answer`, `fallback_model`, `api_key_switch`); null on every other step and on older ones. */
  llmCallId?: string | null;
  /**
   * The code check that refused the tool call of the step (openspec `conversation-trace`): its id, its Hebrew name and
   * line (null when the check is no longer in the list) and the agent type of its page. null on a step that names no check.
   */
  refusedCheck?: { id: string; nameHe: string | null; checksHe: string | null; agentType: string | null } | null;
}

/** The received file a code step is about — what the step detail modal's document pane shows. */
export interface StepFile {
  id: string;
  filename: string;
  label: string | null;
  parentFileId: string | null;
  contentType: string;
}

/** One stage (purpose) of one app version on the admin versions page (openspec `cost-per-version`). */
export interface VersionStageSummary {
  purpose: string;
  calls: number;
  failed: number;
  cost: number;
  unpriced: number;
  avgCost: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  cacheShare: number | null;
  avgCostDelta: number | null;
  avgInputTokensDelta: number | null;
}

/** One app version's figures; `version` null = the calls recorded before versions were stored. */
export interface VersionSummary {
  version: string | null;
  firstAt: string;
  lastAt: string;
  daysActive: number;
  calls: number;
  failed: number;
  cost: number;
  unpriced: number;
  cycles: number;
  documents: number;
  costPerCycle: number | null;
  costPerDocument: number | null;
  plannerCalls: number;
  plannerInputTokensAvg: number | null;
  costPerCycleDelta: number | null;
  costPerDocumentDelta: number | null;
  plannerInputTokensDelta: number | null;
  fewCalls: boolean;
  stages: VersionStageSummary[];
}

export type SiteHealth = 'no_data' | 'healthy' | 'warning' | 'failing';
export type SiteAccessOutcome = 'delivered' | 'failed' | 'no_documents' | 'details_mismatch' | 'abandoned' | 'in_progress';

/** One monitored site × product on the admin site-access screen (openspec `admin-site-access`). */
export interface SiteAccessEntry {
  site: string;
  product: string;
  nameHe: string;
  built: boolean;
  counts: { total: number; today: number; last7: number; last30: number };
  health: SiteHealth;
  last: { sessionId: string; at: string; outcome: SiteAccessOutcome; error: string | null } | null;
}

/** One recorded step of a website fetch's evidence gallery (openspec `fetch-step-evidence`). */
export interface FetchEvidenceStep {
  seq: number;
  name: string;
  parts: Array<'screenshot' | 'html' | 'mhtml' | 'record'>;
  at: string | null;
  url: string | null;
  title: string | null;
  error: string | null;
  missing: Record<string, string>;
  record: {
    frames: string[];
    console: Array<{ at: string; type: string; text: string }>;
    responses: Array<{ at: string; method: string; url: string; status: number | null; failure: string | null }>;
    sizes: Record<string, number>;
  } | null;
}

export interface FetchEvidenceReply {
  session: {
    id: string;
    clientId: string;
    provider: string;
    status: string;
    error: string | null;
    taxYear: number;
    createdAt: string;
    updatedAt: string;
    /** The route the session's browser used; null for sessions recorded before the field existed. */
    egress: { mode: 'direct' } | { mode: 'proxy'; host: string } | null;
  };
  steps: FetchEvidenceStep[];
}

export interface SiteAccessGroup {
  key: 'pension' | 'study_fund' | 'other';
  size: number;
  builtCount: number;
  totalAccesses: number;
  entries: SiteAccessEntry[];
}

/** The outbound route of a website fetch (openspec `admin-fetch-proxy-toggle`). */
export type FetchRoute = 'proxy' | 'direct';

/** One built site's card in the "outbound route" group of the site-access screen. */
export interface SiteRoute {
  provider: string;
  nameHe: string;
  /** A proxy exists for this site: its own, or the shared one. */
  proxyAvailable: boolean;
  /** host:port of the proxy the site would use; never credentials. */
  proxyHost: string | null;
  /** The route the site's next login gets. */
  route: FetchRoute;
}

export interface SiteAccessReply {
  groups: SiteAccessGroup[];
  routes: SiteRoute[];
}

/**
 * One dashboard of the dashboards tab (openspec `admin-dashboards`): what its
 * card shows. The file of a dashboard is never in a JSON reply: the screen
 * shows it in a frame (`adminDashboardFrameUrl`).
 */
/** What the client link needs to reach the conversation of a client (src/api/clientLinkAdmin.ts). Nothing of the client itself. */
export interface ClientLink {
  clientId: string;
  /** The client was deleted from the list: the link says so and enters nothing. */
  deleted: boolean;
  accountant: { id: string; email: string; name: string | null };
  agent: { instanceId: string; agentType: string };
}

export interface DashboardCard {
  id: string;
  name: string;
  description: string | null;
  sizeBytes: number;
  /** The original creator: his name, or his email address when he has none. */
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /**
   * Whether the person who is looking may replace and delete this dashboard:
   * he created it and holds `dashboards.create`, or he is a full admin. The
   * server decides (src/dashboards/mayChangeDashboard.ts).
   */
  canChange: boolean;
}

/** The admin fallbacks page (GET /admin/llm-fallbacks, openspec `fallbacks-dashboard`). */
export type FallbackDays = 7 | 30 | 90 | null;

export interface FallbackStageFigures {
  purpose: string;
  aimed: number;
  fellBack: number;
  share: number;
}

export interface FallbackModelCard {
  model: string;
  provider: string;
  /** Null for a model no call was aimed at in the period (backup-only). */
  primary: {
    aimed: number;
    fellBack: number;
    share: number;
    failedNoBackup: number;
    backupAnswered: number;
    backupFailed: number;
    byReason: { reason: string; calls: number }[];
    byStage: FallbackStageFigures[];
  } | null;
  /** Null for a model that took no fallback call in the period. */
  asBackup: { took: number; answered: number; fromModels: { model: string; calls: number }[] } | null;
}

export interface FallbacksReply {
  days: number | null;
  since: string | null;
  /** When the first marked backup row was made; null when no call fell back since the mark exists. */
  firstMarkedAt: string | null;
  /** The oldest call of the period; null when the period has no call. */
  oldestInPeriod: string | null;
  totals: { aimed: number; fellBack: number; share: number };
  models: FallbackModelCard[];
}

export interface VersionCostReply {
  versions: VersionSummary[];
  instances: { id: string; name: string | null; accountantEmail: string | null }[];
}

/** One LLM API call (payloads excluded — the list view). */
export interface LlmCallSummary {
  id: string;
  createdAt: string;
  userId: string | null;
  agentInstanceId: string | null;
  clientId: string | null;
  clientName: string | null;
  /** The received file the call read (splitting, classification, extraction); null for other calls and rows older than migration 059. */
  clientFileId: string | null;
  /** That file's stored name; null when the call read no file or the file is gone. */
  clientFileName: string | null;
  /** The planner run of a planner call; null for other calls. Absent on answers of an older server. */
  planRunId?: string | null;
  /** The client message a screen call read (openspec `conversation-step-blocks`); null for other calls and rows older than migration 113. */
  messageId?: string | null;
  /** The turn of the planner run a `message_judge` call belongs to; null for other calls and rows older than migration 114. */
  planTurn?: number | null;
  purpose: string;
  provider: string;
  model: string;
  status: 'ok' | 'error';
  error: string | null;
  attempts: number;
  durationMs: number | null;
  /** The stored total: the whole prompt, cache-read and cache-write tokens included. Screens show it through fullPriceInputTokens (components/tokens.ts). */
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  cachedTokens: number;
  /** USD per single token at call time; null when the pricing feed had no entry. */
  inputPricePerToken: number | null;
  outputPricePerToken: number | null;
  thinkingPricePerToken: number | null;
  cachedPricePerToken: number | null;
  /** Tokens the call wrote into the provider's prompt cache — a subset of inputTokens; 0 on other providers and older rows. */
  cacheWriteTokens: number;
  /** The cache-write rate of the lifetime in cacheTtl; null when the call asked for no cache. */
  cacheWritePricePerToken: number | null;
  /** Cache-write tokens and rates per lifetime: one call can write with both. Absent on answers of an older server. */
  cacheWrite5mTokens?: number;
  cacheWrite1hTokens?: number;
  cacheWrite5mPricePerToken?: number | null;
  cacheWrite1hPricePerToken?: number | null;
  /** The cache lifetime the call asked for; null when it asked for none. */
  cacheTtl: CacheTtl | null;
  cost: number | null;
  /** The short git commit of the build that made the call; null on calls older than migration 078. */
  appVersion: string | null;
  /** The fallback mark: the primary model this backup call replaced and why; null on a call that was not a fallback. */
  fallbackFromModel: string | null;
  fallbackFromProvider: string | null;
  fallbackReason: string | null;
  /** The last 4 characters of the accountant's dedicated Anthropic key the call was sent on; null for the generic key. */
  dedicatedKeyHint?: string | null;
  /** planner whose draft a replan discarded — set only by the conversation endpoint. */
  discarded?: boolean;
}

/** The lifetime an Anthropic request asks the prompt cache for (openspec `llm-model-settings`). */
export type CacheTtl = '5m' | '1h';

/** One model turn's token counts, in the convention of a call: inputTokens is the whole prompt (cached and cache-write inside it). */
export interface TurnTokenCounts {
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  /** The written tokens of each lifetime; their sum is cacheWriteTokens. */
  cacheWrite5mTokens?: number;
  cacheWrite1hTokens?: number;
}

/**
 * The request bodies a planner call stored, one per model turn, exactly as
 * they were handed to the provider (GET /admin/llm-calls/:id/payload, openspec
 * `llm-call-modal-raw-payload`). `bodies: null` = the call stored none.
 */
export interface LlmCallPayload {
  provider: string;
  bodies: unknown[] | null;
}

/** Why the model comparison screen cannot send a call again (openspec `admin-model-comparison`), in the order the conditions are checked. */
export type RerunRefusal = 'not_planner' | 'no_stored_request' | 'provider_not_supported';

/** Whether a call can be rerun: the number of its turns that store a request and the models it can be sent to, or why not. */
export type RerunOptions = { rerunnable: true; turns: number; models: string[] } | { rerunnable: false; reason: RerunRefusal };

/**
 * One saved rerun: the stored request of one turn of a planner call, sent
 * again with only the model changed. The token and price fields carry the
 * names of a call, so the same token tiles show both sides.
 */
export interface LlmCallRerun {
  id: string;
  createdAt: string;
  callId: string;
  /** The model turn that was sent again (1-based). */
  turn: number;
  /** The model of the original call, and the model this run was sent to. */
  fromModel: string;
  model: string;
  /** The answer, in the format of a call's `response`: a JSON list of text and tool-call items. */
  response: string;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  cacheWrite5mTokens: number;
  cacheWrite1hTokens: number;
  inputPricePerToken: number | null;
  outputPricePerToken: number | null;
  thinkingPricePerToken: number | null;
  cachedPricePerToken: number | null;
  cacheWrite5mPricePerToken: number | null;
  cacheWrite1hPricePerToken: number | null;
  /** At the model's prices when the run was made; null when the price list had no entry. */
  cost: number | null;
  /** The grade of the run's own answer by the rule checks. */
  grade: AnswerGrade;
}

/**
 * The grade of one answer by the rule checks (openspec `model-comparison-checks`),
 * taken from its own result alone: no check failed, at least one failed, or no
 * result of the current list version yet. Nothing says whether two answers are equal.
 */
export type AnswerGrade = 'passed' | 'failed' | 'waiting';

/** The four results of a rule check on one answer (openspec `model-comparison-checks`). */
export type CheckResult = 'passed' | 'failed' | 'not_applicable' | 'undecided';

/** One check of a saved result. `review` is the admin's mark on a judge check: a result marked wrong counts as the opposite result. */
export interface AnswerCheckEntry {
  key: string;
  kind: 'code' | 'judge';
  /** The check's Hebrew name. */
  name: string;
  result: CheckResult;
  note: string | null;
  /** The quoted text a failure relies on. */
  evidence: string | null;
  review: { right: boolean; at: string } | null;
}

/** The saved check result of one answer. The app computes the code checks; a Claude Code session writes the judge checks. */
export interface AnswerChecks {
  id: string;
  version: number;
  /** Written under an older version of the list: its answer waits again. */
  outdated: boolean;
  /** The grade of the answer by this result, and the checks it failed. */
  grade: AnswerGrade;
  failedChecks: { key: string; name: string }[];
  judge: string;
  createdAt: string;
  results: AnswerCheckEntry[];
}

/** The check results of the two answers of a turn — the original and one saved run; a side is null while it has no saved result. */
export interface ComparisonChecks {
  version: number;
  original: AnswerChecks | null;
  rerun: AnswerChecks | null;
}

/** The score of one model over the answers it gave: original answers and reruns together. */
export interface ModelScore {
  model: string;
  /** Every answer of the model in the test set. */
  answers: number;
  /** Its answers with a result, and how many of those failed no check. */
  judged: number;
  passed: number;
  /** Its answers that wait for a check. */
  waiting: number;
}

/** One check on a model's score card: how many of the model's answers passed it, out of the answers it was decided for. */
export interface ScoreCheck {
  key: string;
  kind: 'code' | 'judge';
  name: string;
  /** What the check looks at and when it does not apply, in simple Hebrew. */
  explain: string;
  passed: number;
  /** The answers where the check passed or failed; always more than 0 here. */
  decided: number;
}

/** The score card of one model: its score, and its checks in the order of the list (a check decided for no answer is left out). */
export interface ModelScoreCard extends ModelScore {
  checks: ScoreCheck[];
}

/** One answer of a call as a line of the call's list card shows it: one model, its own grade. */
export interface GradedAnswer {
  turn: number;
  /** Null for the original answer of the turn. */
  runId: string | null;
  /** The run whose address opens the answer: the run itself, or the newest run of the turn for an original answer. */
  openRunId: string;
  kind: 'original' | 'rerun';
  model: string;
  /** When the answer was given: the time of the run, or of the call. */
  answeredAt: string;
  runNumber: number | null;
  runsOnModel: number | null;
  grade: AnswerGrade;
  failedChecks: { key: string; name: string }[];
}

/** One call of the test set as its list card shows it: it comes once, however many models answered it. */
export interface GradedCall {
  callId: string;
  /** The newest saved run of the call: its address opens the call. */
  openRunId: string;
  callCreatedAt: string;
  clientName: string | null;
  /** The model of the original call. */
  model: string;
  callTurns: number;
  /** The first words of the call's original answer; empty when the answer is empty. */
  preview: string;
  /** By turn; within a turn the original answer first, then the runs, oldest first. */
  answers: GradedAnswer[];
}

/** One check of a model: how many of its answers passed it and failed it, out of the answers it was decided for. */
export interface ModelCheck {
  key: string;
  kind: 'code' | 'judge';
  name: string;
  question: string;
  passed: number;
  failed: number;
  decided: number;
  /** The admin's marks on a judge check's results: how many were marked, and how many of them as right. Null for a code check. */
  review: { reviewed: number; agreed: number } | null;
}

/** The checks screen of one model. */
export interface ModelChecks extends ModelScore {
  version: number;
  /** The names of the judges that wrote the counted results. */
  judges: string[];
  checks: ModelCheck[];
}

/** One answer of a model that failed a check. `openRunId` opens its call on its turn. */
export interface FailedAnswer {
  callId: string;
  turn: number;
  runId: string | null;
  openRunId: string;
  kind: 'original' | 'rerun';
  callTurns: number;
  callCreatedAt: string;
  clientName: string | null;
  runNumber: number | null;
  runsOnModel: number | null;
  note: string | null;
  evidence: string | null;
}

/** How one part of a planner call's first turn met the prompt cache (openspec `planner-cache-block-map`). */
export type CacheMapPartStatus = 'read' | 'stored_1h' | 'stored_5m' | 'not_stored';

/** One part of the first turn's request, in the order the provider reads them. */
export interface CacheMapPart {
  kind: 'tools' | 'instructions' | 'input';
  /** 1-based input block number; absent for the tools and the instructions. */
  block?: number;
  /** The tools: their count. An input block: its section name (a message block: the section and the message number). */
  name: string;
  chars: number | null;
  /** The lifetime of the cache mark on this part; null when it carries none. */
  mark: '5m' | '1h' | null;
  /** The counted tokens of an input block; on the instructions, of the tools and the instructions together; null when not recorded. */
  tokens: number | null;
  status: CacheMapPartStatus;
}

/** The cache map of a planner call's first turn: being worked out, not worked out, or the parts with their statuses. */
export type CacheMapView =
  | { state: 'pending' }
  | { state: 'failed'; error: string }
  | {
      state: 'done';
      /** 'usage': known from the usage report alone. 'counted': found with count requests. */
      source: 'usage' | 'counted';
      readEnd: { kind: 'none' | 'instructions' | 'input'; block?: number };
      firstMissed: CacheMapPart | null;
      readTokens: number;
      countedTokens: number | null;
      countRequests: number;
      parts: CacheMapPart[];
    };

/** One call with the exact request payload and the raw response (GET /admin/llm-calls/:id). */
export interface LlmCallDetail extends LlmCallSummary {
  /** Which parts of the first turn were read from the prompt cache; null or absent when the call gets no cache map. */
  cacheMap?: CacheMapView | null;
  /** The provider's usage block(s) as returned, one per model turn; null when none was recorded (failed calls, older rows). */
  rawUsage: unknown[] | null;
  /** The token counts of every model turn, in turn order, worked out from rawUsage; null when none was recorded. */
  turnUsage?: TurnTokenCounts[] | null;
  request: {
    model?: string;
    systemInstruction?: string;
    contents?: unknown;
    /** The loop rule of a tool-call stage (the planner): the terminal tools, the turn cap and, on newer rows, the corrective note (older rows: the closing tool). */
    continuation?: unknown;
    config?: Record<string, unknown>;
    /**
     * What the provider adapter actually sent, when it changed the request
     * (Anthropic, OpenAI; openspec `conversation-trace`): the schema or the
     * tools as received, the strict flag, the declared fields left out. Absent
     * for Gemini (sent as declared) and for rows older than the copy.
     */
    sent?: {
      provider: string;
      responseJsonSchema?: unknown;
      tools?: { name: string; description: string; parameters: unknown; strict: boolean }[];
      strict: boolean;
      omitted: string[];
    };
  };
  response: string | null;
  /**
   * The names behind the ids a tool-call answer mentions (openspec
   * `conversation-trace`): the client's checklist items and received files,
   * id → name. Empty maps for a call with no client; absent on older servers.
   */
  names?: { documents: Record<string, string>; files: Record<string, string> };
}

export interface LlmCallFilters {
  agentInstanceId?: string;
  clientId?: string;
  purpose?: string;
  model?: string;
  /** ISO instant — return calls strictly before it (keyset pagination). */
  before?: string;
  limit?: number;
}

/**
 * One row of the per-action audit trail (GET /admin/audit-events). The
 * endpoint returns the newest raw rows; the audit page filters client-side.
 */
export interface AuditEvent {
  id: string;
  occurredAt: string;
  actorType: 'agent' | 'admin' | 'accountant' | 'system';
  actorEmail: string | null;
  agentInstanceId: string | null;
  agentType: string | null;
  instanceName: string | null;
  clientId: string | null;
  clientName: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  severity: 'info' | 'warning' | 'critical';
  suspectedInjection: boolean;
  detail: Record<string, unknown>;
}

/** One anomaly-detection finding (GET /admin/alerts). */
export interface AnomalyAlert {
  id: string;
  createdAt: string;
  rule: string;
  scopeKey: string;
  severity: 'warning' | 'critical';
  title: string;
  detail: Record<string, unknown>;
  status: 'open' | 'acked';
  notifiedAt: string | null;
  ackedAt: string | null;
}

/** One held model provider (openspec `llm-provider-outage`): why, since when, and the last probe. */
export interface ProviderHold {
  since: string;
  kind: string;
  message: string;
  model: string | null;
  lastProbeAt: string | null;
  lastError: string | null;
}

/** An accountant whose dedicated Anthropic keys are all set aside: only their work waits (openspec `accountant-anthropic-key`). */
export interface AccountantKeyHold {
  userId: string;
  email: string;
  name: string | null;
  kind: string;
  error: string | null;
  since: string;
  waitingClients: number;
}

/** The open holds by provider (gemini | openai | anthropic | budget) and how many clients wait on them. */
export interface LlmOutageState {
  holds: Record<string, ProviderHold>;
  clientsWaiting: number;
  accountantKeyHolds?: AccountantKeyHold[];
}

export type AnthropicKeySlot = 'main' | 'backup';

/** One dedicated Anthropic key as the admin page shows it: never the key, only its last 4 characters. */
export interface AnthropicKeyView {
  hint: string;
  setAt: string;
  /** Set while Anthropic refuses the key: no call is sent on it until a check call is answered. */
  setAside: { kind: string | null; error: string | null; at: string; lastCheckedAt: string | null } | null;
  /** What the app recorded on this key since the accountant got a main key. */
  calls: number;
  cost: number;
}

/** GET /admin/accountants/:userId/anthropic-keys (openspec `accountant-anthropic-key`). */
export interface AnthropicKeysState {
  /** False when the deployment cannot call Anthropic or the account is not an accountant: the card is hidden. */
  available: boolean;
  dedicatedSince: string | null;
  main: AnthropicKeyView | null;
  backup: AnthropicKeyView | null;
  totals: { calls: number; cost: number };
  /** Anthropic calls sent on the generic key since the accountant got a main key. Expected: 0. */
  genericCallsSince: number;
  /** Clients of the accountant whose work waits because no key is usable. */
  waitingClients: number;
}

export type OutageProbeOutcome =
  | { provider: string; result: 'recovered'; recovered: { clients: number; messages: number; files: number } }
  | { provider: string; result: 'still_failing'; error: string };

/** The platform-wide emergency stop: on = every agent is silenced at once. */
export interface KillSwitchState {
  on: boolean;
  updatedAt: string | null;
}

/** The Gemini model every LLM call runs on, for every accountant and client. */
/** One LLM stage as the code defines it (GET /admin/llm-stages): prompt templates with `{{placeholders}}`, query layout, schema, resolved model. */
export interface LlmStage {
  purpose: LlmCallPurpose;
  title: string;
  file: string;
  gate: string;
  /** The models of this stage, once per agent type that runs it (openspec `agent-type-model-settings`); a backup of null = none. */
  models: { agentType: string; model: string; provider: string; backupModel: string | null; backupProvider: string | null }[];
  temperature: number;
  placeholders: string[];
  /** `schema` is set when the variant has an answer schema of its own (the extraction stage: one per document type); `tools` and `continuation` when its tools differ from the stage's (the annual report planner). */
  prompts: { variant: string; systemPrompt: string; schema?: Record<string, unknown>; tools?: LlmStageTool[]; continuation?: LlmStageContinuation }[];
  query: { variant: string; parts: { kind: 'text' | 'binary'; body: string }[] }[];
  /** The answer schema of a stage that answers with one JSON object. */
  schema?: Record<string, unknown>;
  /** The tools of a stage that answers with tool calls (the planner): name, description, flat parameter schema. */
  tools?: LlmStageTool[];
  /** The loop rule of a tool-call stage: the tools whose accepted call ends the run and the cap on turns. */
  continuation?: LlmStageContinuation;
}

export interface LlmStageContinuation {
  terminalTools: string[];
  maxTurns: number;
}

export interface LlmStageTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

/** The lifetime of the cache mark after a block. */
export type CacheMarkKind = '5m' | '1h';

/** How often a block of the planner's input changes. */
export type PlannerInputGroup = 'fixed' | 'daily' | 'earlier' | 'stable' | 'volatile' | 'new';

/**
 * One agent type as its planner sends it to the model (GET /admin/agent-types/:agentType,
 * openspec `admin-agent-type-page`): the system instructions block by block,
 * the input sections in order, the tools, the intake questions and the document types.
 */
/** One section of the system instructions: one backend file, with its own address (`#/agents/<agentType>/prompt/<id>`). */
export interface AgentTypeSection {
  /** The file name without `.md`; stable, the address uses it. */
  id: string;
  /** The short form of the bold title that opens the section (cut before " (" or " - "); empty for the opening of a template and for a block of one section. */
  title: string;
  text: string;
}

/**
 * One `{{name}}` variable as the variables tab shows it. `meaning` and `changes` (when its value
 * changes) are Hebrew. `places` are the ids where the texts hold it: section ids of the system
 * instructions for `system`, the id of the RUN CONTEXT block for `run_context`.
 */
export interface AgentTypeVariable {
  name: string;
  meaning: string;
  changes: string;
  group: 'system' | 'input';
  /** The fixed texts the value can be, as the model receives them; set only for a value with a closed set of texts. */
  values?: string[];
  places: string[];
}

export interface AgentTypeDetails {
  agentType: string;
  /** In order: template, scheduling_contract, input_safety, calendar. */
  systemBlocks: { key: string; text: string; cacheMark: CacheMarkKind | null; sections: AgentTypeSection[] }[];
  systemBlockSeparator: string;
  /** The `{{name}}` variables of the fixed texts, filled at call time: those of the system instructions first, then those of RUN CONTEXT. */
  variables: AgentTypeVariable[];
  /**
   * The blocks of the input in order; `holds` and `presentWhen` are Hebrew. A block whose wording is a
   * text file (RUN CONTEXT) also carries that text, unfilled, and the `id` of its address.
   */
  inputBlocks: { name: string; group: PlannerInputGroup; holds: string; presentWhen: string; cacheMark: CacheMarkKind | null; id?: string; text?: string; list?: 'questions' | 'documentTypes'; oneBlockPer?: 'message' }[];
  /** `terminal` = an accepted call of the tool ends the run. */
  tools: (LlmStageTool & { terminal: boolean })[];
  intake: 'form' | 'questions' | 'conversation';
  questions: { key: string; textHe: string; decides: string[] }[];
  /** Some questions are sent as a WhatsApp form: the screen has the forms tab. */
  hasQuestionForms: boolean;
  documentTypes: { key: string; name: string }[];
}

/**
 * One document type as the documents tab of the agent type screen shows it (openspec `admin-agent-type-page`,
 * "A document type card shows every text of the type"). Every text is unfilled: a `{{name}}` stays as written.
 */
export interface AgentTypeDocumentType {
  key: string;
  name: string;
  /** The name of the list item of this type, as the catalog writes it. */
  itemName: string;
  description: string;
  /** The guidance for recognising a file of this type; absent when the catalog has none. */
  hint?: string;
  papers: { key: string; name: string; hint?: string }[];
  /** The system instructions of the file check for this type; null = the type uses the shared instructions. */
  prompt: string | null;
  fields: { key: string; label: string; kind: 'text' | 'number' | 'date' | 'year'; required: boolean; min?: number }[];
  /** Whether the file check instructions of this type hold the whole description / the whole recognition guidance as fixed text. */
  fixedCopy: { description: boolean; hint: boolean };
}

/**
 * One reader of a catalog text (openspec `admin-agent-type-page`, "A catalog text names who reads it"): a stage, with the
 * variable (`{{catalog}}`) or the input section that carries the text, or a code step that copies the text into a list item.
 */
export type AgentTypeDocumentReader = { kind: 'stage'; purpose: LlmCallPurpose; name: string; via: string } | { kind: 'code'; label: string };

/** The document types of one agent type (GET /admin/agent-types/:agentType/documents). */
export interface AgentTypeDocuments {
  agentType: string;
  /** The `{{name}}` variables the texts hold, with a Hebrew meaning. */
  variables: { name: string; meaning: string }[];
  /** In catalog order. */
  types: AgentTypeDocumentType[];
  /** The instructions of a list item with no catalog type, and of a type with none of its own; `key` is `generic`. */
  shared: { key: string; prompt: string };
  /** Everything that reads each catalog text of a document type of this agent type; the same for every type. */
  readers: { itemName: AgentTypeDocumentReader[]; description: AgentTypeDocumentReader[]; hint: AgentTypeDocumentReader[]; papers: AgentTypeDocumentReader[] };
}

/** One LLM stage of an agent type as the stages tab of its screen shows it (openspec `admin-agent-type-page`, "The screen has a stages tab"). */
export interface AgentTypeStage {
  purpose: LlmCallPurpose;
  /** Hebrew: the name of the stage, one line on what it does, and when it runs. */
  name: string;
  note: string;
  runsWhen: string;
  /** The code check that checks the answer of the stage. */
  gate: string;
  temperature: number;
  /** The model the stage runs on now for this agent type, and its backup on another provider (null = none). */
  model: string;
  provider: string;
  backupModel: string | null;
  backupProvider: string | null;
  /** The tab that already shows the instructions whole (the planner: the prompt tab); then `texts` and `variables` are empty and `schema` is absent. */
  shownOn?: 'prompt';
  /** Set when the texts are alternatives and the card shows one at a time: one text per document type of the catalog, then the shared instructions. */
  textChoice?: 'documentType';
  /**
   * The instructions of the stage for this agent type, unfilled. `id` is `default`, the key of the text among the texts of its stage, or
   * the key of its document type (`generic` = the shared instructions); `title` (Hebrew) is set when the stage has more than one text;
   * `query` is the build of the user message; `examples` holds an example of the value of every variable of the text (null = empty for
   * this text); `schema` is the answer form of this text, when the stage has one per text; `usesShared` = the document type has no
   * instructions of its own.
   */
  texts: {
    id: string;
    title?: string;
    systemPrompt: string;
    query: { kind: 'text' | 'binary'; body: string }[];
    examples: Record<string, string | null>;
    schema?: Record<string, unknown>;
    usesShared?: boolean;
  }[];
  /**
   * The `{{name}}` variables of the texts: the Hebrew meaning, one Hebrew line on where the value comes from, the name of the function
   * that builds it (the key of its card on the functions tab; absent = the code passes the value as it is), and whether the value is random.
   */
  variables: { name: string; meaning: string; origin: string; fn?: string; random?: boolean }[];
  /** The tax year the examples were built for: the last year that ended. */
  exampleTaxYear: number;
  /** The answer form of a stage that answers with one JSON object; absent when every text has its own. */
  schema?: Record<string, unknown>;
}

/** The LLM stages of one agent type (GET /admin/agent-types/:agentType/stages), in the order of the stage list. */
export interface AgentTypeStages {
  agentType: string;
  stages: AgentTypeStage[];
}

/** One function that builds the value of a stage variable, as the functions tab shows it (openspec `admin-agent-type-page`, "The screen has a functions tab"). */
export interface AgentTypeFunction {
  /** The name of the function as the code writes it: the key of its card and of its address. */
  name: string;
  /** The path of its file in the repository. */
  file: string;
  /** One Hebrew line: what the function does. */
  note: string;
  usedBy: { purpose: LlmCallPurpose; stageName: string; variable: string }[];
  /** What the function reads, each with its Hebrew. */
  reads: { key: string; label: string }[];
  /** What the function returns for the example input of this agent type; null = no document type gives a value. */
  example: string | null;
  /** The document type the example was built for, when the value depends on the document type. */
  exampleType?: { key: string; name: string };
  random?: boolean;
  /** The text of the file of the function, as it is written. */
  code: string;
}

/** The functions of one agent type (GET /admin/agent-types/:agentType/functions), in the order of the stages and of their variables. */
export interface AgentTypeFunctions {
  agentType: string;
  /** The tax year the examples were built for. */
  exampleTaxYear: number;
  functions: AgentTypeFunction[];
}

/** One code check of a model answer, as the code checks tab shows it (openspec `admin-agent-type-page`, "A code check card shows what the check does"). */
export interface AgentTypeCheck {
  /** The id of the check: the key of its card and of its address. */
  id: string;
  /** Hebrew: a short name of what must hold. */
  name: string;
  /** Hebrew: one line on what the check checks. */
  checks: string;
  /** Planner only: the tools the check applies to, by the names this agent type offers them under. */
  tools: string[];
  outcome: { key: 'refuse_call' | 'drop' | 'reject_file' | 'answer_not_used' | 'info_only'; label: string };
  reader: { key: 'model' | 'planner_and_client' | 'trace'; label: string };
  /** The key the conversation trace lists the check under; null when it lists it under no key. */
  traceKey: string | null;
  fn: string;
  /** The path of the file of the check in the repository. */
  file: string;
  /** The text of that file, as it is written. */
  code: string;
}

/** The checks of one stage of an agent type. */
export interface AgentTypeCheckGroup {
  stage: string;
  stageName: string;
  /** The key of the code check of the stage (validate_… / verify_…). */
  gate: string;
  /** Planner only: the tools of this agent type that a check of the group names, in the order they are offered. */
  tools: string[];
  checks: AgentTypeCheck[];
}

/** The code checks of one agent type (GET /admin/agent-types/:agentType/checks), a group per stage in the order of the stages tab. */
export interface AgentTypeChecks {
  agentType: string;
  groups: AgentTypeCheckGroup[];
}

/** The mode of the message judge of one agent type (openspec `message-judge`). */
export type JudgeMode = 'off' | 'record_only' | 'blocking';

/** The judge tab of one agent type (GET /admin/agent-types/:agentType/judge): the mode, the model of the judge and its judgments. */
export interface AgentTypeJudge {
  agentType: string;
  mode: JudgeMode;
  /** The modes an admin can choose, in the order the picker shows them. */
  modes: JudgeMode[];
  /** The model the `message_judge` stage of this agent type runs on now. */
  model: string;
  backupModel: string | null;
  /** The most messages the judge refuses in one planner run. */
  maxRefusalsPerRun: number;
  judgments: {
    /** The stable key: the key of the card and of its address. */
    key: string;
    /** Hebrew: the short name. */
    name: string;
    /** Hebrew: one line on what must hold. */
    checks: string;
    /** The exact question the judge is asked, in English. */
    question: string;
  }[];
}

/** One tool of the planner, as the tools tab shows it (openspec `admin-agent-type-page`, "A tool card shows what the tool is"). */
export interface AgentTypeTool {
  /** The name of the tool as the request of this agent type writes it: the key of its card and of its address. */
  name: string;
  /** The shared name of the tool, when the agent type offers it under another name: what the code and the code checks call it. Null when the two are the same. */
  sharedName: string | null;
  /** Hebrew: one line on what the tool does. Never sent to a model. */
  does: string;
  /** The description as the model receives it. */
  description: string;
  /** The parameters as the model receives them (JSON schema). */
  parameters: Record<string, unknown>;
  /** An accepted call ends the run. */
  terminal: boolean;
  /** The code checks of the planner that apply to this tool, in the order of the code checks tab. */
  checks: { id: string; name: string }[];
  /** The ids of the places of the instructions that name the tool, in send order; each is an address on the prompt tab. */
  places: string[];
}

/** The tools of one agent type (GET /admin/agent-types/:agentType/tools), in the order the request carries them. */
export interface AgentTypeTools {
  agentType: string;
  tools: AgentTypeTool[];
}

/** One WhatsApp form of an agent type's questions (GET /admin/agent-types/:agentType/question-forms, openspec `whatsapp-question-forms`). */
export interface QuestionForm {
  formKey: string;
  /** The questions that open this form. */
  questions: string[];
  options: string[];
  /** The definition to paste in WhatsApp Manager. */
  definition: string;
  /** Per WhatsApp Business Account in use: its owner (null = the platform's), the registered form id, and whether that form still offers these options. */
  accounts: { wabaId: string; owner: string | null; flowId: string | null; upToDate: boolean }[];
}

/** The LLM spend cap (GET/PUT /admin/llm-budget): daily USD ceilings (0 = unlimited) and today's priced spend. */
export interface LlmBudgetState {
  platformDailyUsd: number;
  instanceDailyUsd: number;
  spentTodayUsd: number;
}

/** The waits of the conversation, in seconds (openspec `admin-timing-settings`); each is the admin-saved value or the server default. */
export interface MessageTimingState {
  quietSeconds: number;
  maxWaitSeconds: number;
  afterSendDelaySeconds: number;
}

/**
 * The admin's repair of rows that have a file attached and were never checked
 * (openspec `tied-rows-repair`): the last or running run, and how many rows of
 * how many clients a press would check now.
 */
export interface TiedRowsRepairRun {
  status: 'running' | 'done' | 'stopped';
  startedAt: string;
  startedBy: { id: string; name: string };
  finishedAt: string | null;
  /** Rows the run set out to check, and how many it has handled so far. */
  total: number;
  handled: number;
  /** Clients with at least one checked row. */
  clients: number;
  approved: number;
  /** Rejected: the row is "required" again with its reasons. */
  reopened: number;
  /** Handed to the accountant by the check itself. */
  stalled: number;
  failed: number;
  skipped: number;
  stopReason: 'provider_held' | 'kill_switch' | 'interrupted' | 'error' | null;
}

export interface TiedRowsRepairState {
  state: TiedRowsRepairRun | null;
  candidates: { rows: number; clients: number };
}

export interface GeminiModelState {
  model: string;
  /** True when set by an admin; false while running on the server's env default. */
  isCustom: boolean;
  updatedAt: string | null;
  options: string[];
}

/** The models of one agent type (GET /admin/agent-types/:agentType/models, openspec `agent-type-model-settings`). */
export interface AgentTypeModelsState {
  agentType: string;
  /** The platform-wide model: what a stage with no pick runs on. */
  defaultModel: string;
  /** The stages this agent type runs. model null = follows the platform-wide model; backup null = none. */
  stages: { purpose: LlmCallPurpose; model: string | null; backup: string | null }[];
  options: string[];
  /** The Anthropic prompt-cache lifetime of this agent type. */
  cacheTtl: CacheTtl;
  /** Whether the deployment can call Anthropic; the lifetime picker shows only then. */
  anthropicAvailable: boolean;
}

/** A Twilio-owned (billed) number not assigned to any agent instance here. */
export interface OrphanedWaNumber {
  phoneNumber: string;
  friendlyName: string;
  dateCreated: string;
  /** Its Twilio name records an agent of another environment (prod/sandbox/dev share the account): never selectable here. */
  claimedElsewhere: boolean;
  owner: { agentType: string; instanceId: string } | null;
}

/** One number on the admin Twilio tab (openspec `admin-twilio-numbers`). */
export interface TwilioNumber {
  phoneNumber: string;
  friendlyName: string | null;
  /** When the account bought it; null for a number the account does not own. */
  dateCreated: string | null;
  /** False for a number assigned here by hand that the Twilio account does not own. */
  onTwilioAccount: boolean;
  status: 'in_use_here' | 'available' | 'other_environment';
  /** The agent that uses it here, with its accountant's shown name; null unless in use here. */
  assignment: { agentInstanceId: string; agentType: string; accountantEmail: string; accountantName: string } | null;
}

/** The admin level of a person: none, limited admin (a full admin made him an admin; he holds zero or more permissions), full admin (openspec `granular-permissions`, `explicit-admin-mark`). */
export type AdminLevel = 'none' | 'limited' | 'full';

/** The kinds the permissions screen filters by: it lists admins only (openspec `explicit-admin-mark`). */
export type PersonKind = 'full' | 'limited';

/** One permission of the server's list, as the person page shows it. */
export interface PermissionRow {
  key: string;
  group: 'screen' | 'view_as' | 'see' | 'data' | 'workspace' | 'action';
  /** The card of the person page the row is shown in. */
  section: string;
  /** The rows this row needs: all of them. */
  requires: string[];
  /** The rows this row needs: at least one of them. */
  requiresAny?: string[];
  nameHe: string;
  doesHe: string;
}

/** The list of permissions of the person page: the cards, the rows, and the rows of the shortcut "sees everything, changes nothing". */
export interface PermissionCatalog {
  sections: { id: string; titleHe: string }[];
  permissions: PermissionRow[];
  preset: string[];
}

/**
 * The access a full admin chooses for a person: not an admin (then no full
 * level and no row), an admin with a set of rows that can be empty, or the
 * full level.
 */
export interface ChosenAccess {
  admin: boolean;
  fullAdmin: boolean;
  permissions: string[];
}

/** One person of the permissions screen, with every kind of access he holds. */
export interface Person {
  /** The users id, or `staff:<email>` for a staff address that never signed in. */
  key: string;
  userId: string | null;
  email: string;
  name: string | null;
  hebrewName: string | null;
  signedIn: boolean;
  adminLevel: AdminLevel;
  /** The rows a limited admin holds, in the order of the list. Empty for anyone else. */
  permissions: string[];
  /** Activated accountant. */
  accountant: boolean;
  agents: { agentType: string; enabled: boolean }[];
  /** The accountant whose staff list holds this address. */
  staffOf: { userId: string; email: string; name: string | null } | null;
  createdAt: string | null;
}

export interface WhitelistEntry {
  email: string;
  name: string | null;
  hebrewName: string | null;
  signedUp: boolean;
  createdAt: string;
}

/** Legacy account mailbox (read-only) — instances that predate admin-assigned addresses still send from it. */
export interface MailboxStatus {
  claimed: boolean;
  emailAddress: string | null;
  localPart: string | null;
  domain: string;
}

export interface WaSenderStatus {
  assigned: boolean;
  phoneNumber: string | null;
}

/** The accountant's own WhatsApp Business Account (Settings → Integrations). */
export interface WaBusinessStatus {
  connected: boolean;
  wabaId: string | null;
  source: 'embedded_signup' | 'manual' | null;
  connectedAt: string | null;
  /** Meta Embedded Signup popup config; { configured: false } means manual entry only. */
  embeddedSignup: { configured: true; appId: string; configId: string } | { configured: false };
}

/** Admin view: the assigned number's live WhatsApp registration state on Twilio. */
export interface AdminWaSenderStatus {
  phoneNumber: string;
  /** ONLINE | CREATING | OFFLINE | UNREGISTERED (no sender on Twilio) | UNKNOWN (Twilio not configured). */
  senderStatus: string;
  /** Meta's explanation while OFFLINE (e.g. WABA number limit); empty otherwise. */
  offlineReasons: { code: string; message: string }[];
}

/** This agent's admin-assigned sender address (null until an admin assigns one). */
export interface EmailSenderStatus {
  assigned: boolean;
  emailAddress: string | null;
}

/** The signed-in accountant's monday OAuth connection (server-side API token). */
export interface MondayConnection {
  /** False until MONDAY_CLIENT_ID/SECRET are set server-side. */
  configured: boolean;
  connected: boolean;
  scopes: string | null;
  /** Requested scopes the stored token lacks; non-empty → "update permissions" notice. */
  missingScopes: string[];
  /** The app's fixed install page on monday (step 1 of the notice); null when no client id. */
  installUrl: string | null;
}

/** The signed-in accountant's Google OAuth connection (drive.file — Sheets/Docs knowledge sources). */
export interface GoogleConnection {
  /** False until GOOGLE_OAUTH_CLIENT_ID/SECRET are set server-side. */
  configured: boolean;
  connected: boolean;
  scopes: string | null;
}

/** What the Google Picker popup needs: a fresh access token + the (public) API key and app id. */
export interface GooglePickerConfig {
  accessToken: string;
  apiKey: string;
  appId: string | null;
}

/** Tabs + header columns of one picked spreadsheet (the phone/name mapping UI). */
export interface SpreadsheetMeta {
  title: string;
  sheets: { title: string; headers: string[] }[];
}

/** Client-import sources config (doc collector; agent_instances.settings). */
export interface ClientSourcesConfig {
  boards: {
    boardId: string;
    /** Row key of email-keyed agents; WhatsApp-only agents key by phoneColumnId instead. */
    emailColumnId?: string;
    nameColumnId?: string;
    phoneColumnId?: string;
    idNumberColumnId?: string;
    taxUserCodeColumnId?: string;
    documentsColumnId?: string;
    /** Status column mirroring the client dot's color (documents status). */
    documentsStatusColumnId?: string;
    /** Declaration of capital: connect-boards link to the client's CRM item. */
    crmLinkColumnId?: string;
    /** Declaration of capital: connect-boards link to the submitted questionnaire item. */
    formLinkColumnId?: string;
    /** Declaration of capital: the tax-office file number column. */
    fileNumberColumnId?: string;
    /** Declaration of capital: the declaration-year column. */
    yearColumnId?: string;
    /** Declaration of capital: the people column naming the client's tax advisor. */
    taxAdvisorColumnId?: string;
    boardName?: string;
    /** Set when the source is added; the server clears it after a clean import scan. */
    pendingImport?: boolean;
  }[];
  sheets: {
    spreadsheetId: string;
    spreadsheetName?: string;
    sheetTitle: string;
    /** Row key of email-keyed agents; WhatsApp-only agents key by phoneColumn instead. */
    emailColumn?: string;
    nameColumn?: string;
    phoneColumn?: string;
    idNumberColumn?: string;
    taxUserCodeColumn?: string;
    documentsColumn?: string;
    /** Set when the source is added; the server clears it after a clean import scan. */
    pendingImport?: boolean;
  }[];
}

/** Outcome of one client-import run (POST /client-sources/scan). */
export interface ClientImportScanResult {
  enrolled: number;
  skipped: number;
  failedSources: string[];
  notReady: 'no_sources' | 'no_mailbox' | 'no_documents' | 'no_wa_sender' | 'no_phone_column' | null;
}

/** Narrows an "import now" scan to one configured source; omit to scan everything. */
export type ClientImportSourceRef = { boardId: string } | { spreadsheetId: string; sheetTitle: string };

export interface MondayDocMeta {
  id: string;
  name: string;
}

export interface MondayBoardMeta {
  id: string;
  name: string;
  columns: { id: string; title: string; type: string }[];
}

/** One enabled agent of the signed-in accountant (GET /agents). */
export interface AgentInstance {
  id: string;
  agentType: string;
  name: string;
  enabled: boolean;
  /** Admin listing only: how many clients the agent holds (test clients left out). */
  clientCount?: number;
  /** Only populated by the admin listing (GET /admin/accountants/:userId/agents). */
  waPhoneNumber?: string | null;
  /** Admin listing only: the WhatsApp display name submitted when the platform bought the number; null for a hand-assigned one. */
  waDisplayName?: string | null;
  /** Admin listing only: the agent's sender address, null until an admin assigns one. */
  emailAddress?: string | null;
  /** Admin listing only: derived default for the address input (null: no mailbox claimed / type doesn't email). */
  suggestedEmailLocalPart?: string | null;
  /** Admin listing only: false for agent types that never email clients (no address to manage). */
  emailCapable?: boolean;
  /** Admin listing only: true for agent types whose work is scoped to one tax year. */
  taxYearCapable?: boolean;
  /** Admin listing only: the configured tax year, null until an admin sets one (code falls back to the last concluded year). */
  taxYear?: number | null;
  /** Admin listing only: true when the agent type starts a collection window at first contact. */
  collectionWindowCapable?: boolean;
  /** Admin listing only: days the agent chases a client after its first delivered message (default 14). */
  collectionWindowDays?: number;
  /** Admin listing only: true for manual-kickoff agent types (the first-message approval setting applies). */
  firstMessageApprovalCapable?: boolean;
  /** Admin listing only: on = new clients enroll paused with a held first message; off = they start right away. */
  firstMessageApproval?: boolean;
  /** Admin listing only: pilot supervision — outbound messages need admin approval (declaration_of_capital). */
  reviewMode?: boolean;
  /** Admin listing only: the hidden admin emergency brake (declaration_of_capital). */
  adminPaused?: boolean;
  /** Admin listing only: the agent's own uploaded icon, null when it falls back to the app logo / default. */
  logoUrl?: string | null;
  /** Admin listing only: the picture the WhatsApp sender actually shows and which level it comes from. */
  effectivePicture?: EffectivePicture;
}

/** One of the three picture levels: the agent's own icon, the admin-uploaded app logo, the built-in default. */
export interface EffectivePicture {
  url: string;
  level: 'agent' | 'app' | 'default';
}

/** GET/PUT/DELETE /admin/app-logo. */
export interface AppLogoState {
  /** The uploaded app logo, null = the built-in default. */
  logoUrl: string | null;
  defaultLogoUrl: string;
  /** Present after an upload/removal: senders without an own icon that took the new picture / failed. */
  sendersUpdated?: number;
  sendersFailed?: number;
}

/** PUT/DELETE /admin/agents/:id/logo. */
export interface AgentLogoState {
  logoUrl: string | null;
  effectivePicture: EffectivePicture;
  /** null = the agent has no WhatsApp number; false = saved, but Twilio refused the profile update. */
  waProfileUpdated: boolean | null;
}

/** One draft awaiting admin approval (GET /admin/review/messages). */
export interface ReviewMessage {
  id: string;
  clientId: string;
  clientName: string;
  clientAdminPaused: boolean;
  agentInstanceId: string | null;
  agentType: string | null;
  instanceName: string | null;
  accountantEmail: string | null;
  accountantName: string | null;
  channel: 'email' | 'whatsapp';
  isTemplate: boolean;
  body: string;
  reasoning: string | null;
  createdAt: string;
  heldAt: string | null;
  scheduledFor: string | null;
  /** The send time passed unapproved — approval now sends immediately. */
  pastDue: boolean;
}

/** Per-type email facts for the admin agent page — covers types with no instance yet. */
export interface AgentTypeEmailInfo {
  emailCapable: boolean;
  suggestedEmailLocalPart: string | null;
  taxYearCapable: boolean;
}

/** What the admin's advisor re-read reports: one count per outcome, per client of the agent. */
export interface TaxAdvisorBackfillResult {
  updated: number;
  cleared: number;
  unchanged: number;
  skipped: number;
  failed: number;
}

/** The body of the admin's test-client form (declaration of capital): the identity the monday kickoff would read. */
export interface TestClientInput {
  name: string;
  phone: string;
  taxYear: number;
  idNumber?: string | null;
  fileNumber?: string | null;
  maritalStatus?: 'married' | 'not_married' | null;
  spouseName?: string | null;
  spouseIdNumber?: string | null;
  formAnswers?: { question: string; answer: string }[];
}

/** The agent-workspace endpoints of one agent instance, rooted at `/agents/<id>`. */
function makeWorkspaceApi(prefix: string) {
  return {
    dashboard: (opts?: RequestOpts) => request<DashboardSummary>(`${prefix}/dashboard`, undefined, opts),
    listClients: (opts?: RequestOpts) => request<{ clients: Client[] }>(`${prefix}/clients`, undefined, opts),
    /** The instance's deleted clients — an admin viewing as only (403 otherwise). */
    listDeletedClients: (opts?: RequestOpts) =>
      request<{ clients: Client[] }>(`${prefix}/clients?deleted=1`, undefined, opts),
    createClient: (args: {
      name: string;
      email: string;
      /** Optional; any usable number turns the WhatsApp channel on by default. */
      phone?: string | null;
      documents: { name: string; description?: string | null }[];
      /** Optional collection deadline ("YYYY-MM-DD"); the agent paces follow-ups toward it. */
      dueDate?: string | null;
    }) => request<{ client: Client }>(`${prefix}/clients`, { method: 'POST', body: JSON.stringify(args) }),
    /** The admin's hand-filled test client (openspec `admin-test-client`) — an admin viewing as only (403 otherwise). */
    createTestClient: (args: TestClientInput) =>
      request<{ client: Client }>(`${prefix}/clients/test`, { method: 'POST', body: JSON.stringify(args) }),
    /** Re-reads the advisor cell of every remembered monday row (openspec `client-tax-advisor`) — an admin viewing as only (403 otherwise, 409 without a monday connection). */
    backfillTaxAdvisors: () =>
      request<TaxAdvisorBackfillResult>(`${prefix}/clients/tax-advisor-backfill`, { method: 'POST' }),
    getClient: (id: string, opts?: RequestOpts) =>
      request<{ client: Client; nextScheduled: NextScheduled | null; planWaitUntil?: string | null; documents: ClientDocument[]; teamQuestions?: TeamQuestion[] }>(
        `${prefix}/clients/${id}`,
        undefined,
        opts,
      ),
    /** The agent's intake questions with the client's answers (openspec `client-answers-tab`); 404 for an agent without questions. */
    getClientAnswers: (clientId: string) => request<{ answers: ClientAnswer[]; questionnaire: QuestionnaireState }>(`${prefix}/clients/${clientId}/answers`),
    /** The same answers as a PDF file (openspec `questionnaire-pdf`). */
    answersPdfUrl: (clientId: string) => tokenizedUrl(`${prefix}/clients/${clientId}/answers.pdf`),
    updateDocument: (
      clientId: string,
      docId: string,
      patch: Partial<Pick<ClientDocument, 'name' | 'description' | 'status'>>,
    ) =>
      request<{ document: ClientDocument }>(`${prefix}/clients/${clientId}/documents/${docId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    deleteDocument: (clientId: string, docId: string) =>
      request<{ ok: true }>(`${prefix}/clients/${clientId}/documents/${docId}`, { method: 'DELETE' }),
    updateClient: (id: string, patch: Partial<Pick<Client, 'name' | 'occupation' | 'phone' | 'company' | 'notes'>>) =>
      request<{ client: Client }>(`${prefix}/clients/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    deleteClient: (id: string) => request<{ ok: true }>(`${prefix}/clients/${id}`, { method: 'DELETE' }),
    setWhatsApp: (id: string, args: { enabled: boolean; phone?: string }) =>
      request<{ client: Client }>(`${prefix}/clients/${id}/whatsapp`, { method: 'PUT', body: JSON.stringify(args) }),
    waSenderStatus: () => request<WaSenderStatus>(`${prefix}/wa-sender`),
    emailSender: () => request<EmailSenderStatus>(`${prefix}/email-sender`),
    listMessages: (clientId: string, opts?: RequestOpts) =>
      request<{ messages: Message[] }>(`${prefix}/clients/${clientId}/messages`, undefined, opts),
    sendScheduledNow: (clientId: string) =>
      request<{ ok: true }>(`${prefix}/clients/${clientId}/send-now`, { method: 'POST' }),
    setPaused: (clientId: string, paused: boolean) =>
      request<{ client: Client }>(`${prefix}/clients/${clientId}/pause`, { method: 'PUT', body: JSON.stringify({ paused }) }),
    /** Sets or clears the collection due date; editing it un-stops an overdue-stopped client. */
    setDueDate: (clientId: string, dueDate: string | null) =>
      request<{ client: Client }>(`${prefix}/clients/${clientId}/due-date`, {
        method: 'PUT',
        body: JSON.stringify({ dueDate }),
      }),
    retryDraft: (clientId: string) => request<{ ok: true }>(`${prefix}/clients/${clientId}/redraft`, { method: 'POST' }),
    /** Closes a question the agent asked the team (openspec `team-questions`): an answer to relay, or "I answered the client myself" with an optional note. */
    closeTeamQuestion: (clientId: string, questionId: string, how: 'answered' | 'handled_outside', text: string) =>
      request<{ question: TeamQuestion }>(`${prefix}/clients/${clientId}/team-questions/${questionId}/close`, {
        method: 'POST',
        body: JSON.stringify({ how, text }),
      }),
    /** Re-fires a scheduled send whose attempt failed, keeping the same draft. */
    retrySend: (clientId: string) => request<{ ok: true }>(`${prefix}/clients/${clientId}/retry-send`, { method: 'POST' }),
    listFiles: (clientId: string, opts?: RequestOpts) =>
      request<{ files: ClientFile[] }>(`${prefix}/clients/${clientId}/files`, undefined, opts),
    /** Async because the monday transport appends a freshly fetched ?sessionToken=. */
    fileDownloadUrl: (clientId: string, fileId: string) =>
      tokenizedUrl(`${prefix}/clients/${clientId}/files/${fileId}/download`),
    /** One zip with all of the client's files (the "download all" button). */
    filesZipUrl: (clientId: string) => tokenizedUrl(`${prefix}/clients/${clientId}/files.zip`),
    /** Inline-disposition variant for the in-app viewer modal (iframe/img src). */
    fileViewUrl: (clientId: string, fileId: string) =>
      tokenizedUrl(`${prefix}/clients/${clientId}/files/${fileId}/view`),
    eventsUrl: (clientId: string) => tokenizedUrl(`${prefix}/clients/${clientId}/events`),
    /** SSE ticks when this instance's client roster changes — the sidebar refetches the list. */
    clientsEventsUrl: () => tokenizedUrl(`${prefix}/events`),
    // Client-import sources.
    sourcesGetSettings: () =>
      request<{
        settings: ClientSourcesConfig;
        mondayConnected: boolean;
        googleConnected: boolean;
        /** Manual-kickoff agents only: the monday webhook URL that starts a board row's conversation. */
        kickoffWebhookUrl?: string;
      }>(`${prefix}/client-sources/settings`),
    sourcesSaveSettings: (settings: ClientSourcesConfig) =>
      request<{ settings: ClientSourcesConfig }>(`${prefix}/client-sources/settings`, {
        method: 'PUT',
        body: JSON.stringify(settings),
      }),
    sourcesListMondayBoards: () => request<{ boards: MondayBoardMeta[] }>(`${prefix}/client-sources/monday/boards`),
    sourcesSpreadsheetMeta: (spreadsheetId: string) =>
      request<{ meta: SpreadsheetMeta }>(
        `${prefix}/client-sources/google/spreadsheets/${encodeURIComponent(spreadsheetId)}/meta`,
      ),
    sourcesScanNow: (source?: ClientImportSourceRef) =>
      request<ClientImportScanResult>(`${prefix}/client-sources/scan`, {
        method: 'POST',
        body: JSON.stringify(source ? { source } : {}),
      }),
  };
}

export type WorkspaceApi = ReturnType<typeof makeWorkspaceApi>;

/** The workspace API scoped to one agent instance (/agents/:agentId/...). */
export function agentApi(agentId: string): WorkspaceApi {
  return makeWorkspaceApi(`/agents/${agentId}`);
}

/** One employee on the accountant's staff list (openspec `accountant-employee-access`). */
export interface StaffEntry {
  id: string;
  email: string;
  /** Whether that person has signed in with Google at least once. */
  signedIn: boolean;
  createdAt: string;
}

/** Why an address could not be added to the staff list (POST /staff 409 codes). */
export type StaffAddRefusal = 'own_email' | 'admin_email' | 'accountant_email' | 'other_accountants_staff' | 'duplicate';

export const api = {
  me: () => request<Me>('/me'),
  listStaff: () => request<{ staff: StaffEntry[] }>('/staff'),
  addStaff: (email: string) =>
    request<{ entry: StaffEntry }>('/staff', { method: 'POST', body: JSON.stringify({ email }) }),
  removeStaff: (id: string) => request<{ ok: true }>(`/staff/${id}`, { method: 'DELETE' }),
  logout: () => request<{ ok: true }>('/logout', { method: 'POST' }),
  listAgents: () => request<{ agents: AgentInstance[] }>('/agents'),
  mailboxStatus: () => request<MailboxStatus>('/mailbox'),
  mondayConnection: () => request<MondayConnection>('/monday-connection'),
  mondayConnectUrl: () => request<{ url: string }>('/monday-connection/url'),
  mondayDisconnect: () => request<{ ok: true }>('/monday-connection', { method: 'DELETE' }),
  waBusiness: () => request<WaBusinessStatus>('/wa-business'),
  waBusinessConnect: (wabaId: string, source: 'embedded_signup' | 'manual') =>
    request<{ connected: true; wabaId: string }>('/wa-business', {
      method: 'POST',
      body: JSON.stringify({ wabaId, source }),
    }),
  waBusinessDisconnect: () => request<{ ok: true }>('/wa-business', { method: 'DELETE' }),
  googleConnection: () => request<GoogleConnection>('/google-connection'),
  googleConnectUrl: () => request<{ url: string }>('/google-connection/url'),
  googleDisconnect: () => request<{ ok: true }>('/google-connection', { method: 'DELETE' }),
  googlePickerConfig: () => request<GooglePickerConfig>('/google-connection/picker'),
  adminListAccountants: () => request<{ accountants: Accountant[] }>('/admin/accountants'),
  adminGetVersionCost: (filters: { agentInstanceId?: string; clients?: 'all' | 'live' | 'test' }) => {
    const qs = new URLSearchParams();
    if (filters.agentInstanceId && filters.agentInstanceId !== 'all') qs.set('agentInstanceId', filters.agentInstanceId);
    if (filters.clients && filters.clients !== 'all') qs.set('clients', filters.clients);
    const q = qs.toString();
    return request<VersionCostReply>(`/admin/version-cost${q ? `?${q}` : ''}`);
  },
  adminGetLlmFallbacks: (days: FallbackDays) => request<FallbacksReply>(`/admin/llm-fallbacks${days ? `?days=${days}` : ''}`),
  // The dashboards the admins push (openspec `admin-dashboards`).
  adminListDashboards: () => request<{ dashboards: DashboardCard[] }>('/admin/dashboards'),
  adminGetDashboard: (id: string) => request<{ dashboard: DashboardCard }>(`/admin/dashboards/${encodeURIComponent(id)}`),
  adminDeleteDashboard: (id: string) => request<{ ok: true }>(`/admin/dashboards/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  /** The wrapper page the screen of a dashboard puts in its frame; the wrapper holds the sandboxed page of the dashboard. */
  adminDashboardFrameUrl: (id: string) => `${transport.basePath}/admin/dashboards/${encodeURIComponent(id)}/frame`,
  /**
   * One read of a data page for analysis for the dashboard on the screen
   * (dashboardBridge.ts builds the address). A refusal of the server is an
   * answer here, not an error: the dashboard gets its code.
   */
  adminReadDataPageForDashboard: async (address: string): Promise<{ status: number; body: unknown }> => {
    try {
      return { status: 200, body: await request<unknown>(address) };
    } catch (err) {
      if (err instanceof ApiError) return { status: err.status, body: err.data ?? { code: err.code } };
      throw err;
    }
  },
  adminSiteAccess: () => request<SiteAccessReply>('/admin/site-access'),
  /** Sets one site's outbound route; applies from its next login. Refused (400) for "proxy" when the site has no proxy. */
  adminSetSiteRoute: (provider: string, route: FetchRoute) =>
    request<{ routes: SiteRoute[] }>(`/admin/site-access/routes/${encodeURIComponent(provider)}`, {
      method: 'PUT',
      body: JSON.stringify({ route }),
    }),
  /** A website fetch's step evidence (404 for an unknown session; empty steps when none was kept). */
  adminFetchEvidence: (sessionId: string) => request<FetchEvidenceReply>(`/admin/document-fetch/${sessionId}/evidence`),
  /** Same-origin URLs of one evidence file (admin pages never run inside monday, so no ?sessionToken=). */
  adminFetchEvidenceUrl: (sessionId: string, seq: number, part: 'screenshot' | 'html' | 'mhtml' | 'record', as: 'view' | 'download') =>
    `${transport.basePath}/admin/document-fetch/${sessionId}/evidence/${seq}/${part}?as=${as}`,
  adminLlmUsageDaily: (days: number) =>
    request<{ since: string; rows: LlmDailyUsage[] }>(`/admin/llm-usage/daily?days=${days}`),
  adminAuditEvents: (days: number) => request<{ events: AuditEvent[] }>(`/admin/audit-events?days=${days}`),
  adminListAlerts: () => request<{ alerts: AnomalyAlert[]; openCount: number }>('/admin/alerts'),
  adminAckAlert: (id: string) => request<{ alert: AnomalyAlert }>(`/admin/alerts/${id}/ack`, { method: 'POST' }),
  adminListAccountantAgents: (userId: string) =>
    request<{
      agents: AgentInstance[];
      availableTypes: string[];
      emailInfoByType: Record<string, AgentTypeEmailInfo>;
      emailDomain: string;
      defaultTaxYear: number;
    }>(`/admin/accountants/${userId}/agents`),
  adminSetAgentEmail: (agentInstanceId: string, localPart: string) =>
    request<{ emailAddress: string }>('/admin/agent-emails', {
      method: 'POST',
      body: JSON.stringify({ agentInstanceId, localPart }),
    }),
  adminSetAgentTaxYear: (agentInstanceId: string, taxYear: number) =>
    request<{ taxYear: number }>('/admin/agent-tax-year', {
      method: 'POST',
      body: JSON.stringify({ agentInstanceId, taxYear }),
    }),
  adminSetAgentCollectionWindow: (agentInstanceId: string, days: number) =>
    request<{ days: number }>('/admin/agent-collection-window', {
      method: 'POST',
      body: JSON.stringify({ agentInstanceId, days }),
    }),
  adminListReviewMessages: () => request<{ messages: ReviewMessage[] }>('/admin/review/messages'),
  adminReviewCount: () => request<{ pendingCount: number }>('/admin/review/count'),
  adminApproveReviewMessage: (messageId: string) =>
    request<{ ok: true; sentImmediately: boolean }>(`/admin/review/messages/${messageId}/approve`, { method: 'POST' }),
  adminRegenerateReviewMessage: (messageId: string) =>
    request<{ ok: true }>(`/admin/review/messages/${messageId}/regenerate`, { method: 'POST' }),
  adminSetAgentFirstMessageApproval: (agentInstanceId: string, on: boolean) =>
    request<{ on: boolean }>('/admin/agent-first-message-approval', {
      method: 'POST',
      body: JSON.stringify({ agentInstanceId, on }),
    }),
  adminSetAgentReviewMode: (agentInstanceId: string, reviewMode: boolean) =>
    request<{ reviewMode: boolean }>('/admin/agent-review-mode', {
      method: 'POST',
      body: JSON.stringify({ agentInstanceId, reviewMode }),
    }),
  adminSetAgentAdminPause: (agentInstanceId: string, paused: boolean) =>
    request<{ paused: boolean }>('/admin/agent-admin-pause', {
      method: 'POST',
      body: JSON.stringify({ agentInstanceId, paused }),
    }),
  adminSetClientAdminPause: (clientId: string, paused: boolean) =>
    request<{ paused: boolean }>(`/admin/clients/${clientId}/admin-pause`, {
      method: 'POST',
      body: JSON.stringify({ paused }),
    }),
  adminListInstanceClients: (agentInstanceId: string) =>
    request<{ clients: AdminClient[] }>(`/admin/agents/${agentInstanceId}/clients`),
  adminGetClientConversation: (clientId: string, opts?: RequestOpts) =>
    request<AdminConversation>(`/admin/clients/${clientId}/conversation`, undefined, opts),
  /** Every LLM call of one client, payloads excluded — the admin cost tab (openspec `admin-cost-tab`). */
  adminGetClientLlmCalls: (clientId: string, opts?: RequestOpts) =>
    request<{ calls: LlmCallSummary[] }>(`/admin/clients/${clientId}/llm-calls`, undefined, opts),
  /** What became of the instance's outbound drafts in a day range — the admin analytics tab (openspec `discarded-message-analytics`). */
  adminGetMessageAnalytics: (agentInstanceId: string, range: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (range.from) qs.set('from', range.from);
    if (range.to) qs.set('to', range.to);
    const q = qs.toString();
    return request<MessageAnalytics>(`/admin/agents/${agentInstanceId}/message-analytics${q ? `?${q}` : ''}`);
  },
  /** What the instance's LLM spend bought in settled checklist items — the admin documents tab (openspec `document-cost-analytics`). */
  adminGetDocumentCost: (agentInstanceId: string, filters: { clients: 'all' | 'live' | 'test'; completed: boolean }) => {
    const qs = new URLSearchParams({ clients: filters.clients, completed: filters.completed ? '1' : '0' });
    return request<DocumentCost>(`/admin/agents/${agentInstanceId}/document-cost?${qs.toString()}`);
  },
  /** The accountant and the agent of one client — the client link (#/clients/:id, openspec `client-links`). Behind `view_as.start`. */
  adminGetClientLink: (clientId: string) => request<ClientLink>(`/admin/clients/${clientId}/link`),
  /** One code step by id — the step link (#/steps/:id). */
  adminGetStep: (stepId: string) => request<{ step: AdminConversationStep }>(`/admin/audit-events/${stepId}`),
  /** The received file a step checked (404 when the step is not about a file, or the file is gone). */
  adminGetStepFile: (stepId: string) => request<{ file: StepFile }>(`/admin/audit-events/${stepId}/file`),
  /** Delivery status of an accountant-email step, read live from the mail provider (404 for any other step). */
  adminGetStepEmailStatus: (stepId: string) => request<StepEmailStatus>(`/admin/audit-events/${stepId}/email-status`),
  /** Plain same-origin URLs (cookie session): admin pages never run inside monday, so no ?sessionToken=. */
  adminStepFileViewUrl: (stepId: string) => `${transport.basePath}/admin/audit-events/${stepId}/file/view`,
  adminStepFileDownloadUrl: (stepId: string) => `${transport.basePath}/admin/audit-events/${stepId}/file/download`,
  adminListLlmCalls: (filters: LlmCallFilters) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== '') params.set(key, String(value));
    }
    const qs = params.toString();
    return request<{ calls: LlmCallSummary[]; nextBefore: string | null }>(`/admin/llm-calls${qs ? `?${qs}` : ''}`);
  },
  adminListLlmStages: () => request<{ stages: LlmStage[] }>('/admin/llm-stages'),
  adminGetAgentType: (agentType: string) => request<AgentTypeDetails>(`/admin/agent-types/${encodeURIComponent(agentType)}`),
  adminGetAgentTypeDocuments: (agentType: string) => request<AgentTypeDocuments>(`/admin/agent-types/${encodeURIComponent(agentType)}/documents`),
  adminGetAgentTypeStages: (agentType: string) => request<AgentTypeStages>(`/admin/agent-types/${encodeURIComponent(agentType)}/stages`),
  adminGetAgentTypeFunctions: (agentType: string) => request<AgentTypeFunctions>(`/admin/agent-types/${encodeURIComponent(agentType)}/functions`),
  adminGetAgentTypeChecks: (agentType: string) => request<AgentTypeChecks>(`/admin/agent-types/${encodeURIComponent(agentType)}/checks`),
  adminGetAgentTypeTools: (agentType: string) => request<AgentTypeTools>(`/admin/agent-types/${encodeURIComponent(agentType)}/tools`),
  adminGetAgentTypeJudge: (agentType: string) => request<AgentTypeJudge>(`/admin/agent-types/${encodeURIComponent(agentType)}/judge`),
  adminSetAgentTypeJudgeMode: (agentType: string, mode: JudgeMode) =>
    request<AgentTypeJudge>(`/admin/agent-types/${encodeURIComponent(agentType)}/judge`, { method: 'PUT', body: JSON.stringify({ mode }) }),
  adminGetLlmCall: (id: string) => request<{ call: LlmCallDetail }>(`/admin/llm-calls/${id}`),
  /** The raw request bodies of a planner call, loaded when the modal's raw-request section opens. */
  adminGetLlmCallPayload: (id: string) => request<LlmCallPayload>(`/admin/llm-calls/${id}/payload`),
  /** The model comparison screen (openspec `admin-model-comparison`): whether a call can be sent again, and on which models. */
  adminGetRerunOptions: (id: string) => request<RerunOptions>(`/admin/llm-calls/${id}/rerun-options`),
  /** Sends the stored request of one turn again with only the model changed; a paid call that can take minutes. Returns the saved run. */
  adminRerunLlmCall: (id: string, body: { model: string; turn: number }) =>
    request<{ run: LlmCallRerun }>(`/admin/llm-calls/${id}/rerun`, { method: 'POST', body: JSON.stringify(body) }),
  /** Every saved rerun of one call, all its turns, newest first. */
  adminListCallReruns: (id: string) => request<{ runs: LlmCallRerun[] }>(`/admin/llm-calls/${id}/reruns`),
  /** Takes a call out of the test set: deletes every saved rerun of it (all turns, all models) with their check results. The call itself stays. */
  adminRemoveCallFromTesting: (id: string) => request<{ deleted: number }>(`/admin/llm-calls/${id}/reruns`, { method: 'DELETE' }),
  /** The score of every model that gave an answer of the test set, with its counts per check. */
  adminListModelScores: () => request<{ version: number; models: ModelScoreCard[] }>('/admin/llm-call-checks/models'),
  /** The calls of the test set, each with its answers and their grades, the call with the newest run first, 50 per page. */
  adminListGradedCalls: (offset = 0) => request<{ calls: GradedCall[]; nextOffset: number | null }>(`/admin/llm-call-checks/calls?offset=${offset}`),
  /** The saved rule checks of the two answers of a turn: the original answer and one saved run. */
  adminGetComparisonChecks: (runId: string) => request<{ checks: ComparisonChecks }>(`/admin/llm-call-reruns/${runId}`),
  /** The rule checks of one model: its score and the counts per check. */
  adminGetModelChecks: (model: string) => request<ModelChecks>(`/admin/llm-call-checks/model?model=${encodeURIComponent(model)}`),
  /** The answers of one model that failed one check. */
  adminListFailedAnswers: (model: string, check: string) =>
    request<{ check: string; answers: FailedAnswer[] }>(`/admin/llm-call-checks/failed?model=${encodeURIComponent(model)}&check=${encodeURIComponent(check)}`),
  /** The admin's mark on one judge check of a saved result; `right: null` takes it back. */
  adminReviewAnswerCheck: (checksId: string, key: string, right: boolean | null) =>
    request<{ checks: AnswerChecks }>(`/admin/llm-call-checks/${checksId}/reviews/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify({ right }) }),
  /** The file an LLM call read, by call id — the call-keyed twins of the step file helpers above. */
  adminGetCallFile: (callId: string) => request<{ file: StepFile }>(`/admin/llm-calls/${callId}/file`),
  adminCallFileViewUrl: (callId: string) => `${transport.basePath}/admin/llm-calls/${callId}/file/view`,
  adminCallFileDownloadUrl: (callId: string) => `${transport.basePath}/admin/llm-calls/${callId}/file/download`,
  adminEnableAgent: (userId: string, agentType: string, emailLocalPart?: string, taxYear?: number) =>
    request<{ agent: AgentInstance }>(`/admin/accountants/${userId}/agents`, {
      method: 'POST',
      body: JSON.stringify({
        agentType,
        ...(emailLocalPart ? { emailLocalPart } : {}),
        ...(taxYear != null ? { taxYear } : {}),
      }),
    }),
  adminDisableAgent: (userId: string, agentType: string) =>
    request<{ ok: true }>(`/admin/accountants/${userId}/agents/${encodeURIComponent(agentType)}`, {
      method: 'DELETE',
    }),
  adminSetWaSender: (agentInstanceId: string, phoneNumber: string) =>
    request<{ sender: { agentInstanceId: string; phoneNumber: string } }>('/admin/wa-senders', {
      method: 'POST',
      body: JSON.stringify({ agentInstanceId, phoneNumber }),
    }),
  adminProvisionWaSender: (agentInstanceId: string, displayName: string) =>
    request<{ sender: { agentInstanceId: string; phoneNumber: string; displayName: string | null }; senderStatus: string }>(
      '/admin/wa-senders/provision',
      { method: 'POST', body: JSON.stringify({ agentInstanceId, displayName }) },
    ),
  /** The WhatsApp display name the buy step prefills ("<accountant name> by FiscalMind"). */
  adminGetWaDisplayNameDefault: (agentInstanceId: string) =>
    request<{ displayName: string }>(`/admin/wa-senders/${agentInstanceId}/display-name-default`),
  adminGetWaSenderStatus: (agentInstanceId: string) =>
    request<AdminWaSenderStatus>(`/admin/wa-senders/${agentInstanceId}/status`),
  adminDeleteWaSender: (agentInstanceId: string) =>
    request<{ ok: true }>(`/admin/wa-senders/${agentInstanceId}`, { method: 'DELETE' }),
  adminReleaseWaSender: (agentInstanceId: string) =>
    request<{ ok: true }>(`/admin/wa-senders/${agentInstanceId}/release`, { method: 'POST' }),
  adminListWaNumbers: () => request<{ numbers: TwilioNumber[] }>('/admin/wa-numbers'),
  adminListOrphanedWaNumbers: () => request<{ numbers: OrphanedWaNumber[] }>('/admin/wa-numbers/orphaned'),
  // Sender pictures: the file goes up as the raw body with its own MIME type
  // (the server checks the bytes, not the header).
  adminGetAppLogo: () => request<AppLogoState>('/admin/app-logo'),
  adminUploadAppLogo: (file: File) => uploadImage<AppLogoState>('/admin/app-logo', file),
  adminDeleteAppLogo: () => request<AppLogoState>('/admin/app-logo', { method: 'DELETE' }),
  adminUploadAgentLogo: (agentInstanceId: string, file: File) =>
    uploadImage<AgentLogoState>(`/admin/agents/${agentInstanceId}/logo`, file),
  adminDeleteAgentLogo: (agentInstanceId: string) =>
    request<AgentLogoState>(`/admin/agents/${agentInstanceId}/logo`, { method: 'DELETE' }),
  adminReleaseOrphanedWaNumber: (phoneNumber: string) =>
    request<{ ok: true }>('/admin/wa-numbers/release', { method: 'POST', body: JSON.stringify({ phoneNumber }) }),
  adminGetLlmBudget: () => request<LlmBudgetState>('/admin/llm-budget'),
  adminSetLlmBudget: (budget: { platformDailyUsd: number; instanceDailyUsd: number }) =>
    request<LlmBudgetState>('/admin/llm-budget', { method: 'PUT', body: JSON.stringify(budget) }),
  adminGetMessageTiming: () => request<MessageTimingState>('/admin/message-timing'),
  adminSetMessageTiming: (timing: MessageTimingState) =>
    request<MessageTimingState>('/admin/message-timing', { method: 'PUT', body: JSON.stringify(timing) }),
  adminGetTiedRowsRepair: () => request<TiedRowsRepairState>('/admin/tied-rows-repair'),
  /** Starts the repair; it runs in the background. 409 with a `code` when it may not start. */
  adminStartTiedRowsRepair: () => request<TiedRowsRepairState>('/admin/tied-rows-repair', { method: 'POST' }),
  adminGetModel: () => request<GeminiModelState>('/admin/model'),
  adminSetModel: (model: string) =>
    request<GeminiModelState>('/admin/model', { method: 'PUT', body: JSON.stringify({ model }) }),
  adminGetQuestionForms: (agentType: string) => request<{ forms: QuestionForm[] }>(`/admin/agent-types/${encodeURIComponent(agentType)}/question-forms`),
  /** Enters or changes the id of a form under one business account; null removes it. */
  adminSetQuestionForm: (agentType: string, formKey: string, wabaId: string, flowId: string | null) =>
    request<{ forms: QuestionForm[] }>(`/admin/agent-types/${encodeURIComponent(agentType)}/question-forms/${encodeURIComponent(formKey)}`, { method: 'PUT', body: JSON.stringify({ wabaId, flowId }) }),
  adminGetAgentTypeModels: (agentType: string) => request<AgentTypeModelsState>(`/admin/agent-types/${encodeURIComponent(agentType)}/models`),
  adminSetAgentTypePurposeModel: (agentType: string, purpose: LlmCallPurpose, model: string | null) =>
    request<AgentTypeModelsState>(`/admin/agent-types/${encodeURIComponent(agentType)}/models/purpose`, { method: 'PUT', body: JSON.stringify({ purpose, model }) }),
  adminSetAgentTypePurposeBackupModel: (agentType: string, purpose: LlmCallPurpose, model: string | null) =>
    request<AgentTypeModelsState>(`/admin/agent-types/${encodeURIComponent(agentType)}/models/purpose/backup`, { method: 'PUT', body: JSON.stringify({ purpose, model }) }),
  adminSetAgentTypeCacheTtl: (agentType: string, cacheTtl: CacheTtl) =>
    request<AgentTypeModelsState>(`/admin/agent-types/${encodeURIComponent(agentType)}/models/cache-ttl`, { method: 'PUT', body: JSON.stringify({ cacheTtl }) }),
  adminGetKillSwitch: () => request<KillSwitchState>('/admin/kill-switch'),
  adminGetLlmOutage: () => request<LlmOutageState>('/admin/llm-outage'),
  adminGetAnthropicKeys: (userId: string) => request<AnthropicKeysState>(`/admin/accountants/${encodeURIComponent(userId)}/anthropic-keys`),
  adminSaveAnthropicKey: (userId: string, slot: AnthropicKeySlot, apiKey: string) =>
    request<AnthropicKeysState>(`/admin/accountants/${encodeURIComponent(userId)}/anthropic-keys/${slot}`, { method: 'PUT', body: JSON.stringify({ apiKey }) }),
  adminRemoveAnthropicKey: (userId: string, slot: AnthropicKeySlot) =>
    request<AnthropicKeysState>(`/admin/accountants/${encodeURIComponent(userId)}/anthropic-keys/${slot}`, { method: 'DELETE' }),
  adminCheckAnthropicKey: (userId: string, slot: AnthropicKeySlot) =>
    request<AnthropicKeysState & { check: { ok: boolean; kind?: string | null; error?: string } }>(
      `/admin/accountants/${encodeURIComponent(userId)}/anthropic-keys/${slot}/check`,
      { method: 'POST' },
    ),
  adminProbeLlmOutage: () => request<LlmOutageState & { outcomes: OutageProbeOutcome[] }>('/admin/llm-outage/probe', { method: 'POST' }),
  adminSetKillSwitch: (on: boolean) =>
    request<KillSwitchState>('/admin/kill-switch', { method: 'PUT', body: JSON.stringify({ on }) }),
  adminListPeople: (params: { q?: string; kind?: PersonKind; offset?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params.q) query.set('q', params.q);
    if (params.kind) query.set('kind', params.kind);
    if (params.offset) query.set('offset', String(params.offset));
    if (params.limit) query.set('limit', String(params.limit));
    return request<{ people: Person[]; total: number }>(`/admin/people?${query.toString()}`);
  },
  /** One person by his id, with the rows he holds; null when there is no such person. */
  adminGetPerson: (userId: string) =>
    request<{ people: Person[]; total: number }>(`/admin/people?userId=${encodeURIComponent(userId)}`).then((r) => r.people[0] ?? null),
  adminPermissionCatalog: () => request<PermissionCatalog>('/admin/permissions/catalog'),
  adminSetPermissions: (userId: string, access: ChosenAccess) =>
    request<{ userId: string } & ChosenAccess>(`/admin/users/${encodeURIComponent(userId)}/permissions`, {
      method: 'PUT',
      body: JSON.stringify(access),
    }),
  /** Makes an admin of an address, new or known (also an activated accountant), with the chosen rows or the full level. */
  adminAddPerson: (person: { email: string; name?: string } & Omit<ChosenAccess, 'admin'>) =>
    request<{ userId: string; email: string } & ChosenAccess>('/admin/people', {
      method: 'POST',
      body: JSON.stringify(person),
    }),
  adminListWhitelist: () => request<{ entries: WhitelistEntry[] }>('/admin/whitelist'),
  adminAddToWhitelist: (email: string, name?: string, hebrewName?: string) =>
    request<{ entry: WhitelistEntry }>('/admin/whitelist', {
      method: 'POST',
      body: JSON.stringify({ email, ...(name ? { name } : {}), ...(hebrewName ? { hebrewName } : {}) }),
    }),
  adminSetHebrewName: (email: string, hebrewName: string | null) =>
    request<{ ok: true }>(`/admin/whitelist/${encodeURIComponent(email)}`, {
      method: 'PATCH',
      body: JSON.stringify({ hebrewName }),
    }),
  adminRemoveFromWhitelist: (email: string) =>
    request<{ ok: true }>(`/admin/whitelist/${encodeURIComponent(email)}`, { method: 'DELETE' }),
  adminDeleteAccountant: (userId: string) =>
    request<{ ok: true }>(`/admin/accountants/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
  impersonate: (userId: string) =>
    request<{ ok: true }>('/admin/impersonate', { method: 'POST', body: JSON.stringify({ userId }) }),
  stopImpersonating: () => request<{ ok: true }>('/admin/impersonate/stop', { method: 'POST' }),
};
