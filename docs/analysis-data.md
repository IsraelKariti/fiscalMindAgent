# Analysis data

The data pages for analysis give a person numbers without personal data
(openspec `analysis-data`). A person, or the AI assistant he uses, reads them
through his own signed-in browser and computes usage, cost and success rates
from them: per accountant, per agent, per client, per day, per LLM call, per
turn of a conversation.

A data page is a read-only admin route under `/api/admin/analysis-data/`. It
returns plain rows: ids, codes of fixed lists, yes/no values, dates, numbers
and costs. It never returns a name, a phone, an email address, an ID number,
the text of a message, a prompt, a model answer, a file name or a whole stored
JSON value.

## Who may read

There are four permissions, in the group `data` ("נתונים לניתוח" on the page of
a person, `#/permissions/<userId>`). Each one opens one subject:

- `data.usage` → `llm-calls`
- `data.clients` → `agents`, `clients`, `messages`
- `data.documents` → `documents`, `document-events`, `files`
- `data.downloads` → `website-downloads`

A data row needs no other row and opens no screen. A person who holds only
data rows sees the "no screen to open" page in the admin panel, and that is
right: his assistant reads the addresses, he opens no screen. A full admin
reads every page. The shortcut "sees everything, changes nothing" holds the
four rows (migration 118 gave them to the people who held the whole old set).

**The data is not anonymous.** No name is returned, but a client id with its
dates, its document types and its websites describes one person. A person with
only data rows cannot turn an id into a person. A person who also holds a row
that shows names (`screen.accountants`, `screen.llm_calls`, the "view as"
rows) can. Give the data rows together with such a row only to a person who
may know which client is which.

## How a page is read

- `GET /api/admin/analysis-data` — the list. It returns the pages the caller
  may read, each with its address, what one row is, its main date, its id
  filters, and every column with its kind and one English line. Open to every
  admin; a limited admin with no data row gets an empty list. An AI assistant
  reads this first: it is the only source of the page and column names.
- `GET /api/admin/analysis-data/<page>` — the rows of one page:
  `{ page, columns, rows, next }`.

Rows come oldest first, by the main date of the page. One reply holds at most
`limit` rows (default 1,000, maximum 5,000). When `next` is not null, send it
back unchanged as `after` to get the rows that follow; stop when `next` is
null. A reply that is exactly full has a `next` even when no row is left: the
reply after it is empty, with `next: null`.

Filters, each optional:

- `accountantId`, `agentInstanceId`, `clientId` — ids. The page `agents` has
  no `clientId` filter.
- `from`, `to` — a day (`2026-03-01`) or a moment with its time zone
  (`2026-03-01T08:00:00Z`). A day in `to` includes the whole day. They apply to
  the main date of the page. All dates are UTC.
- `limit`, `after` — the paging.

Refusals:

- `400 { code: 'bad_parameter', parameter, error }` — an unknown parameter, a
  bad value, or a filter the page does not have. No row is returned.
- `403 { code: 'no_permission' }` — the caller does not hold the row of the
  page. A person with no admin access gets `403 "Admin access required."`.
- `503 { code: 'too_slow' }` — the query ran longer than 20 seconds and was
  stopped. Ask again with narrower dates.

Every query runs in a read-only transaction with its own time limit
(`runReadOnly` in `src/api/analysisData/run.ts`), so a data page cannot change
a row and cannot hold the database busy.

## Known gaps

- `clients.goalCompletedAt` is the time of the latest `goal.completed` step of
  a client that is complete now. It is empty for a client an accountant
  completed by hand: that way stores no time.
- `document-events` returns the steps as they were stored. A step stored by an
  old version of the platform keeps its old action name, and a step whose
  target is not an id has an empty `documentId`.
- `llm-calls` rows and `document-events` rows stay after their client or their
  accountant is deleted; the rows of the other pages are deleted with him. A
  join to the page `clients` can find no client for such a row.
