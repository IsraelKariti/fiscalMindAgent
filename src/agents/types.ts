import type { Router } from 'express';
import type { AgentInstanceRow, ClientRow, ClientFileRow, MessageChannel, PlanTrigger, UserRow, MessageRow } from '../db/types.js';

/**
 * How an agent type converses with clients:
 * - 'scheduled_follow_up': plan → draft → delayed send (collectors); inbound
 *   messages cancel the pending send and trigger a re-plan.
 * - 'immediate_reply': inbound → plan → send now (support agents).
 * - 'none': no client conversations (periodic/calculation agents).
 */
export type ConversationModel = 'scheduled_follow_up' | 'immediate_reply' | 'none';

/** Why this planning cycle runs, when it matters to the plan. */
export interface PlanHints {
  /**
   * The run follows a fetch-delivery verification batch (openspec
   * `verification-reply`): the FILE CONTENT VERIFICATION RESULTS section of the prompt
   * renders even when the batch is empty. A planner tie is answered with its
   * verdict in the same run, so no other run carries this.
   */
  afterVerification?: boolean;
  /**
   * The verdicts of the batch this run follows (openspec `verification-reply`).
   * The FILE CONTENT VERIFICATION RESULTS block reads the stored record of each
   * document; from this hint it takes only the outcomes that leave no record
   * ('skipped', 'error') — a rejected file is never "received" or "being checked".
   */
  verificationResults?: { documentId: string; fileId: string; outcome: 'approved' | 'reopened' | 'stalled' | 'skipped' | 'error' }[];
  /**
   * The client is paused and has never been contacted (openspec
   * `first-message-approval`): the drafted message is stored with its planned
   * time but no send is queued — the accountant's resume sends it.
   */
  hold?: boolean;
  /**
   * The last planner answer failed and this run retries it (openspec
   * `weekly-reminder`): the planner runs even when the conversation shows
   * nothing new, because what the failed run answered still waits.
   */
  retryAnswer?: boolean;
  /**
   * The accountant pressed "write now" on a waiting agent (openspec
   * `weekly-reminder`): a fixed reminder leaves at the next moment inside
   * working hours. Any other manual start keeps the reminder's time.
   */
  writeNow?: boolean;
  /**
   * What started this cycle and the cycle's id (openspec
   * `discarded-message-analytics`). Set by setFutureMessage on every run: the
   * draft the cycle schedules stores both, every LLM call of the cycle
   * records the id, so a draft's cost is the sum of its cycle's calls.
   */
  trigger?: PlanTrigger;
  planRunId?: string;
}

/** Everything a hook needs to act for one client of one agent instance. */
export interface AgentContext {
  /** NULL only for legacy CLI-era clients that predate agent_instances (no agent acts for them). */
  instance: AgentInstanceRow | null;
  client: ClientRow;
  accountant: UserRow | null;
  /** Set by setFutureMessage when the caller passed hints. */
  hints?: PlanHints;
}

/** A stored inbound message and/or newly ingested files, ready for the agent's reaction. */
export interface InboundEvent {
  channel: MessageChannel;
  /** The stored message row id; null when the row could not be (re)loaded. */
  messageRowId: string | null;
  /** False on duplicate provider redeliveries (the reaction then only matters if files were backfilled). */
  isNewMessage: boolean;
  newFileCount: number;
  /** How many files the message carried, stored or not. */
  mediaCount: number;
  /**
   * The id of the button or list row the client tapped (WhatsApp), null for a
   * typed message or an email. The message body then holds its text.
   */
  buttonPayload: string | null;
  /** The choices of a WhatsApp form the client sent (openspec `whatsapp-question-forms`), else null. */
  formReply: import('../webhook/interactiveReply.js').FormReply | null;
}

/**
 * One agent type, defined in code (src/agents/<type>/) and registered in
 * registry.ts. Which accountant has which type enabled lives in the
 * agent_instances table.
 */
