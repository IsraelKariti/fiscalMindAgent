import type { ReactNode } from 'react';
import type {
  Client,
  ClientDocument,
  ClientFile,
  Message,
  MessageChannel,
  NextScheduled,
  TeamQuestion,
  WorkspaceApi,
} from '../api';
import type { Messages } from '../i18n';
import type { TurnActivity } from '../components/turnActivity';

/** Everything a client tab needs, loaded and kept fresh by the generic ClientView. */
export interface ClientTabContext {
  api: WorkspaceApi;
  client: Client;
  messages: Message[];
  nextScheduled: NextScheduled | null;
  /** The client's required-documents checklist. */
  documents: ClientDocument[];
  /** Files received over the channels (channel-level, agent-agnostic). */
  files: ClientFile[];
  /** The agent's questions to the team, newest first (openspec `team-questions`). */
  teamQuestions: TeamQuestion[];
  /** Refetch everything ClientView loads. */
  load: () => Promise<void>;
  /** Notify the shell (sidebar list, dashboard) that the client changed. */
  onClientUpdated: () => Promise<void>;
  setClient: (client: Client) => void;
  /** What the agent is doing right now, as the timeline shows it (openspec `turn-activity-states`): processing / drafting / stuck / failed / held, or nothing. */
  activity: TurnActivity;
  /** Switch the client page to another tab (the waiting notice opens the questions tab). */
  showTab: (tabId: string) => void;
  /** Show the Conversation tab scrolled to this message, highlighted briefly (openspec `chat-stated-cost`). */
  focusMessage: (messageId: string) => void;
  /** The message the Conversation tab should scroll to on its next render; null when none is requested. */
  focusedMessageId: string | null;
  /** Show the Conversation tab scrolled to the place this file was created, highlighted briefly (openspec `file-origin-jump`). */
  focusFile: (fileId: string) => void;
  /** The file whose place of origin the Conversation tab should scroll to; null when none is requested. */
  focusedFileId: string | null;
  /** The Conversation tab reports that it handled (or could not find) the focused message or file. */
  clearFocusedMessage: () => void;
  /**
   * The client is soft-deleted (openspec `soft-delete-clients`): an admin
   * viewing as reads the record as it stands — tabs render no action control
   * (no reply, pause, resume, rename, WhatsApp, document or delete actions).
   */
  readOnly: boolean;
  /**
   * A staff viewer (openspec `staff-conversation-controls`): the conversation
   * tab keeps pause / resume / send now / retry / regenerate; rename, due date,
   * WhatsApp and document actions hide (the server refuses them anyway).
   */
  viewer: boolean;
  /**
   * An admin viewing the workspace as the accountant (openspec
   * `admin-questionnaire-tab`): the only session that sees `adminOnly` tabs.
   */
  admin: boolean;
}

/** Message keys whose value is a plain string (tab labels can't take arguments). */
export type MessageStringKey = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];

export interface ClientTab {
  id: string;
  labelKey: MessageStringKey;
  /**
   * The permission that shows the tab to a limited admin who views as the
   * accountant (openspec `granular-permissions`): without it the tab has no
   * button and is never rendered. Everyone else sees every tab.
   */
  permission: string;
  render: (ctx: ClientTabContext) => ReactNode;
  /** A count shown as a chip on the tab button (openspec `team-questions`); null or 0 = no chip. */
  badge?: (ctx: ClientTabContext) => number | null;
  /**
   * Shown only while an admin views the workspace as the accountant (openspec
   * `admin-questionnaire-tab`), with the admin-only marker; the accountant's
   * own session and a staff viewer never get the tab button.
   */
  adminOnly?: boolean;
}

/**
 * How one agent type renders in the workspace shell. The behavioral half of
 * an agent type lives server-side (src/agents/); this is only its UI shape.
 */
export interface AgentTypeUI {
  agentType: string;
  /** Type display name — instances carry their own (DB) name; this covers not-yet-enabled types. */
  nameKey: MessageStringKey;
  descriptionKey: MessageStringKey;
  icon: ReactNode;
  clientTabs: ClientTab[];
  /**
   * Optional agent-level settings panel, rendered as an extra section of the
   * workspace Settings view (inside WorkspaceApiProvider, so it may call
   * useWorkspaceApi() for agent-scoped requests).
   */
  settingsPanel?: () => ReactNode;
  /**
   * When set, the settingsPanel renders in its own tab of the Settings view
   * (labeled by this key) instead of inline below the general sections.
   */
  settingsPanelTabKey?: MessageStringKey;
  /**
   * The admin-only "test" tab of the Settings view (openspec
   * `admin-test-client`): a form that adds a hand-filled test client to the
   * accountant's agent. Rendered only while an admin views the workspace as
   * the accountant; `onCreated` opens the new client.
   */
  adminTestPanel?: (ctx: { onCreated: (client: Client) => void }) => ReactNode;
  /**
   * Clients come only from the configured import sources (monday boards /
   * Google Sheets) — the shell hides the manual add-client button and shows an
   * import-oriented empty state instead. Used by manual-kickoff agents
   * (declaration of capital), whose whole flow lives on the monday board.
   */
  importOnlyClients?: boolean;
  /**
   * The channels this agent type communicates over. Drives every
   * channel-conditional surface: single-channel agents get no channel filter
   * in the Timeline (pass this to its `channels` prop) and no per-message
   * channel badges, and agents without 'email' have no mailbox to show in
   * the workspace Settings view.
   */
  channels: readonly MessageChannel[];
}