- Test clients (`isTest`) and deleted clients (`deletedAt`) are in every page.
  Only the page `clients` marks them, so a person without `data.clients`
  cannot leave them out.
- A code with no fixed list in the database (`model`, `provider`, `stage`,
  `appVersion`, a document type key, a website) is returned as stored when it
  has the shape of a code, and as `other` when it does not.

## The pages

Each column has a kind: `id`, `code` (a value of a fixed list), `code_list`,
`yes_no`, `date`, `number` or `money` (US dollars). The lines below are the
lines the list address returns.

### `llm-calls`

One row: one call to a model. Permission: `data.usage`. Main date: `createdAt`. Id filters: `accountantId`, `agentInstanceId`, `clientId`.

- `id` (id): The id of the call.
- `createdAt` (date): When the call ended and was stored. The main date of the row.
- `startedAt` (date): When the call started: createdAt minus durationMs. Empty when the duration is unknown.
- `accountantId` (id): The accountant the call was made for. Empty for a call of the platform itself.
- `agentInstanceId` (id): The agent the call was made for. See the page agents.
- `clientId` (id): The client the call was about. Empty for a call with no client.
- `fileId` (id): The file the call read, for a call about one file. See the page files.
- `messageId` (id): The message the call belongs to: the client message a screening call checked. See the page messages.
- `planRunId` (id): The planner run the call belongs to. One run = one turn of the conversation; group by it to get the cost of a turn.
- `planTurn` (number): The number of the model turn inside the planner run, from 1.
- `appVersion` (code): The version of the platform that made the call.
- `stage` (code): The stage of the platform that made the call, for example planner or file_classification.
- `provider` (code): The company of the model, for example anthropic.
- `model` (code): The model that answered.
- `status` (code): ok or error.
- `attempts` (number): How many times the request was sent until this result.
- `durationMs` (number): How long the call took, in milliseconds.
- `inputTokens` (number): Input tokens that were not read from the cache.
- `outputTokens` (number): Output tokens.
- `thinkingTokens` (number): Thinking tokens.
- `cachedTokens` (number): Input tokens read from the cache.
- `cacheWriteTokens` (number): Input tokens written to the cache, all lifetimes together.
- `cacheWrite5mTokens` (number): Input tokens written to the 5 minute cache.
- `cacheWrite1hTokens` (number): Input tokens written to the 1 hour cache.
- `cacheTtl` (code): The cache lifetime the call asked for: 5m or 1h. Empty when it asked for none.
- `cost` (money): The cost of the call in US dollars. Add it up to get a cost per client, per day or per stage.
- `fallbackFromProvider` (code): Set when this call ran on the backup model: the company of the first model, which did not answer.
- `fallbackFromModel` (code): Set when this call ran on the backup model: the first model, which did not answer.
- `fallbackReason` (code): Why the first model did not answer: timeout, network, error, provider_held, status_<http status>, or other.

### `agents`

One row: one agent of an accountant. Every client belongs to one agent. Permission: `data.clients`. Main date: `createdAt`. Id filters: `accountantId`, `agentInstanceId`.

- `id` (id): The id of the agent. The other pages name it agentInstanceId.
- `accountantId` (id): The accountant the agent belongs to.
- `agentType` (code): The kind of the agent, for example declaration_of_capital or annual_report_assistant.
- `enabled` (yes_no): Whether the agent is switched on for the accountant.
- `taxYear` (number): The tax year the agent collects documents for.
- `collectionWindowDays` (number): How many days the agent collects documents from a client.
- `firstMessageApproval` (yes_no): Whether the first message to a client waits for an approval before it is sent.
- `createdAt` (date): When the agent was switched on for the first time. The main date of the row.

### `clients`

One row: one client of an agent. Permission: `data.clients`. Main date: `createdAt`. Id filters: `accountantId`, `agentInstanceId`, `clientId`.