export interface AgentTypeDefinition {
  /** Registry id, matches agent_instances.agent_type. */
  id: string;
  /**
   * The group of the type (openspec `agent-type-groups`): the work the agent
   * does for the office. The accountant sees the group name only; an
   * accountant has at most one turned-on type of a group.
   */
  group: string;
  conversationModel: ConversationModel;
  /**
   * Local-part suffix of this type's per-instance sender address
   * (<accountant-prefix>-<suffix>@AGENT_EMAIL_DOMAIN). Only agent types that
   * email clients set it. Lowercase letters/digits only, and no suffix may be
   * a trailing substring of another — derived addresses across types must
   * stay distinct while accountant prefixes are unique.
   */
  emailSuffix?: string;
  /**
   * The agent's work is scoped to one tax year (agent_instances.tax_year,
   * admin-set in the activation modal; unset = the last concluded year). The
   * agent must surface that year to clients and use it when fetching documents
   * from external sites that hold multiple years.
   */
  collectsTaxYear?: boolean;
  /**
   * The agent never contacts a client on its own initiative: imported clients
   * are created paused with no first draft, and outreach starts only on an
   * explicit accountant trigger — the monday kickoff webhook
   * (src/webhook/mondayKickoffRoute.ts) or the workspace resume toggle.
   */
  manualKickoff?: boolean;
  /**
   * WhatsApp is this agent's ONLY client channel: clients are keyed by phone
   * number (import sources map a phone column instead of an email column, the
   * kickoff webhook resolves rows by phone, email_address is a synthetic
   * placeholder), the planner may never choose the email channel, and no
   * sender mailbox is required. Requires a wa_senders number for the instance;
   * first contact outside the 24h window needs an approved template.
   */
  whatsappOnly?: boolean;
  /**
   * Fixed-catalog checklist seeding (declaration of capital): every new client
   * of this type starts with exactly these rows as 'unresolved' — the intake
   * interview resolves them — regardless of enrollment path. When set,
   * per-client imported checklists don't apply: the import source's documents
   * column is ignored and enrollment never blocks on it.
   */
  seedClientDocuments?(taxYear: number): { typeKey: string; name: string; description: string | null }[];
  /**
   * One planning step for one client — decide, act on goal state, and (for
   * conversational agents) schedule the next message. Runs inside
   * setFutureMessage's drafting-state wrapper (paused/complete guards, drafting
   * stamps, failure recording).
   */
  planNextAction(ctx: AgentContext): Promise<void>;
  /** Reaction to a stored inbound message, after attachment/media ingestion. */
  onInboundMessage(ctx: AgentContext, evt: InboundEvent): Promise<void>;
  /**
   * First contact: the agent's first message to the client was just delivered
   * (status 'sent', no delivered outbound before it). Runs inside the send
   * job's client lock, before the replan; a failure is logged, never fails
   * the send. Undefined = nothing to do at first contact.
   */
  onFirstContact?(ctx: AgentContext, sentAt: Date): Promise<void>;
  /**
   * Content analysis for a stored inbound file (owns setAnalysis + billing).
   * Undefined = the agent doesn't analyze files; rows are marked unsupported.
   */
  analyzeInboundFile?(ctx: AgentContext, file: ClientFileRow, body: Buffer): Promise<void>;
  /**
   * Recovery after a provider outage hold (openspec `llm-provider-outage`):
   * the safety check of a message that waited for it. Undefined = the agent
   * screens nothing.
   */
  rescreenInboundMessage?(ctx: AgentContext, row: MessageRow): Promise<void>;
  /**
   * Same recovery: verify the collected documents whose verification the
   * hold cut short. Undefined = the agent verifies nothing.
   */
  reverifyCollected?(ctx: AgentContext): Promise<void>;
  /**
   * Agent-type-specific API routes (e.g. the required-documents CRUD),
   * composed into the agent-scoped workspace router. Handlers see
   * req.agentInstance and must skip (next('router')) when it isn't their type.
   */
  buildRouter?(): Router;
}