- `id` (id): The id of the client. The other pages name it clientId.
- `agentInstanceId` (id): The agent the client belongs to. See the page agents.
- `accountantId` (id): The accountant of that agent.
- `isTest` (yes_no): True for a test client made by an admin. Leave these out of real numbers.
- `goalStatus` (code): pending while documents are still collected, complete when the collection ended.
- `paused` (yes_no): Whether the conversation with the client is paused.
- `adminPaused` (yes_no): Whether an admin stopped the sending to this client.
- `waEnabled` (yes_no): Whether WhatsApp is switched on for the client.
- `taxYear` (number): The tax year of the client, when it is stored on the client.
- `dueDate` (date): The last day of the collection for this client (a day, no time). Empty when none is set.
- `createdAt` (date): When the client was added. The main date of the row.
- `deletedAt` (date): When the client was deleted from the list. Empty for a client that is not deleted. Leave deleted clients out of real numbers.
- `questionnaireApprovedAt` (date): When the client approved the summary of the questionnaire (annual report agent).
- `waOptedInAt` (date): When WhatsApp was switched on for the client.
- `waOptedOutAt` (date): When the client asked to stop WhatsApp messages.
- `declinedAt` (date): When the client declined the service.
- `overdueStoppedAt` (date): When the agent stopped because the collection time ended.
- `handoffNoticeSentAt` (date): When the closing notice that hands the client back to the accountant was sent.
- `goalCompletedAt` (date): When the agent completed the collection, for a client that is complete now. Empty when an accountant completed the client by hand: that way stores no time.

### `messages`

One row: one message between an agent and a client: sent, received, waiting to be sent, or discarded before it was sent. Permission: `data.clients`. Main date: `createdAt`. Id filters: `accountantId`, `agentInstanceId`, `clientId`.

- `id` (id): The id of the message.
- `clientId` (id): The client of the conversation. See the page clients.
- `agentInstanceId` (id): The agent of that client.
- `accountantId` (id): The accountant of that agent.
- `direction` (code): outbound = written by the agent; inbound = written by the client.
- `channel` (code): whatsapp or email.
- `status` (code): received (from the client), sent, draft (waiting for its time) or held (waiting for a person). A draft with discardedAt was never sent.
- `reviewStatus` (code): For a message that waited for an approval before sending: pending, approved or superseded. Empty otherwise.
- `planTrigger` (code): What made the agent write this message, for example client_message, file_verification, kickoff or weekly_reminder.
- `planRunId` (id): The planner run that wrote the message. The page llm-calls carries the same id, so the cost of a message is the sum of the calls of its run.
- `isTemplate` (yes_no): True for a fixed WhatsApp template (an opening or a reminder), false for a text the agent wrote.
- `wasBlocked` (yes_no): True when the safety screen withheld the message.
- `createdAt` (date): When the message was stored: received, or written by the agent. The main date of the row.
- `scheduledFor` (date): When an outbound message was planned to be sent.
- `heldAt` (date): When the message started to wait for a person.
- `sentAt` (date): When an outbound message was sent to the client. Empty for a message that was not sent. For a message from the client use createdAt.
- `discardedAt` (date): When a message that was not sent yet was discarded.
- `discardReason` (code): Why it was discarded, for example client_message (the client wrote first) or admin_redraft.

### `documents`

One row: one document on the list of a client: asked from him, stated by him, or found not required. Permission: `data.documents`. Main date: `createdAt`. Id filters: `accountantId`, `agentInstanceId`, `clientId`.

- `id` (id): The id of the document. The other pages name it documentId.
- `clientId` (id): The client the document belongs to. See the page clients.
- `agentInstanceId` (id): The agent of that client.
- `accountantId` (id): The accountant of that agent.
- `typeKey` (code): The kind of the document, a key of the document list of the agent type. Empty for a document an accountant added by hand.
- `paperKey` (code): For a kind that has several papers: which paper this row stands for. Empty otherwise.
- `status` (code): unresolved (not decided yet if it is needed), not_required, pending (asked, not received), claimed (the client says he sent it), collected (a file is attached, not checked yet), approved (the file passed its check), stated (the client stated it in the chat), retired (replaced by other rows). The dashboard of the platform counts as "on the list" every status but not_required and retired, and as "collected" the statuses collected, approved and stated.
- `replacedBy` (code): For a retired row: documents or client_declaration.
- `closedBy` (code): What the decision about the row rests on, when the platform stored it: client_message, form, form_empty, not_asked, file, approved_file, self_evident_file, fetched_file, chat, chat_vehicle, or other.
- `checkPassed` (yes_no): The result of the latest check of a file for this document. Empty when no file was checked.
- `checkAttempts` (number): How many files were checked for this document until now.
- `checkStalled` (yes_no): True when the checks failed too many times and the platform stopped asking for another file. Empty when no file was checked.
- `checkedAt` (date): When the latest check of a file for this document ended.
- `createdAt` (date): When the row was added to the list of the client. The main date of the row.
- `updatedAt` (date): When the row last changed. For the time of each change use the page document-events.

### `document-events`

One row: one thing that happened to one document, with its time: collected, approved, failed its check, stated by the client, replaced, changed. Permission: `data.documents`. Main date: `occurredAt`. Id filters: `accountantId`, `agentInstanceId`, `clientId`.

- `eventId` (id): The id of the step. One step about several documents gives several rows with the same eventId.
- `occurredAt` (date): When it happened. The main date of the row.
- `action` (code): What happened: document.collected (a file was attached to the document), document.verified (the file passed its check: the document is approved), document.verification_failed (the file failed its check), document.claimed (the client said he sent it), document.stated (the client stated it in the chat), document.resolved (decided if it is required), document.instances_added (rows were added for a kind), document.retired (replaced by other rows), document.status_changed (a person changed the status), document.company_set (the company of the row was set).
- `clientId` (id): The client of the document. See the page clients.
- `agentInstanceId` (id): The agent of that client.
- `accountantId` (id): The accountant of that agent.
- `documentId` (id): The document it happened to. See the page documents. Empty when the step stored no usable id.

### `files`

One row: one file of a client: sent by the client, downloaded by the platform from a website, or cut out of a larger file. Permission: `data.documents`. Main date: `createdAt`. Id filters: `accountantId`, `agentInstanceId`, `clientId`.

- `id` (id): The id of the file. The other pages name it fileId.
- `clientId` (id): The client the file belongs to. See the page clients.
- `agentInstanceId` (id): The agent of that client.
- `accountantId` (id): The accountant of that agent.
- `messageId` (id): The message the file is stored with. See the page messages.
- `documentId` (id): The document of the list the file is attached to. Empty while it is attached to none. See the page documents.
- `parentFileId` (id): For a file cut out of a larger file: the larger file. Empty otherwise.
- `source` (code): website_download = the platform downloaded it from an external website; client_upload = the client sent it. A cut file has the source of the file it was cut from.
- `isSplitParent` (yes_no): True for a file that was cut into several files, one per document. Count its cut files, not the file itself.
- `contentType` (code): The kind of the file: application/pdf, an image type, a spreadsheet or a text type, or other.
- `sizeBytes` (number): The size of the file in bytes.
- `pages` (number): For a file cut out of a larger file: how many pages it holds. Empty otherwise.
- `analysisStatus` (code): Where the reading of the file stands: pending, done, failed, unsupported, blocked (the safety screen withheld it), not_needed (downloaded by the platform, no reading needed) or split (cut into several files).
- `documentType` (code): The kind of document the platform found in the file: a key of the document list of the agent type, or other. Empty when the file was not classified.
- `documentPaper` (code): For a kind that has several papers: the paper the platform found in the file.
- `createdAt` (date): When the file was stored. The main date of the row.
- `analyzedAt` (date): When the reading of the file ended.

### `website-downloads`

One row: one try of the platform to download documents for a client from an external website, with the login of the client. Permission: `data.downloads`. Main date: `createdAt`. Id filters: `accountantId`, `agentInstanceId`, `clientId`.

- `id` (id): The id of the download.
- `clientId` (id): The client it was done for. See the page clients.
- `agentInstanceId` (id): The agent of that client.
- `accountantId` (id): The accountant of that agent.
- `documentId` (id): The document of the list the download was started for, when there is one. See the page documents.
- `provider` (code): The website, for example harel, migdal or israel_tax_authority.
- `status` (code): delivered = a document was downloaded and stored. failed, expired and cancelled = it ended with no document. Every other status = still running (agreed, wa_intro_sent, logging_in, awaiting_otp, verifying, downloading).
- `taxYear` (number): The tax year the documents were asked for.
- `otpAttempts` (number): How many one-time codes of the client were tried.
- `documentKeys` (code_list): The kinds of documents the download was meant to bring: keys of the document list.
- `failureCode` (code): Why it ended with no document. Empty when no error is stored. no_documents (the site held no document for the year), details_mismatch (the site refused the login details), otp_rejected (wrong codes too many times), no_credentials (no login is stored for the client), otp_timeout (the client sent no code in time), session_lost (the browser session was lost), other.
- `createdAt` (date): When the download was started. The main date of the row.
- `otpRequestedAt` (date): When the site asked for a one-time code.
- `deliveredAt` (date): When the document was stored. Empty when none was.
- `updatedAt` (date): When the status last changed: for a failed download, when it failed.

## Giving a person the skill

The skill `skills/fiscalmind-analysis-data/` teaches an AI assistant how to
read the data pages: open the site in the signed-in Chrome, read the list
first, read a page to its end inside the tab, and bring back only the result.
It is a folder in the open Agent Skills format (agentskills.io): one
`SKILL.md`, no script. It holds no key, no password and no list of columns.

**The skill gives no access by itself.** The access is the person's sign-in
and his data rows. A person with the skill and no data row gets an empty list.

1. Switch on his data rows on his page (`#/permissions/<userId>`).
2. Run `npm run pack:skill`. It writes `dist/fiscalmind-analysis-data.zip`,
   with the folder at the top level of the zip.
3. Send him the zip. He installs it once:
   - Claude Code: unzip it into `~/.claude/skills/`, so the file is
     `~/.claude/skills/fiscalmind-analysis-data/SKILL.md`.
   - claude.ai or the Claude desktop app: "Customize" > "Skills" > "+" >
     "Upload a skill", and pick the zip. (A newer layout names it "Plugins" >
     "Add" > "Upload plugin".) "Code execution and file creation" must be on
     under Settings > Capabilities.
4. He needs the Claude in Chrome extension, and Chrome signed in to
   `https://agent.fiscalmind.app`.
5. He asks his question in plain words, for example "what did each client cost
   per day last week". The assistant loads the skill by itself.

## Changing a data page

- A page is one definition file in `src/api/analysisData/pages/`. Its `SELECT`
  is built from its columns, so a page cannot return a column that is not
  declared. `valueOf` (`values.ts`) is the one place a stored value becomes a
  reply value.
- A column is an id, a code, a yes/no, a date, a number or a cost. Never a free
  text and never a whole JSON value. A text column with no `CHECK` list in the
  database is mapped to a code list with `other` in the SQL of the column. The
  comment at the top of each definition file records the check of its text
  columns.
- A new or removed column also changes the approved list of
  `tests/analysisDataDb.test.ts` and this page. That test seeds one client
  with a marker in every personal field and fails when a marker is in a reply.
- A new page gets its own written-out route in `src/api/router.ts` behind its
  `data.*` key. `tests/analysisDataPaging.test.ts` and
  `tests/adminRoutesGuarded.test.ts` fail until it has one, and a route behind
  a `data.*` key that is not a GET fails too.
- A change of an address, a filter or a refusal code also changes
  `skills/fiscalmind-analysis-data/SKILL.md` (`tests/analysisDataSkill.test.ts`).
