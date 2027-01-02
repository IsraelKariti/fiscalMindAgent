# Multi-agent platform architecture

Since 2026-07-11 (prod v11, migration 019) fiscalMind is a multi-agent
platform: one app built to host several developer-built agent types, each
enabled per accountant and owning its own client list. **Since 2026-09-11 it
hosts exactly one agent type, `declaration_of_capital`**
(`src/agents/declarationOfCapital/`, UI `web/src/agents/declarationOfCapital.tsx`):
a WhatsApp collector of the documents a הצהרת הון needs as of the
31.12.tax_year valuation date. The registries, the per-instance client model,
the admin activation flow and the `AgentTypeDefinition`/`AgentTypeUI` seams
stay generic so another type can be added, but nothing else is registered.

**Since 2027-01-02 a third agent type is registered:
`capital_declaration_formless`** (openspec `capital-declaration-formless`;
`src/agents/capitalDeclarationFormless/`, UI
`web/src/agents/capitalDeclarationFormless.tsx`): the capital declaration for
a client who filled no form. It is a third profile on the same engine — see
"Collector profiles" below.

**Since 2026-12-06 a second agent type is registered: `annual_report_assistant`**
(openspec `add-annual-report-agent`; `src/agents/annualReport/`, UI
`web/src/agents/annualReport.tsx`). It is not a second engine: both types run
on the collector engine in `src/agents/declarationOfCapital/` (the folder keeps
its name), each through its own **collector profile** — see "Collector
profiles" below. The type id is the one the retired email agent used
(migration 041): the platform has one annual report agent, and migration 094
removed the first version's clients, cost records and logs (the instance rows
stay, disabled, until the admin enables the new agent per accountant).

History: the document collector (`doc_collector`, agent #1 — the annual
tax-return checklist chased over email/WhatsApp) was the engine the
declaration-of-capital collector was built on (2026-08-18, as a
"doc-collector-family" type spreading its definition); `debt_collector`
(email dunning over office sheets/boards) and `customer_service` (inbound
WhatsApp Q&A over monday docs/boards + Google Sheets/Docs) shipped 2026-07-13,
alongside nine coming-soon stubs. All of them were removed 2026-09-11:
migration 055 disabled their `agent_instances` rows (rows are never deleted),
the doc collector's engine (planner, decision schema, file analyzer, documents
router, overdue scan, tax-authority fetch) moved wholesale into
`declarationOfCapital/`, and the doc-collector-only surfaces went with it —
the accountant-editable prompt template (admin prompt editor +
`/prompt-template` routes + `user_settings`), the (since-removed) monday-widget board→clients
import (`POST /api/monday/clients/import`), the legacy unprefixed workspace
mounts (`/api/clients…` resolving to the user's doc_collector instance) and the
CLI bootstrap script. The monday/Google row fetchers the customer-service
agent owned live on as `src/agents/shared/mondayData.ts` / `googleData.ts`
(client-import sources, kickoff webhook, board status sync).

The agent is **WhatsApp-only**
(`AgentTypeDefinition.whatsappOnly`; it has no `emailSuffix` anymore, so
activation is not email-gated and no mailbox is required — the instance's
`wa_senders` number is what it sends from):
- Clients are keyed by **phone**, not email: the source mapping's required key
  column is the phone column (`ClientSourcesSettings keyKind="phone"`, board
  picker filtered by `PHONE_CAPABLE`), `collectCandidates(sources, 'phone')`
  dedupes by the E.164 number, the import looks rows up via
  `getByWaPhoneForInstance`, and `email_address` gets the synthetic
  `wa-<digits>@wa.invalid` placeholder (`src/util/syntheticEmail.ts`, same
  pattern; the UI hides it, document-fetch delivery treats it
  as "no email"). The kickoff webhook resolves the clicked row by its phone
  cell the same way.
- The import gate is a **WhatsApp sender**, not a mailbox
  (`notReady: 'no_wa_sender'`), and sources without a mapped phone column
  refuse to enroll (`'no_phone_column'`).
- The planner is a tool loop over flat tool calls, not one JSON form (openspec
  `planner-answer-tools`, 2026-10-14; the loop since 2026-11-27). This
  paragraph is the capital declaration; the annual report has its own tools and
  step runner, see "The annual report's tools" below.
  `decisionTools.ts` offers the same 15 tools in the same order on every
  request (`DECISION_TOOLS`, openspec `planner-static-tool-list` — the tools
  are the first part of the provider's cache prefix, so they never change): the
  five terminal tools (`send_whatsapp_text`, `send_whatsapp_template`,
  `goal_complete`, `client_declined`, and `wait` — no message, nothing
  scheduled, openspec `wait-for-team-answer`), `ask_team`, `mark_collected`,
  `tie_file`, `set_required`, `add_instance`, `state_cost`, `state_vehicle`,
  `retire_document`, `set_company`, `document_fetch`. These are the shared
  names: what the code, the code checks and the specs call the tools. The model
  is offered them under long names since 2026-12-24 (openspec
  `planner-answer-tools`; `toolNames.ts` holds the list, `capitalTools.ts`
  builds `CAPITAL_TOOLS` from `DECISION_TOOLS`, and the profile offers it):
  `set_required` is `decide_if_document_type_is_required`, `tie_file` is
  `attach_received_file_to_required_document`. Twelve of the fifteen names are
  the annual report's names for the same shared tools; three exist here only
  (`decide_if_document_type_is_required`,
  `record_property_purchase_cost_stated_by_client`,
  `record_vehicle_details_stated_by_client`). The prompt files, the tool
  descriptions, the results and the refusals all name a tool by its long name
  (`offeredName(shared, ctx.tools)`; tests/capitalToolNames.test.ts fails when
  a text of the request names a shared name). A step is stored under the long
  name; a step stored before keeps its shared name. A call to a tool that
  does not apply to this client now (`document_fetch` with no website download
  offered, a checklist tool with no intake) fails the `tool_calls` check with
  the reason `toolUnavailableReason` gives. Every turn's calls are judged and executed at
  once by `plan.ts` · `executeTurn` (the pure judges live in
  `decisionJudge.ts`; `assembleCalls` rebuilds the `DecisionResponse` shape of
  one unit that `normalizeChanges` reads; a call that needs only its own
  parameters — `set_company`, `ask_team`, `document_fetch`, the reminder
  tools, `record_answer` — is judged from them directly) and answered with their real result
  — a tie with its verification verdict — through `llm/toolLoop.ts`; the run
  ends on the first accepted terminal call, at most `MAX_TOOL_TURNS` (12). No
  `conclude`, no decision label: the code-written `conclude` step records how
  the run ended. No channel and no email tool: the message is
  `send_whatsapp_text` or `send_whatsapp_template`, `normalizeFollowUpMessage`
  derives the kind and the code supplies the channel; `planFollowUp` throws upfront
  when the WhatsApp channel is unavailable (no opt-in / no sender / window
  closed with no template usable for the client) instead of asking the LLM.
  Every `wa_templates` row has a **purpose** (migration 064, openspec
  `whatsapp-templates`): `intro` is offered only until a WhatsApp message was
  delivered to the client (`emails.hasDeliveredOutbound`), `reopen` only
  after; `splitTemplatesByPurpose` (`templatePurpose.ts`) decides, the prompt
  lists the rest under `[hidden]` with the reason, and
  `normalizeFollowUpMessage` rejects a hidden template with that reason
  (`business_rules`). First contact always goes out as the **intro template**
  (the 24h window is closed until the client first replies); the prompt tells
  the model to send the full intake questionnaire as its first free-form
  message once the window opens. A later closed-window contact (reminder or
  late answer) goes out as the seeded `capital_declaration_update` reopen
  template, which only asks the client to reply; the real content follows in
  the first free-form message. Operational prerequisite: one `intro` and one
  `reopen` row for the agent type (seeded by migrations 072 and 064; admin:
  waAdmin routes) or the agent cannot start or resume conversations. The
  intro is `capital_declaration_intro_v3` (migration 072 seeds it and deletes
  the former `capital_declaration_intro_v2`, as 071 deleted the original
  `capital_declaration_intro`): a quick-reply template whose two buttons are
  "נאסוף כאן בווצאפ" (id `start`) and "העברה ישירות למשרד" (id
  `decline`); a tap arrives as an inbound message whose Body is the button
  text and whose `ButtonPayload` is the id (`InboundEvent.buttonPayload`).
  **Client decline** (openspec `client-decline`): the decline button is
  recognised in code (`clientDeclineRules.ts` · `isDeclineButton`, called
  from `onInboundMessage` before the re-plan, so no planner call); a refusal
  in words is the planner's `client_declined` terminal tool (the whole run;
  refused after a tie, a checklist change, a team question or a fetch step). Both run `handleClientDecline`: the client is
  paused with `agent_fields.declined_at` (`clients.markDeclined`, conditional
  — a second decline is a no-op), the pending send is removed for good, the
  still-missing documents are read once, one fixed acknowledgement goes out
  (trace step `send_decline_ack`, open window only, `{draftId, missingCount}`
  or `{skipped}`) and the accountant gets the `declined` email with the same
  list. Since 2026-11-21 the acknowledgement names the **tax advisor** stored
  on the client (`declineContact`: `agent_fields.tax_advisor`, guaranteed by
  the kickoff gate below), gives the advisor's email, asks the client to send
  the documents there, and lists every missing document (`declineAckBodies`;
  a body over the 1600-char WhatsApp limit is sent as the sentences and then
  the list, `draftIds` in the step). A client with no stored advisor (admin
  test client, pre-gate client) is sent to the accountant's display name and
  login email instead. The workspace shows "הלקוח סירב"
  (`isDeclined`); resume or a new due date clears the marker
  (`clients.clearHandedOff`) and a later decline is handled again.
It is also a **manual-kickoff** type (`AgentTypeDefinition.manualKickoff`):
the client-import scan enrolls its clients *paused* with no first draft, and
the first message is drafted only on an explicit accountant trigger —
either the **monday kickoff webhook** (`src/webhook/mondayKickoffRoute.ts`:
`POST /webhooks/monday-kickoff/:instanceId/:token`, token HMAC-derived from
`SECRET_ENC_KEY` so nothing is stored in the wholesale-replaced settings JSONB;
the URL shows in the client-sources settings panel and the accountant pastes it
into a monday Webhooks-integration recipe, e.g. "when button clicked, send a
webhook" on the client board) or the workspace resume toggle. The webhook is
event-type-agnostic (any event with a `pulseId` works), resolves the row's
email via the board's configured email column, enrolls a not-yet-imported row
on the spot (narrowed scan), and only starts a paused, never-contacted,
goal-open client with no held draft — repeat fires are acknowledged (200) and
ignored. Each start is audited as `client.kickoff_triggered`.
**Kickoff gate** (openspec `client-tax-advisor`, since 2026-11-21): a row whose
tax advisor column is unmapped, whose advisor cell is empty, or whose advisor
has no readable email (monday token without `users:read`) does not start —
the client is enrolled and remembers its row, but `hasTaxAdvisor`
(`DOC/kickoffGate.ts`) stamps `agent_fields.kickoff_blocked = {reason, at}`,
records `client.kickoff_refused`, and nothing is drafted; the header shows
"אין יועץ/ת מס בשורת הלוח" until a later click resolves an advisor with an
email, which clears the stamp. The webhook still answers 200.
Since 2026-10-11 the kickoff **does not unpause** the client (openspec
`first-message-approval`): the planner runs in hold mode (`PlanHints.hold`,
derived in `setFutureMessage` from paused + manual-kickoff + no sent/received
message), `scheduleDraftMessage` stores the draft and mirrors its planned time
in `scheduled_jobs` but queues no send — the exact state a pause leaves behind,
so the timeline shows the paused line (the word "מושהה" and a Resume button) and
nothing of the draft: a paused client's preserved text and planned time are not
on the timeline (openspec `conversation-pause`). Resume opens a modal that shows
the text and its timing, and its confirm is the approval: `resumeFutureMessage`
restores the same draft for its planned time, or — when that time passed — sends
the same draft immediately (the modal warns about that before the confirm; the
modal and this late-resume rule apply to every preserved draft, not only the
first). A draft held for
admin review (048) stays held on resume — the admin's approval sends it. Only
when nothing is preserved does a resume redraft. A reply arriving while held re-drafts the
held message (still paused, nothing sent). Nothing changes on the monday board.
Since 2026-11-04 the hold is a **per-instance admin setting**
(`agent_instances.first_message_approval`, migration 073, change
`configurable-kickoff`; toggled on the admin agent page's supervision card,
`POST /api/admin/agent-first-message-approval`). Enrollment pauses the client
only when `enrollsPaused` (`orchestration/holdRule.ts`: manual kickoff AND
approval on) says so — `enrollDeclarationClient` and the import scan both ask
it. With approval **off** the client enrolls *running*, so the same
`draftFirstMessage` call takes the normal path (draft stored, send queued for
its planned time) and no Resume is needed; the kickoff route's `isStartable`
therefore no longer looks at `paused` (`kickoffStartable`: goal open, no
messages, no draft in flight or stored). The switch applies to clients
enrolled afterwards only; a client already holding a draft keeps it. An
accountant who pauses an auto-started client before its first send lands in
the held state (paused + never contacted) and Resume sends the preserved draft.
Since 2026-08-24 the declaration flow is **questionnaire-driven** (the office's
monday WorkForm is the only source of which documents a declaration needs):
- **Board shape**: the declarations board maps four extra columns
  (`BoardSourceSchema`: `crmLinkColumnId`, `formLinkColumnId`,
  `fileNumberColumnId`, `yearColumnId`; settings UI
  `withDeclarationColumns`). The two link columns are **connect-boards**
  columns: one to the client's CRM item (phone / name / ת"ז live there — the
  declarations row itself needs no phone column any more), one to the
  submitted WorkForm response item (its columns ARE the form answers). The
  webhook recipe fires on form submission (e.g. "when the questionnaire status
  changes to התקבל מענה").
- **Kickoff resolution** (`declarationOfCapital/kickoff.ts`,
  `fetchItemDetails` in `shared/mondayData.ts` reads titles/types +
  `BoardRelationValue.linked_item_ids`): the webhook follows the CRM link for
  the phone (first phone-typed column, title-pattern fallback; the ת"ז cell
  — recognised by `crmIdentity.ts` `crmIdNumber`: Hebrew titles `מספר זהות` /
  `תעודת זהות` / `זהות` / `ת"ז` in any punctuation, English `id` / `id number`
  / `national id` / `identity` as words, never `item|board|monday|pulse`
  titles, ≥ 5 digits, checksum-valid candidate preferred — feeds
  `agent_fields.id_number`, used by verification after the tax-portal
  credentials; a client with neither but a linked CRM card gets the card
  fetched once at verification and the id stored, openspec
  `declaration-kickoff`), enrolls the phone-keyed client on the spot, and stamps the
  engagement identity — **file number + declaration year** — plus the linked
  item ids into `agent_fields` (`file_number`, `tax_year`,
  `monday_crm_item_id`, `monday_form_item_id`).
- **Tax advisor** (openspec `client-tax-advisor`, `kickoff.ts`
  `resolveTaxAdvisor` → `taxAdvisor.ts` `matchTaxAdvisor`): the board may map
  a people column (`taxAdvisorColumnId`, conventionally "יועצת מס"; preselected
  by the stem `יועצ|יועץ`). Every
  kickoff reads its first person (`PeopleValue.persons_and_teams` →
  `fetchUsers`, needs the **users:read** OAuth scope — a token without it
  shows the "update monday permissions" notice in Settings (see "Adding a
  monday scope" below); until the accountant approves, the advisor is stored
  by display name as unmatched with a warning), matches the email to the
  accountant's own email or a row of `accountant_staff` for that accountant,
  and stores `agent_fields.tax_advisor` (`name`, `email`, `monday_user_id`,
  `match` accountant|staff|none, `staff_id`). An empty cell clears it; a board
  without the mapping leaves it. The details tab shows it as a read-only chip
  (`ClientHeader`), "not on the staff list" when unmatched.
- **Per-client tax year, no instance fallback**: the year comes exclusively
  from the board row (`yearColumnId`) — `capitalClientTaxYear`
  (shared/taxYear.ts) reads `agent_fields.tax_year` everywhere (checklist
  seeding, prompts, verification's 31.12 check). `collectsTaxYear=false` hides
  the admin field for this type; a row without a parseable year is not started
  by the kickoff, and the daily import scan no longer enrolls catalog-seeded
  types at all (kickoff-only enrollment — the scan cannot know a row's year).
- **Form pre-resolution** (`declarationOfCapital/formIntake.ts`, rules in
  `formIntakeRules.ts`): before the first draft is planned, one isolated
  Gemini read maps the form's question/answer pairs onto the seeded
  `unresolved` rows — explicit "no" answers become `not_required` with a new
  evidence shape (`{source:'form', question, quote}`, quote validated verbatim
  against the answers), concrete assets become 1..N `pending` rows (same
  `resolveRequired` splitting as the interview), and empty/ambiguous answers
  stay `unresolved` so the WhatsApp interview asks **only the gaps** (the
  prompt tells the model the questionnaire was already processed; when nothing
  is left unresolved it skips the interview and goes straight to collection).
  The answered pairs are also persisted (sanitized) as
  `agent_fields.form_answers` at kickoff and rendered each turn as the
  fenced `SUBMITTED QUESTIONNAIRE` prompt section — the first section of the
  planner's input, before the earlier conversation, because it is fixed after
  kickoff and a prompt cache serves the start of the input (openspec
  `cache-submitted-questionnaire`; never in the system prompt: it is
  client-typed text) — so a clarify question for
  a row an ambiguous answer left `unresolved` is phrased as a targeted
  follow-up to what the client wrote ("you mentioned withdrawing the funds —
  was the fund closed before 31.12?") instead of the catalog's blank-slate
  discovery question; the form text itself can never serve as resolution
  evidence (quotes must come from inbound messages).
  Suspected injection in the answers suppresses all resolutions; every applied
  resolution is audited as `document.resolved` with `source: 'form_intake'`.
  The catalog was realigned to the form (17 types): added
  `contents_insurance`, `poa_account`, `private_investment`; removed
  `cash_foreign_currency`, `valuables`, `foreign_assets` (foreign
  banks/portfolios fold into `bank_balance`/`securities_portfolio`, residual
  assets into `other_assets`).
- **Requirements ladder** (2026-08-25, migration 050; born from the office's
  real-estate spec but type-generic): a resolved type's document set can change
  mid-conversation, via two evidence-gated planner actions validated in
  `decisionSchema.ts` and applied in `plan.ts` — `added_instances` inserts
  sibling `pending` rows next to any already-resolved row of a multi-instance
  type (`clientDocuments.addInstances`; also covers "actually there's a third
  account"), and `retired_documents` retires rows the ladder replaced
  (status **`retired`** — migration 053 renamed it from `superseded` — `clientDocuments.retire`, requires a verbatim
  client quote; valid even from collected/approved per the office's unit rule —
  contract + payments appendix stand or fall together). Retired rows are out
  of the goal everywhere `not_required` is (plan/router settle checks,
  dashboard SQL, web UI where they render as two collapsed groups with the
  quote — "replaced by other documents" / "replaced by the client's
  declaration", by **`replaced_by`**, migration 075, which `applyRetirements`
  derives from the same answer via `retirementReplacement.ts`; NULL on older
  rows = the documents group) and are hidden from the planner's REQUIRED
  DOCUMENTS section entirely; the accountant can reopen them to pending. A
  `not_required` row stays in that section (the model reopens it by id on a
  client correction) but prints only id, name and status —
  no stored description and no "דרישות הסוג" type paragraph (openspec
  `slim-not-required-rows`). Every instance (resolution or
  addition) also carries **`already_provided`**: when the client says the
  office already holds a document — from a prior office-made declaration or
  any earlier delivery — the row is born `claimed` (trust the client; the
  accountant confirms), feeding the same claimed-documents notification. The
  real-estate branching itself (purchase contract + appendix → assessment +
  Tabu with self-service portal links → signed cost declaration with 4
  mandatory fields; contractor payments-status report; probate order + Tabu
  for inheritance; current Tabu only for gifts; office-held prior-declaration
  properties as `already_provided`) lives in the catalog's `real_estate`
  description + the prompt template (`prompt/`)'s special-case block.
- **Vehicle spec** (2026-08-31, the office's vehicle matrix; goal-first since
  2026-10-18, openspec `vehicle-license-optional`): the goal per vehicle is the
  facts the declaration lists — make, model, production year, plate and
  purchase cost — from the client. The vehicle licence (details) and the
  purchase document / receipt (cost) are the preferred sources, asked for
  together as helpful papers, never mandatory: a licence passes whatever its
  "valid until" date (`notExpiredCheck` is gone; `valid_until` is still read
  for the record), and a paper the client cannot send is replaced by the
  client's own vehicle declaration (see "Vehicle declaration" below). Encoded
  in the catalog's `vehicle` entry (description, `analysisHintHe` — document
  anatomy + lookalike traps for the file-reading models only, e.g. the
  licence's "valid until" header field, the bottom renewal/payment slip of the
  page not being the licence), the prompt template (`prompt/`)'s special-case block (two instances
  per vehicle, licence + receipt; the missing-paper → declaration swap reuses
  the ladder actions) and form intake's special keys.
- **Spouse identity** (2026-09-23; openspec `spouse-identity`): a client
  has at most ONE spouse on file — `agent_fields.spouse = {name, id_number,
  name_source, id_source}` (sources `questionnaire` > `crm` > `document`)
  plus `agent_fields.marital_status` (`married` / `not_married`; absent =
  unknown), no migration. `spouseIdentity.ts` owns the record (`readSpouse`,
  `mergeSpouse` — a present value is replaced only by a strictly
  higher-trust source, never cleared) and the pure identity rule that
  `runChecks` calls for the `subject` / `id_matches_client` /
  `spouse_adopted` / `co_owners` / `client_id_on_file` entries. Since
  2026-10-09 (openspec `multi-subject-documents`) the extraction returns
  `parties` — one entry per person the document names, each with the name
  and the id printed beside THAT name and a role `owner` (holds the asset /
  owes the liability: buyer, account holder, member, insured, borrower,
  heir) / `counterparty` (seller, lending bank, builder) / `other`
  (witness, lawyer) — instead of one `subject_name` + `subject_id_number`
  (a four-party contract had become the spouse name). Three functions:
  `resolveParty` (one person — chart B: printed id = client → client; =
  spouse on file → spouse; otherwise, with the client's id on file,
  `adoptable` only when the id passes the checksum, no spouse id is on file
  yet, the client is not `not_married`, and that party's own printed name
  does not contradict a spouse name from the form (`namesLooselyMatch`);
  else `nobody` with the reason; no id → the name decides),
  `resolveDocumentOwners` (owners only; the document is accepted when at
  least one owner is the client or the spouse — `matched` client / spouse /
  `both`; other owners are `co_owners`, listed, never a rejection; the
  counterparties' ids are neither compared nor checksum-checked) and
  `chooseSpouseToAdopt` (exactly one adoptable owner, and either a
  single-owner document or a spouse name on file that this party's own name
  matches — a joint document without a spouse name never adopts, so a
  sibling or a parent on a joint account is a co-owner, not the spouse; the
  stored name is always one party's). A name-only owner passes `subject`
  against the client's or the spouse's name; nothing is ever inferred from
  a name. The `verify_extraction` detail carries `parties` (name, role,
  masked id, resolved as client / spouse / adopted / co_owner / uncompared /
  none). Sources: the kickoff reads spouse cells
  (`crmIdentity.ts` `crmSpouse` — a `SPOUSE_TITLE` cell with an id title is
  the id, without one the name — and `crmMaritalStatus`) from the
  questionnaire item first and the CRM card second (`spouseFromCards`),
  at enrollment and on every re-fired kickoff (`client.spouse_updated`
  audit when anything changed; `crmIdNumber` now skips spouse-titled
  cells); `verifyDocument.ts` re-reads the client before every verification
  (a batch is sequential and the first document may have just adopted the
  spouse), persists `verdict.adoptSpouse` whatever the other checks decided,
  records `client.spouse_inferred` (masked id) and adds `subject_matched` to
  the `verify_extraction` detail. The planner gets a fenced `CLIENT IDENTITY`
  block (`buildClientIdentitySection`: name, id on file yes/no, marital
  status, spouse name + whether an id is known and from where — never the
  digits) and the prompt template (`prompt/`)'s household rules (spouse assets belong to the
  declaration, spouse-owned instances carry the spouse's name, tie by the
  printed holder, never ask for an id number). The capital documents card
  shows one household line (masked id). Evals: `client.spouse` /
  `client.maritalStatus` per `file_content_extraction` case.
- **One module per document type** (2026-10-10; openspec
  `document-extraction`, change `per-type-document-schemas`):
  `src/agents/declarationOfCapital/documentTypes/<type>.ts` holds, written
  out in full, the type's extraction contract — a `DocumentTypeSpec`
  (`documentTypes/types.ts`): `schema` (the whole flat zod answer object:
  the nine common fields, then the type's own; `jsonSchema` is its JSON form),
  `prompt` (the whole system prompt; only `{{expected_name}}`,
  `{{expected_description}}`, `{{paper_context}}` and `{{tax_year}}` stay as
  placeholders, filled per checklist row by `extractionCall.ts` ·
  `fillExtractionPrompt`), `fields` (each a `TypeField`: `key`, `kind`
  text/number/date/year, `labelHe`, `required`, optional `pattern` +
  `patternHintHe` — the trace labels and the evals judge; the prompt line per
  key is literal text in `prompt`), `fieldsAnyOf`, and `verify(answer, ctx)`
  — the ordered list of checks the type runs. `documentTypes/index.ts`
  exports `DOCUMENT_TYPES` (catalog order) and `documentTypeSpec(typeKey)`
  (the `generic` module for `type_key` NULL / unknown: common fields, checks
  legible + expected type + owner ids only). The catalog (`catalog.ts`)
  keeps only business content (names, descriptions, hints, papers, discovery
  questions, flags); it has no `checks`, `fields` or `fieldsAnyOf` any more.
  `verifyChecks.ts` is the shared library: `ExtractedFields` /
  `ExtractedAnswer`, `CheckContext` (client name, ids on file, spouse,
  marital status, tax year, now, document name), the id utilities,
  `typeFieldValue` (kind-normalised: `""`/`"/"` → null, 0 stays 0) and one
  exported helper per check — `legibleCheck`, `expectedTypeCheck`,
  `identityChecks` (subject, id_checksum, id_matches_client, spouse_adopted,
  co_owners, client_id_on_file, in today's order), `asOfDateCheck`,
  `notExpiredCheck` (valid-until vs 31.12 of the tax year; null without a
  well-formed valid-until),
  `typeFieldsCheck` (a required null, an empty any-of group, or a malformed
  value — bad date form, year outside 1950..taxYear+1, non-finite number,
  a number below the field's own `min`, pattern mismatch — fails; observed lists every field as `label: value`),
  `periodCoversValuationDateCheck` (null unless both dates are well formed)
  — and `verdictOf` (folds the list; `client_id_on_file` never fails the
  document). A module's `verify` reads like
  `verdictOf([legibleCheck(a), expectedTypeCheck(a, ctx), ...identity,
  asOfDateCheck(a, ctx), typeFieldsCheck(a, ctx, FIELDS)],
  owners)`; nothing is decided from flags. Check keys, observed/expected
  texts, the `verify_extraction` audit detail (`fields: [{key, label,
  value}]`, `stepSummary.ts` → `extracted_fields`) and stored records are
  unchanged. `tests/documentTypes.test.ts` guards the set: catalog keys =
  module keys (in order), every schema starts with the common keys with the
  common types, its extra keys are exactly `fields`, every `- <key>:` line
  in a prompt names a schema key and every schema key has exactly one line,
  and `buildExtractionCall` for every type (and every real-estate paper, and
  an untyped row) equals the request captured before the modules existed
  (`tests/fixtures/extractionCalls/*.json`). The admin `#/llm-stages` page
  lists the extraction stage with one prompt variant per type, each with its
  own schema (`LlmStagePrompt.schema`). Field sets today: `bank_balance`
  (account, current-account balance — zero/negative allowed; OPTIONAL since
  2026-12-14, null for an account that prints no checking balance, such as an
  account opened only for a loan — deposits),
  `securities_portfolio` (account, NAV at 31.12, base currency), the savings
  trio (fund name required; account number OPTIONAL since 2026-09-24 —
  openspec `savings-account-number-optional`; closing balance, cumulative
  deposits; any-of the two amounts), `mortgage_balance` (loan number,
  principal at 31.12 — from the bank's balance letter or deduced from an
  amortization schedule that covers 31.12, openspec
  `debt-amortization-schedule`), `vehicle` (plate digits-only 7–8, maker, model,
  production year, purchase cost; any-of plate / cost; `not_expired`),
  `contents_insurance` (policy number, contents sum, period from/to +
  `period_covers_valuation_date`), `real_estate` (address, price, currency,
  year, seller kind — all optional, see the goal-driven clarification entry),
  `loan_taken` (lender name, balance owed at 31.12 — from a balance letter
  or deduced from an amortization schedule that covers 31.12), `loan_given` (borrower
  name, balance owed to the client at 31.12), `crypto` (market value at 31.12
  + its three-letter currency code). There is no generic `amounts` field or
  check since 2026-10-10 (openspec `per-type-amount-checks`): every number
  field carries its own `min` in the module — none on the bank
  current-account balance (an overdraft is valid), 0 on balances, deposits,
  values, costs and prices, 1 on the insured contents sum — and
  `typeFieldsCheck` fails a value below it, naming the field by label. The
  other five types (business ownership, private investment, POA account,
  prior declaration, other assets) declare no fields. Evals: `expected.fields` per case
  (`evals/stages.ts`, judged through `documentTypeSpec(...).fields` and
  `.verify`); the sample script `scripts/verifyExtractionSample.ts` builds
  the real request through `buildExtractionCall`.
- **Savings-family spec** (2026-08-31; the office's savings matrix): pensions,
  provident funds (incl. investment provident), study funds, managers'
  insurance and savings policies all share one requirement — a dedicated
  capital-declaration certificate from the managing body's site OR the last
  page of the abbreviated annual report (the two are equally acceptable);
  "חיסכון לכל ילד" accounts need no certificate at all (National Insurance
  deposits, so never an instance, and mentioning one alone doesn't make a row
  required). Encoded in the three savings catalog entries
  (`life_insurance_savings` moved off the old surrender-value ask),
  the prompt template (`prompt/`)'s special-case block and form intake. `analysisHintHe` on
  `pension_provident`/`study_fund` is seeded from three real fund samples:
  the dedicated certificate ("אישור מס להצהרת הון") certifies *cumulative
  deposits since first deposit* — legitimately 0 for an emptied account —
  while the annual-report page carries the year-end balance; both often
  arrive as one PDF, and a deposits-detail table alone is a lookalike trap.
  Some funds print a member / account number on both, others (Menora) none
  at all — so the savings account number is an optional field, never a
  reason to reject the document.
  **Since 2026-11-28 (owner's rule, openspec
  `savings-tax-certificate-required`) the two forms are no longer equal for
  any of the three savings types.** A `pension_provident`, `study_fund` or
  `life_insurance_savings` document must print the certificate itself: the
  three modules read a required text field `tax_certificate_title` (the
  heading quoted as printed, never from the file name or the row name), and
  `type_fields` fails with `המסמך אינו כולל את "אישור מס להצהרת הון"` when it
  is null or does not hold both "אישור מס" and "הצהרת הון" (so "אישור מס
  והצהרת הון" counts, "אישור מס שנתי" does not; `TypeField.missingHintHe`
  carries the note for the null case). An annual report with the certificate
  inside still passes; a balance-only report is still classified as the
  type, then rejected. The three types share `FUND_TAX_CERTIFICATE_HINT_HE`
  in the catalog (the old two-forms hint is gone), and the prompt template (`prompt/`)'s savings
  block tells the planner to ask for the certificate and never to offer the
  report as a replacement. Documents approved before the change are not
  re-judged.
  **Since 2026-12-14 (owner's facts, openspec
  `savings-certificate-in-short-report`) the wording says where the
  certificate is found.** "אישור מס להצהרת הון" is usually the title of a
  section inside the fund's *shortened* annual report ("דוח שנתי מקוצר"),
  not a file with that name; the *detailed* annual report ("דוח שנתי
  מפורט") usually does not hold it (a common confusion); a stand-alone
  certificate is the less common form and is accepted too. The three
  catalog descriptions (`descriptionHe`: the planner's DOCUMENT TYPE
  REQUIREMENTS section, the file classifier, the questionnaire mapping) and
  the savings special case in `prompt/proven_facts.md` now ask for the
  shortened annual report and name the section. A client who finds no such
  document on the site, or offers the detailed report, is pointed to the
  shortened report by the planner itself, with no team question; after a
  rejected detailed report the planner asks for the shortened one, after a
  rejected shortened report it asks whether the site issues the certificate
  separately, and only then a team question is allowed. The approval rule
  above did not change, and the three extraction prompts and
  `FUND_TAX_CERTIFICATE_HINT_HE` keep their own wording on purpose (the
  extraction model reads a file and never talks to a client).
Since 2026-08-23 the agent also reports **back to the board**
(`src/agents/shared/mondayStatusSync.ts`). The write-back
address is remembered per client in `agent_fields.monday_board_id/monday_item_id`
(stamped at import — `fetchAllBoardRows` returns item ids — and re-stamped
by every kickoff click; the import sweep backfills pre-existing clients).
Labels are written with `create_labels_if_missing`, so boards need no
pre-created labels. Requires the **boards:write** OAuth scope (a token
without it shows the "update monday permissions" notice, see "Adding a
monday scope" below). Sync is best-effort: failures are logged, never block the conversation, and the
status-change events the writes fire back at the kickoff webhook are ignored
by its startable-state guards. The original progress-label column
(`statusColumnId`, "agent working" / "documents collected") was retired on
2026-11-09: nothing writes it any more and the mapping form no longer offers
it; the key stays tolerated in `BoardSourceSchema` so stored settings parse.
**Adding a monday scope** (openspec `monday-connection`, since 2026-11-19):
append it to `MONDAY_OAUTH_SCOPES` in `src/api/mondayScopes.ts` and enable it
on the app in the monday Developer Center — nothing else. `GET
/api/monday-connection` returns `missingScopes` (`missingMondayScopes`:
requested minus stored, order-insensitive, `[]` when not connected); the
Settings monday row renders a non-empty list as a warning notice with one
"update monday permissions" button that re-runs the ordinary connect popup
while still connected (no Disconnect step — the callback upserts the new
token + the scope string monday returns). The popup poll stops when the
missing list empties. monday validates the requested scopes against the app
version installed on the *accountant's* monday account, so an account still
on an older version answers "Invalid scope param"; the notice therefore
shows two steps — (1) a link to the app's fixed install page
(`mondayInstallUrl`: `https://auth.monday.com/oauth2/authorize?client_id=…&response_type=install`,
returned as `installUrl`; an up-to-date account just sees "already
installed"), (2) the button. The same panel is mounted inside the monday
object, so the notice shows there too. Never tell accountants to "reconnect
by hand" or send them the install link by hand.

Since 2026-11-05 a board source maps a **documents status column**
(`documentsStatusColumnId`, openspec `monday-documents-status`) that mirrors
the workspace client dot: `syncMondayDocumentsStatus(clientId)` re-reads the
client and writes the label of its dot state (`mondayDocumentsStatus.ts`,
same precedence as `clientDotState` in `web/src/format.ts`, pinned by
`tests/mondayDocumentsStatus.test.ts`) — refused `סירוב סוכן`, complete
`הושלם בהצלחה`, window ended `הסתיים חלקית`, otherwise `בטיפול סוכן`. It is
called after every stored change that can move the dot: kickoff (webhook /
first resume), goal complete and reopen, the decline routine, the overdue
scan, and the two resume paths (pause toggle, new due date). The existing
status column is written exactly as before; the new column is in addition.
The modal preselects a status column titled "מסמכים" and only runs on add,
so an already-mapped board must be removed and re-added to pick it.
**Rollback caution:** `BoardSourceSchema` is `.strict()` and `parseSettings`
falls back to empty settings on a parse failure, so a revert that drops
`documentsStatusColumnId` from the schema makes every instance that stored
it lose *all* its board mappings — keep the field tolerated or clear it from
`agent_instances.settings` first.

`annual_report_assistant` was retired 2026-07-31 — migration 041 disabled its
instances; the rows survive, hidden, because instance rows are never deleted
(migration 055 did the same for the types removed 2026-09-11).
Industry pattern followed: one app with an agent registry
(HubSpot Breeze / Salesforce Agentforce model) — never one app per agent.

## Concepts

- **Agent type** — behavior + UI defined in code. Backend half in
  `src/agents/<type>/`, frontend half in `web/src/agents/<type>.tsx`,
  registered in `src/agents/registry.ts` and `web/src/agents/registry.ts`.
- **Agent instance** — one row in `agent_instances` per (accountant, type).
  Every instance is admin-created
  (`agentInstances.enableInstance`); nothing is auto-provisioned at sign-in.
  Onboarding is admin-first (migration 043): activating (whitelisting) an
  accountant immediately creates their `users` row as an *invited* account
  (`google_sub` NULL, `users.createInvited`), so the admin can add agents and
  assign their email addresses and WhatsApp numbers before the accountant's
  first login. Google sign-in matches users **by email** (openspec
  `google-sign-in`, `users.signInByEmail`): the row with that email is signed
  in whether an earlier login, an invite or monday (placeholder `monday:`
  sub) created it, and `google_sub` is stored as information only — never used
  to find a user (its unique constraint went in migration 069). The
  accountant sees exactly the agents the admin configured. `enabled=false`
  hides an instance; **never DELETE an instance row — clients cascade off it
  and the agent's data would be destroyed.**
- **Kill switches** — `agent_instances.enabled` is re-checked at act time
  wherever work runs deferred (queued sends in `sendMessageWorker`, document-fetch
  jobs in the runner), not only on inbound webhooks and daily scans, so
  disabling an agent also drains its in-flight work. The org-wide emergency
  stop is the `platform_kill_switch` app-setting (`src/agents/killSwitch.ts`,
  admin Settings page, `GET/PUT /api/admin/kill-switch`): when on, inbound
  webhooks, queued sends, document fetches and the daily scans all stop, with no
  deploy or restart. New deferred/scheduled execution paths must call
  `agentWorkBlocked` (or at least `isKillSwitchOn`) before acting.
- **Clients belong to an instance** — `clients.agent_instance_id` (NULL only
  on legacy CLI-era rows, for which no agent acts). Per-agent scalar fields
  go in `clients.agent_fields` JSONB; relational per-agent data gets its own
  tables keyed by `client_id` (pattern: `client_documents`).
- **Team questions** (2026-11-15, migration 068, openspec `team-questions`).
  When the client raises something the planner cannot settle from its
  instructions and the file (office practice, an unusual document, a tax
  judgement), it calls `ask_team` in a `follow_up` answer whose message tells
  the client the office is being consulted. The question lands in
  `team_questions`, addressed to the client's stored tax advisor when matched
  (`agent_fields.tax_advisor`, accountant or staff) and to the accountant
  otherwise; the addressee gets one generic email (kind `team_question`,
  recorded on the trace like the other platform emails) that names the client
  and points to the questions tab — it carries neither the question nor the
  reason, so nobody answers by replying to the no-reply address. One open question per client
  (partial unique index + the gate). The workspace's **questions tab** lists
  the questions as cards; the accountant, a staff viewer or an admin viewing
  as closes one either with an answer (the next planner cycle relays it in
  plain words) or as "I answered the client myself" with an optional note
  (the cycle continues the collection without repeating it). Both closings
  wake the agent once (`setFutureMessage` under the client lock; quiet for a
  paused / completed / declined client). The prompt's QUESTIONS TO THE TEAM section
  shows every question with its state; an open question blocks only its own
  topic — files, clarifications and reminders go on. The sidebar badges a
  client with an open question and shows a "questions for me" chip that
  narrows the list to the signed-in person's open questions. No reminders to
  a silent team member (follow-up change if needed).
- **Client identity and soft delete** (2026-10-12, migration 063, openspec
  `soft-delete-clients`, spec `client-lifecycle`). A client is its id for
  life; within one instance no two *live* clients share an email address
  (case-insensitive) or a WhatsApp phone — the partial unique indexes
  `clients_instance_email_address_key` / `clients_instance_wa_phone_key`
  carry `WHERE deleted_at IS NULL`, so the database, not the lookups, owns
  the rule. **Deleting a client keeps everything**: `DELETE
  /api/agents/:agentId/clients/:id` cancels the pending send under the client
  lock, `clients.markDeleted` stamps `deleted_at` / `deleted_by` (the admin
  while viewing as), the roster tick fires and a `client.deleted` audit row
  is written; messages, documents, files, blobs, document-fetch sessions, LLM
  calls and audit links stay, nothing is wiped from blob storage (a later
  retention change may purge). A double delete answers "not found". Account
  deletion (the user's own) still erases by cascade. The same email / phone
  can then be added again — the ordinary insert path makes a brand-new
  client with its own history; the deleted record is never revived. **A
  deleted client is out of every roster and every work path**: the queries
  module appends one `LIVE` predicate (`deleted_at IS NULL`) to every
  lookup that drives work — `getById` (workers, planner, resync, status sync),
  `getByIdForUser`, `getByIdForInstance`, `listForUser` / `listForInstance`,
  the email / phone lookups (inbound routing, kickoff, import scan, add
  form), `listDraftingWithoutSchedule`, `listOverdueForAgentTypes`,
  `markOverdueStopped`, the two `updateDetails*` writes — plus
  `dashboard.ts` (summaries, activity, file counts),
  `agentInstances.listAllWithClientCounts` and the admin review queue. Work
  in flight that re-reads its client (`setFutureMessage`, `sendMessageWorker`,
  `resyncScheduledJobs`, the document-fetch runner, `plan.ts`' fresh read)
  finds `null` and ends with a log line; an inbound message from a deleted
  client's number is an unknown number unless a live client has it. Display
  reads that must still show a deleted client use `clients.getAnyById`
  (admin conversation viewer, call detail) — never a work path. **The admin
  sees deleted clients read-only**, under view-as only (`isViewingAs(req)`:
  `realUserId !== userId`, `src/api/viewAs.ts`): `GET …/clients?deleted=1`
  (403 otherwise; `listDeletedForInstance`, newest first, with the deleter's
  name as `deletedBy`), and the per-client READ routes (client, events,
  thread, files, file streaming, documents list) load with `includeDeleted`
  while every write route stays live-only and answers 404. The sidebar
  shows a "לקוחות שנמחקו" toggle only while impersonating, `ClientView`
  renders a deletion banner and passes `readOnly` through `ClientTabContext`
  so `Timeline`, `DocumentsCard`, `ClientHeader` and `WhatsAppCard` render
  no action control; the accountant's own session never sees the toggle and
  a deleted client's link answers "client not found". The delete modal says
  the client leaves the list, the data is kept, and the same phone / email
  can be added again. DB-backed test: `npm run test:db`
  (`tests/clientLifecycle.test.ts`, needs the local database with 063).
- **Admin test clients** (openspec `admin-test-client`, migration 067
  `clients.is_test`): an admin viewing as the accountant adds a hand-filled
  client from the Settings view's admin-only "בדיקה" tab
  (`AgentTypeUI.adminTestPanel` → `TestClientForm`, shown only while
  `impersonating`; a remembered `fm.settingsTab = 'test'` falls back to
  general otherwise). `POST /agents/:id/clients/test` (the agent router, 403
  unless `isViewingAs`) validates `TestClientSchema` and runs
  `createTestClient` (`testClient.ts`): `enrollDeclarationClient`
  (`kickoff.ts`, shared with the monday kickoff — paused, synthetic email,
  identity on `agent_fields`, catalog seeded), `applyFormIntake` when
  answers were typed, `draftFirstMessage` (held, the client is paused),
  audit `client.test_created` with the admin as actor. Nothing on monday is
  read or written. **Visibility**: the accountant never sees a test client.
  Every accountant-facing roster query carries `is_test = false`:
  `clients.listForInstance` (default; `{ includeTest: true }` for the
  admin's list), `listOverdueForAgentTypes`,
  `dashboard.listClientSummariesForInstance` / `listMessageActivityForInstance`
  / `countFilesForInstance`, `agentInstances.listAllWithClientCounts` — add
  the clause to any new roster query. By-id loads in the workspace router
  and the agent router all pass `clientScope(req)` (`src/api/viewAs.ts`:
  `{ includeTest: isViewingAs(req) }`), reads on top of `includeDeleted`, so
  the accountant's session answers "client not found" on every route while
  the admin's view-as reads AND writes the test client (unlike deleted
  clients, which stay read-only). Phone/email lookups
  (`getByWaPhoneForInstance`, `getByEmailAddressForInstance`) and the worker's
  `getById` are unscoped on purpose: inbound WhatsApp from the test phone,
  the planner and the send worker treat it as any live client, and the
  import scan sees its phone as already enrolled. The sidebar badges it
  "לקוח בדיקה" (`Client.isTest` from `toWorkspaceClient`). DB-backed test:
  `tests/testClientVisibility.test.ts` (`npm run test:db`, needs 067).
  The same tab also holds the admin's **advisor re-read** (openspec
  `client-tax-advisor`, change `backfill-tax-advisor`):
  `TaxAdvisorBackfillPanel` posts to `POST /agents/:id/clients/tax-advisor-backfill`
  (403 unless `isViewingAs`, 409 without a monday connection), which runs
  `backfillTaxAdvisors` (`taxAdvisorBackfill.ts`) over every live client
  that remembers its monday row (`agent_fields.monday_board_id` /
  `monday_item_id`): the row is fetched and `resolveTaxAdvisor` stores the
  advisor exactly as a re-fired kickoff would (new person replaces, empty
  cell clears, unmapped board skipped); a changed client is audited
  `client.tax_advisor_backfilled` with the admin as actor. The accountant
  never sees the action.
- **Admin questionnaire tab** (openspec `admin-questionnaire-tab`): a
  declaration-of-capital client has a fifth tab, "שאלון", shown only while
  an admin views as the accountant — the questionnaire the client submitted,
  as stored at enrollment in `agent_fields.form_answers` (monday kickoff or
  the test form; blank answers never stored). Pure web: `ClientTab.adminOnly`
  + `ClientView`'s `admin` prop (Workspace passes `Boolean(impersonatingEmail)`)
  filter the tab out for the accountant and for staff viewers, a remembered
  admin-only tab falls back to Conversation, the button carries the
  `client-tab-admin` / `admin-chip` marker of the Settings test tab (and of
  the analytics tab after it).
  `QuestionnaireCard` renders `questionnairePairs(agent_fields)` (well-formed
  non-blank pairs only, `tests/questionnairePairs.test.ts`) as text-only
  cards, or an empty state. No server route, no monday read.
- **Admin cost tab** (openspec `admin-cost-tab`): a sixth admin-only tab,
  "עלות", after the questionnaire tab — where the client's LLM spend went.
  `GET /api/admin/clients/:clientId/llm-calls` (requireAdmin, deleted and
  test clients readable) returns every call of the client without payloads;
  `web/src/components/costSummary.ts` (`summarizeCost`,
  `tests/costSummary.test.ts`) sums the recorded per-call cost (unpriced =
  0, counted) into totals, per purpose, per model, per local day and the
  five costliest calls; `CostCard` renders tiles, tables, a donut, a day
  line chart and call-modal buttons. Nothing is repriced; the tab reloads
  when opened.
- **Admin cost graph tab** (openspec `admin-cost-graph-tab`): a seventh
  admin-only tab, "גרף עלות", after the cost tab — the same calls (same
  route) as one explorable chart. `web/src/components/costGraph.ts`
  (`costGraphOptions`, `presetRange`, `bucketCalls`, `bucketLabel`;
  `tests/costGraph.test.ts`) filters by type / model / inclusive local-day
  range and buckets by day, Monday week or month as cost, calls or tokens;
  with no type chosen the six costliest types get a line each and the rest
  merge into "other". `CostGraphCard` renders the toolbar (`Seg` now lives in
  `charts/common.tsx`), the range summary, the `LineChart` (new `onSelect` /
  `selectedIdx` props) and the clicked bucket's call list; type, model,
  preset, grouping and measure persist in `localStorage` (`fm.costGraph`),
  custom dates do not.
- **Draft outcomes + admin analytics tab** (openspec
  `discarded-message-analytics`, migration 076): every outbound draft records
  what started the planning cycle that wrote it (`messages.plan_trigger`, a
  `PlanTrigger` every `setFutureMessage` caller passes: `client_message`,
  `agent_message_sent`, `file_verification`, `document_fetch`, `kickoff`,
  `team_answer`, `admin_redraft`, `review_regenerate`, `admin_unpause`,
  `resume`, `goal_reopened`, `channel_changed`), its planned send time
  (`scheduled_for`, kept after the `scheduled_jobs` mirror row goes) and the
  cycle id (`plan_run_id`, minted by `setFutureMessage`, carried on
  `PlanHints`, written on every `llm_calls` row of the cycle through
  `LlmCallLogContext.planRunId`) — so a draft's cost is the sum of its cycle's
  call rows (null = unknown for pre-076 drafts, never zero).
  `removeFutureMessage(clientId, reason)` stamps the cancelled draft
  (`discarded_at`, `discard_reason` — a `DiscardReason` every caller names;
  `emails.markDiscarded` guards on status draft/held so a sent row is never
  stamped; review-superseded rows get the same stamp). The migration backfills
  old rows: the trigger from the thread row before the draft, the discard time
  from the next thread row, reason `unknown`, the planned time from the
  scheduling step's `sendAt`. The Settings view gets a fifth admin-only tab
  "ניתוח" (after the test tab, same `client-tab-admin` marker, falls back to
  general outside view-as): `MessageAnalyticsTab` calls
  `GET /api/admin/agents/:agentInstanceId/message-analytics?from=&to=`
  (`requireAdmin`; `src/api/messageAnalyticsAdmin.ts` →
  `db/queries/draftOutcomes.ts` → the pure `src/analytics/discardedMessages.ts`
  `summarize`, `tests/discardedMessages.test.ts`): tiles (written / sent /
  pending / discarded, discard rate, discarded vs all cost with a `+` when any
  cost is unknown, waste share), discards by reason, drafts by trigger with
  the most common reason, lifetime of discarded drafts (median, average,
  median share of the planned wait, 7-bucket histogram), Monday-week trend
  in `ACCOUNTANT_TIMEZONE`, and the ten clients with the highest discarded
  cost. `web/src/components/messageAnalytics.ts` (`tests/messageAnalytics.test.ts`)
  holds the presets (30 / 90 / all, remembered in `fm.messageAnalytics.range`)
  and the duration/percent formatting.
- **Document cost + admin documents tab** (openspec
  `document-cost-analytics`, no migration): the pricing view — what the
  instance's LLM spend bought in settled checklist items. The Settings view
  gets a sixth admin-only tab "מסמכים" (after the analytics tab, same
  `client-tab-admin` marker and wide layout, falls back to general outside
  view-as): `DocumentCostTab` calls
  `GET /api/admin/agents/:agentInstanceId/document-cost?clients=live|test|all&completed=0|1`
  (`requireAdmin`; `src/api/documentCostAdmin.ts` →
  `db/queries/documentCost.ts`, one query with three LATERAL sums per client
  — llm_calls cost / unpriced / file-tied cost (`client_file_id IS NOT
  NULL`), client_documents by group (approved = document with a file;
  not_required by its `resolution_evidence`: source form/form_empty = closed
  from the questionnaire, any other evidence (+ stated + claimed) = closed in
  the chat, NULL = marked by hand (a manual PATCH to not_required clears the
  evidence; openspec `split-not-required-by-source`; the documents card of
  the workspace shows no not_required row of any source and has no tab for
  one, openspec `hide-hand-marked-not-required-tab`);
  unresolved + pending + collected = open; retired counts nowhere), emails
  sent / received and first / last message time → the pure
  `src/analytics/documentCost.ts` `summarizeDocumentCost`,
  `tests/documentCost.test.ts`): lifetime figures per client (both quotients
  — cost ÷ documents with a file, cost ÷ settled items — `null` on a zero
  divisor, state completed / running / paused / declined plus deleted and
  test badges), pooled tiles (cost per document, cost per settled item,
  median per client, cost per completed declaration, file-reading share,
  messages per item, median days first→last message of completed clients)
  and a footer of sums and pooled averages. No date range: a declaration
  spans weeks, so the figures are per client life.
  `web/src/components/documentCost.ts` holds the remembered filters
  (`fm.documentCost`: client kind, completed-only, sort) and the client-side
  sort (undefined values last).
- **Cost per version** (openspec `cost-per-version`, migration 078): every
  `llm_calls` row carries `app_version`, the short git commit of the build
  that made the call — `APP_VERSION` in `src/config/appVersion.ts` (first 7
  chars of `GIT_SHA` in the containers, `git rev-parse --short HEAD` once at
  start locally, `dev` when neither works; `/healthz` of web and worker report
  the same value). `recordCall` writes it; rows older than 078 stay NULL. The
  admin dashboard's "גרסאות" page (`#/versions`, after the usage tab,
  `web/src/components/admin/AdminVersions.tsx`) calls
  `GET /api/admin/version-cost?agentInstanceId=&clients=all|live|test`
  (`requireAdmin`; `src/api/versionCostAdmin.ts` →
  `db/queries/versionCost.ts`, one query grouped by (version, purpose) with
  the clients join for `is_test` → the pure `src/analytics/versionCost.ts`
  `summarizeVersions`, `tests/versionCost.test.ts`): one card per version,
  newest first by first call, with calls, failed, total cost (`+` when any
  call is unpriced), cost per planning cycle (planner cost ÷ distinct
  `plan_run_id`), cost per document (`file_content_extraction` cost ÷ distinct
  `client_file_id`), average planner input tokens, each with its change
  against the next older version (decrease = green ▼, increase = red ▲, none
  on the oldest), a "few calls" badge under 10 calls, a last "before
  versions" card for NULL rows that compares with nothing, and an expandable
  per-stage table (calls, failed, average cost / input / output tokens,
  cache share, deltas per stage). Filters (instance, clients) persist in
  `localStorage` (`fm.versions.filters`); helpers in
  `web/src/components/admin/versionCost.ts` (`tests/versionCostFormat.test.ts`).
  The call modal shows the version under the model.
- **Dedicated Anthropic keys per accountant** (openspec
  `accountant-anthropic-key`): an admin can save a main key and an optional
  backup key for one accountant (table `accountant_anthropic_keys`, migration
  089, one row per `(user_id, slot)`, the key encrypted with
  `crypto/secretBox.ts`, `key_hint` = its last 4 characters; read only
  through `db/queries/accountantAnthropicKeys.ts`). **While a row exists for
  an accountant, usable or not, no Anthropic request of that accountant goes
  out on the generic key** (`ANTHROPIC_API_KEY`): the cost of such an
  accountant must be exact in Anthropic's console. The keys are read from the
  database before every Anthropic request, never cached
  (`llm/anthropicKeys.ts` · `resolveAnthropicKeys`, called from
  `llm/generate.ts` · `keysForCall` only for an Anthropic call with a
  `userId` and the database sink — the evals harness and the provider probe
  stay on the generic key). The attempt loop (`llm/keyAttempts.ts` ·
  `runAttempts`) walks main → backup: a refusal of the key or its workspace
  (`outageRules.ts` · `dedicatedKeyRejectionOf`: auth, billing, quota at
  once; a rate limit only after the retries) sets the key aside
  (`setKeyAside`: `rejected_at/kind/error`, audit
  `llm.dedicated_key_rejected`, warning alert of the same name, critical alert
  `llm.accountant_keys_unusable` when no key is left) and the same request
  goes on the other key (trace step `api_key_switch`). A server error, a
  timeout or a network failure on a dedicated key is handled like one on the
  generic key and may open the provider hold. With no usable key the call
  gets a `ProviderHeldError` carrying `accountantUserId`, so every stage holds
  its work exactly as under a provider hold, for that accountant only; no
  provider hold opens. Nothing is stored for that state: it is derived from
  the key rows (`outageRules.ts` · `isKeyHeld`, `holdsForCaller`). The probe
  tick (`queue/outageProbeWorker.ts`) checks every set-aside key with one
  minimal direct call (`llm/anthropicKeyCheck.ts` · `checkAnthropicKey`,
  model `claude-haiku-4-5`; an answered check is an `llm_calls` row with
  purpose `key_check`); a key that answers is used again and the accountant's
  waiting clients are recovered (`orchestration/outageRecovery.ts` ·
  `probeSetAsideKeys`, `recoverAccountantIfFree`, alert
  `llm.accountant_keys_recovered`). A key that cannot be decrypted is set
  aside with kind `unreadable` and stays so until it is replaced. Every call
  row names the key it was sent on in `llm_calls.dedicated_key_hint` (null =
  generic key or another provider); a tool loop's row names the key of its
  last turn. Admin routes (`src/api/anthropicKeysAdmin.ts`, all
  `requireAdmin`, no reply ever carries a key):
  `GET /api/admin/accountants/:userId/anthropic-keys` (state, totals per key,
  and `genericCallsSince` — Anthropic calls sent on the generic key since the
  accountant got a main key, expected 0), `PUT …/:slot` (`{ apiKey }`, checked
  with Anthropic before it is stored), `DELETE …/:slot` (the main key cannot
  go while a backup is stored; removing the last key returns the accountant to
  the generic key), `POST …/:slot/check`. `GET /api/admin/llm-outage` also
  returns `accountantKeyHolds` for the bar. The admin audit masks the body's
  `apiKey` (`audit/redact.ts`) and adds the slot and the hint from
  `res.locals.auditDetail`. UI: `web/src/components/admin/AnthropicKeysCard.tsx`
  on the accountant page, one line in `OutageBar.tsx`, one line in the call
  modal. Notes for the owner: create both keys in an Anthropic workspace used
  for that accountant only; a separate workspace does not share the prompt
  cache with the generic key; two keys in one workspace fail together on a
  credit or limit problem; a stage whose backup model is on another provider
  still runs there, on that provider's shared key, when both Anthropic keys
  fail. Tests: `tests/dedicatedKeys.test.ts`,
  `tests/accountantAnthropicKeys.test.ts` (`npm run test:db`).
- **Fallback mark + fallbacks page** (openspec `fallbacks-dashboard`):
  when a stage's primary model does not serve a call and the backup takes it
  (`runWithBackup` / the held route in `llm/llmCall.ts`), the backup's
  `llm_calls` row carries `fallback_from_model`, `fallback_from_provider`
  and `fallback_reason` (`'status 400'`, `'timeout'`, `'network'`,
  `'error'`, `'provider held'`; migration 081, `fallbackLogOf` in
  `llm/wireRequest.ts` builds the backup call's log context, the primary's
  error row stays unmarked). 081 backfilled client calls from their
  `fallback_model` trace steps; client-less fallbacks before 081 stay
  unmarked. The admin "נפילות לגיבוי" page (`#/fallbacks`, after versions,
  `web/src/components/admin/AdminFallbacks.tsx`) calls
  `GET /api/admin/llm-fallbacks?days=7|30|90` (absent = all; `requireAdmin`;
  `src/api/llmFallbacksAdmin.ts` → `db/queries/llmFallbacks.ts`, one grouped
  query that skips `outage_probe` → the pure `src/analytics/llmFallbacks.ts`
  `summarizeFallbacks`, `tests/llmFallbacks.test.ts`): per model, calls aimed
  at it (its own unmarked rows + held-provider fallbacks that never reached
  it), fell back, share, failed without backup, backup answered/failed, by
  reason, by stage, and an "as backup" block; period remembered in
  `localStorage` (`admin.fallbacks.days`); a note names the first marked
  row's date when older rows are in the period. The call modal shows
  "גיבוי עבור <model> (<reason>)" on a marked row. Production needs 081.
- **WhatsApp numbers are per instance** — `wa_senders.agent_instance_id`
  UNIQUE (migration 021): each agent instance that uses WhatsApp gets its own
  dedicated Twilio number, assigned by an admin (AdminDashboard agents section
  or `POST /api/admin/wa-senders`). The admin panel can also auto-buy one
  (`POST /api/admin/wa-senders/provision`, `src/twilio/provision.ts`): it
  purchases a US number and registers it as a WhatsApp sender under
  `TWILIO_WABA_ID` — no Twilio-console step. The sender profile carries the
  **display name the admin chose in the buy modal** (`BuyWaNumberModal`,
  prefilled by `GET /api/admin/wa-senders/:id/display-name-default` with
  `defaultSenderDisplayName`: the accountant's Hebrew name, else their
  account name, plus `by <TWILIO_WA_SENDER_NAME>` under the platform WABA;
  stored in `wa_senders.display_name`, migration 065, shown under the number;
  Meta reviews it and the platform never changes it — rename = release and
  buy again) and a **profile picture resolved in three levels** (`src/storage/logos.ts`): the instance's own icon
  (`agent_instances.logo_blob_key`, migration 061, uploaded on the admin
  agent page), else the app logo an admin uploaded on the admin Settings page
  (`app_settings` key `app_logo_blob_key`), else the built-in
  `web/public/petal-seal.png` (rendered from the SVG by
  `scripts/renderPetalSeal.mjs`; the app logo never changes the web app's own
  favicon/brand mark). Uploads (`PUT/DELETE /api/admin/app-logo`,
  `PUT/DELETE /api/admin/agents/:id/logo`, `src/api/logoAdmin.ts`) are raw
  PNG/JPEG bodies ≤ 2 MB checked by magic bytes, stored in the blob container
  under `logos/<random>.<ext>` and served without a session by
  `GET /logos/:key` (`src/webhook/logoRoute.ts`; only the current key of a
  picture resolves, so a replaced one goes 404). Only a public https URL is
  sent to Twilio, so local dev skips the picture. Only buying a number and
  assigning one (`claimSender(phone, pictureUrl)`) point its inbound webhook
  at this environment — prod, sandbox and dev share one Twilio account, so
  whichever environment last claimed a number gets its replies; the same
  call sets the picture when it is missing or different, never the name. An
  icon upload pushes the picture to that agent's sender and an app-logo
  change to every sender whose agent has no own icon
  (`pushSenderPicture(phone, pictureUrl)`): profile logo only, the webhook
  is left as it is whatever it points at, and a Twilio failure there is
  reported but never undoes the save. Because the environments share the
  account but not a database, the number's **Twilio friendly name is the
  cross-environment ownership record** (`src/twilio/numberOwnership.ts`):
  buying and assigning name it `fiscalmind <instanceId> <agentType>` cut to
  Twilio's 64-character limit (`markNumberAsOwned`; the id goes first so
  only the type gets cut — older labels had the type first and arrive with
  a cut id, which the parser accepts), unassigning and deleting an
  accountant rename it `fiscalmind pool` (`markNumberAsPooled`), both
  best-effort. The pool list (`GET /api/admin/wa-numbers/orphaned`) flags a
  number `claimedElsewhere` when its name records an instance id (prefix
  lookup) that is not in this database; the
  pool modal and the Settings orphaned-numbers section show it greyed out
  with "in use in another environment" and no button, and assigning or
  releasing such a number answers 409. Inbound routing is by the
  `To` number → instance; outbound `from` is the client's instance's number.
  Since migration 046 an accountant can connect **their own WABA**
  (`wa_business_accounts`, one per user) from the workspace Settings →
  Integrations tab (`web/src/components/WhatsAppBusinessSettings.tsx`;
  account-level routes `GET/POST/DELETE /api/wa-business`): via Meta's
  Embedded Signup popup (`META_APP_ID` + `META_ES_CONFIG_ID`) or by pasting a
  WABA id already shared with Twilio. When present, `provision.ts` registers
  that accountant's new senders under their WABA instead of the platform one —
  their display name, their messaging limits, no platform WABA slot used.
  Existing senders are not migrated; the WABA applies to provisioning only.

## Backend (`src/agents/`)

`AgentTypeDefinition` (types.ts):

- `conversationModel`: `'scheduled_follow_up'` (plan → draft → delayed BullMQ
  send; collectors), `'immediate_reply'` (support agents, reserved), `'none'`
  (periodic agents, reserved).
- `planNextAction(ctx)` — one planning step for one client. Runs inside
  `setFutureMessage`'s generic wrapper (complete/paused guards, drafting stamps,
  failure recording) — keep that contract.
- `onInboundMessage(ctx, evt)` — reaction after the shared webhook half
  (routing, dedupe, attachment/media ingestion) stored an inbound message.
- `analyzeInboundFile?(ctx, file, body)` — content analysis; absent = files
  marked `unsupported`.
- `buildRouter?()` — agent-specific API routes composed into the workspace
  router (guard on `req.agentInstance.agent_type`, `next('router')` otherwise).

### Collector profiles (three agent types, one engine)

`CollectorProfile` (`shared/collectorProfileTypes.ts`) is everything the engine
needs to know about a collector agent type. `shared/collectorProfile.ts` holds
the map (`profileFor(type)`, `profileOrCapital(type)`); a client's profile is
read through its instance (`shared/clientWork.ts` · `profileOfClient`). The
type ids alone live in the leaf `src/agents/collectorTypes.ts`
(`COLLECTOR_AGENT_TYPES`, `isCollectorType`) for the DB layer and the scans.

| Field | Capital declaration (`declarationOfCapital/profile.ts`) | Annual report (`annualReport/profile.ts`) | Formless capital declaration (`capitalDeclarationFormless/profile.ts`) |
| --- | --- | --- | --- |
| `catalog` | `CAPITAL_DOCUMENT_CATALOG` (17 types) | `ANNUAL_REPORT_DOCUMENT_CATALOG` (26 types, keys prefixed `ar_`; the source documents of Form 1301, from `docs/annual-report-documents.html`) | the same object, `CAPITAL_DOCUMENT_CATALOG` |
| `promptTemplate` | the files of `declarationOfCapital/prompt/` | the files of `annualReport/prompt/` | 9 own files of `capitalDeclarationFormless/prompt/`, the other 11 sections are the capital declaration's own section objects |
| `tools` | `CAPITAL_TOOLS` (15, the shared tools of `DECISION_TOOLS` under the long names of `toolNames.ts`) | `ANNUAL_REPORT_TOOLS` (18, `annualReport/tools/`): long names, each with its own check; no cost or vehicle statement, plus the recorded answer, the next question and three reminder tools | the same object, `CAPITAL_TOOLS` |
| `stepRunner` | `'grouped'` — `plan.ts` · `executeTurn` judges the checklist calls of a step as one unit | `'standalone'` — `standaloneStep.ts` judges every call alone | `'grouped'` |
| `maxSteps` | 12 (`MAX_TOOL_TURNS`) | 60 | 12 |
| `followUps` | `'planner'` — the planner writes every message and picks its time | `{ everyDays: 7 }` — the planner only answers; code sends the first message and the weekly reminder | `'planner'` |
| `intake` | `'form'` — the questionnaire the client filled before the chat | `'questions'` — the office's fixed questionnaire, asked in the chat by code | `'conversation'` — no form and no fixed questions: the planner asks about the list in the chat, one subject per message |
| `work` | `'capital_declaration'` | `'annual_report'` | `'capital_declaration'` |
| `templatesFrom` | none | none | the `reopen` and `handoff` templates of `declaration_of_capital` |
| `questions` | none | `annualReport/questions.ts` (28 questions, some asked only after a certain answer or only of a married client; keys and option ids are stored, never rename one) | none |
| `forWorkHe`, `yearContextHe`, `dateRuleHe` | the 31.12 valuation date wording | the tax-year wording; no date rule | the capital declaration's |
| `features` | downloads, company clarification, chat-stated facts | downloads, company clarification | the capital declaration's |
| `fetchTypeKey` | identity | the fund sites' `pension_provident` / `study_fund` map to `ar_pension_provident` / `ar_study_fund` | identity |

**Groups and flavours** (openspec `agent-type-groups`). Every agent type is
in one group: the work the agent does for the office. The group of a collector
type is the `work` of its profile; `src/agents/collectorTypes.ts` holds the
same map for the database layer (`AGENT_TYPE_GROUPS`, `groupOfAgentType`,
`agentTypesOfGroup`, `otherFlavoursOf`), and the definition of a type carries
it as `group`. A type of a group with more than one type is a flavour of the
group: today the capital declaration group holds `declaration_of_capital`
("עם שאלון") and `capital_declaration_formless` ("ללא שאלון"); the annual
report is alone in its group and has no flavour name.

- **The accountant sees the group only.** An agent is stored with the name of
  its group when it is first turned on (`GROUP_INSTANCE_NAMES`,
  `defaultInstanceName` in `src/db/queries/agentInstances.ts`): "הצהרת הון"
  for both flavours. The home screen, the agent picker and the emails to the
  office show that stored name. The description on the home screen is the
  description of the group (`web/src/agents/groups.ts` · `groupDescription`).
  No screen of the accountant names a flavour or explains how two flavours
  differ; a flavour's screen may only offer different things (no
  questionnaire tab).
- **The admin sees the flavour.** `web/src/agents/groups.ts` ·
  `adminAgentTypeName(ui, t)` gives "הצהרת הון · ללא שאלון" for a type, and
  `adminAgentName(storedName, ui, t)` the stored name with the flavour name
  for an agent of an accountant. Every admin screen that names a type or an
  agent calls one of them; the list of accountants shows every turned-on
  agent with its flavour in the row. These functions, `flavourName` and the
  strings `agentFlavour…` / `adminFlavour…` are for `web/src/components/admin/`
  only: `tests/agentTypeGroups.test.ts` fails when another screen uses one, or
  reads the own `nameKey` / `descriptionKey` of a type. The workspace under
  "view as" is the accountant's screen and shows no flavour.
- **One turned-on flavour per group per accountant.**
  `agentInstances.tryEnableInstance(userId, agentType)` turns an agent on in
  one statement that runs only while no other type of the group is turned on
  for the user, behind an advisory lock on the user and the group, so two
  requests at once cannot both pass. A refusal writes nothing and returns
  `{ refused: 'group_flavour_on', onAgentType }`; the admin route answers
  `409` with `code: 'group_flavour_on'`. `enableInstance` is the same call for
  scripts and tests: it throws on a refusal. The dialog that turns an agent on
  does not offer a blocked type, and the admin page of a turned-off agent
  disables the control and says which flavour is on
  (`groups.ts` · `flavourThatBlocks`, `components/admin/FlavourNotes.tsx`).
  The rule is checked when an agent is turned on; it turns nothing off by
  itself.
- **Switching a flavour moves no client.** The admin turns one flavour off and
  the other on. The clients stay with the agent that was turned off and are
  with it again when it is turned on. Where the admin turns a flavour on, the
  screen says how many clients stay with a turned-off flavour of the group
  (`flavoursLeftBehind`; the client count comes with
  `GET /api/admin/accountants/:userId/agents`).
- **A new flavour** is a new agent type of the group: its profile's `work`,
  its row in both group maps, and its flavour name
  (`web/src/agents/groups.ts`, a string in `web/src/i18n.tsx`). A group of
  several types where one has no flavour name, or two share one, fails
  `tests/agentTypeGroups.test.ts`.

**The formless capital declaration** (openspec `capital-declaration-formless`,
`capital_declaration_formless`; the flavour "ללא שאלון" of the capital
declaration group, so its agents are named "הצהרת הון"). It is the
capital declaration for a client who filled no form: the same 17 document
types, tools (but for one own description), code checks, file checks,
downloads and ending. Every line of a
new client starts `unresolved`, and the planner settles the list by asking.

- **No form anywhere.** `shared/collectorProfile.ts` · `clientFillsForm(type)`
  is true only for `intake: 'form'`. The kickoff reads no form item
  (`formItemOfRow.ts` · `formItemOfRow`, also when the stored board mapping
  names a form link column), a test client stores no answers
  (`testClientSchema.ts` · `testClientFormAnswers`), the planner input has no
  `SUBMITTED QUESTIONNAIRE` section, and the type does not run the
  `questionnaire_schema_mapping` stage (`llmStagesOfAgentType`).
- **The interview is instructions, not code.** `prompt/interview.md` stands
  where the capital declaration has `online_questionnaire`. Its rules: one
  subject that was never clarified per message; the order of the list, but the
  client leads; every subject one answer settles is decided in that run; after
  each answer the planner chooses between asking for the document now, the next
  question, or both in one message; no stages, no summary, no approval; a file,
  a question of the client or a check result is handled first, then the open
  question is asked again. No code counts questions and there is no answers
  tab: an answer is a decision on the list, with the client's quote as evidence.
- **Shared and own sections.** `prompt/index.ts` names the 20 sections in
  order (`FORMLESS_PROMPT_SECTION_IDS`) and the 9 that are a file of its folder
  (`FORMLESS_OWN_SECTION_IDS`: `interview`, and own copies of `document_list`,
  `household`, `action_1_clarify`, `proven_facts`, `action_1b_update_list`,
  `scheduled_message`, `website_downloads`, `message_wording`). The other 11
  are the section objects of `CAPITAL_PROMPT_SECTIONS`, so a change of one of
  them reaches both types. **A change of a capital declaration section that has
  a formless copy is made in both files**, unless it is about the questionnaire.
  No section of the type may hold the word "שאלון": a shared section that gains
  it gets an own copy (`tests/capitalDeclarationFormless.test.ts` fails until
  then). The pinned text is `tests/fixtures/systemPrompt/capital_declaration_formless.txt`.
- **A text that names the questionnaire is not shared.** The rule covers every
  platform text a model receives in a call for a client of the type, not only
  the sections: the type words such a text itself, and the other agent types
  keep theirs, character for character. Today:
  - the input-safety rule: `prompt/conversation_input_safety.md`, the type's
    own text for the `input_safety` block (`FORMLESS_OWN_BLOCKS`, through
    `ownBlocks` of the profile, like the annual report's two own blocks). It is
    `shared/prompt/input_safety.md` without the questionnaire answers;
  - the vehicle tool: `capitalDeclarationFormless/tools.ts` ·
    `FORMLESS_OWN_DESCRIPTIONS` holds the type's description of `state_vehicle`,
    and `FORMLESS_TOOLS` is `CAPITAL_TOOLS` with that description. Every other
    tool is the capital declaration's tool object itself;
  - the marital status of CLIENT IDENTITY: `maritalStatusSourceEn: 'CRM card'`
    of the profile, read by `prompt.ts` · `maritalStatusText` ("married (CRM
    card)"); a spouse the admin typed for a test client of a type with no form
    is stored with the source `crm` (`testClientSchema.ts` ·
    `testClientSpouseSource`);
  - the text security screen: its instructions stay one text for every type
    (a security text must not exist in two copies), with the variable
    `{{typed_content}}`. The profile's `screenTypedContentHe` fills it
    ("הודעת צ'אט"); every other type gets `shared/screenTypedContent.ts` ·
    `DEFAULT_SCREEN_TYPED_CONTENT`, the phrase that names form answers too.
  **A change of `shared/prompt/input_safety.md`, or of the capital
  declaration's description of a tool that has an own description, is made in
  the own text too.** `tests/formlessModelTexts.test.ts` builds every such text
  (system instructions, tools, client identity, the screens, every stage, the
  document types, the texts of the code checks listed for the type) and fails
  for "שאלון", "questionnaire" or "תשובות טופס", for an own text that differs
  from its original in more than the questionnaire, and for another agent type
  whose text moved.
- **Templates.** The type has its own `intro` template
  (`capital_declaration_formless_intro`; it must not say that a questionnaire
  was filled). Its `reopen` and `handoff` templates are the capital
  declaration's rows, through `templatesFrom`:
  `profileTemplates.ts` · `loadTemplatesOfType(type)` loads the rows of both
  types and `templatePurpose.ts` · `templatesOfProfile` keeps the own rows, the
  unscoped rows and the named purposes of the other type. `plan.ts`,
  `handoffNoticeSend.ts` and `weeklyReminderSend.ts` read the templates only
  through it. A type with no `templatesFrom` gets its own rows, as before.
- **A reminder and the open question.** Inside the 24-hour window the planner's
  reminder repeats the one open question. After the window closed the reminder
  is the `reopen` template, which holds no question; the first free message
  after the client answers it repeats that question.
- **The rule that follows the work, not the type id.** `profile.work` says what
  the documents are collected for. The download rule that keeps only capital
  declaration files of a site
  (`documentFetch/keepCapitalDeclarationFiles.ts` · `keepsOnlyCapitalFilesFor`)
  and the 31.12 check of the AI tests read it, so both capital declaration
  types get them.
- **Settings.** Migration 124 copied the capital declaration's models, backup
  models and cache lifetime to the type (without the questionnaire mapping
  stage) and set its judge mode to `record_only`. The code checks of the
  capital declaration name both ids (`CAPITAL_ONLY` in
  `shared/codeCheckEntries/`); the questionnaire mapping checks stay on
  `declaration_of_capital`.
- **Web.** `web/src/agents/capitalDeclarationFormless.tsx`: the capital
  declaration's tabs without the questionnaire tab, a board mapping with no
  form link column, and a test client form with no questionnaire answers.
- **AI tests.** Eight planner cases `fl_01`…`fl_08` in
  `evals/cases/planner.json` (`agent_type: "capital_declaration_formless"`),
  played by `evals/capitalRun.ts` like every capital declaration case.

**The annual report's tools** (openspec `annual-report-planner-tools`). Each
tool is one file part in `annualReport/tools/`: its name, description,
parameters and `check`, which looks only at the call's own parameters and the
state of that moment.

- A document is added with `add_required_document_to_client_list` (one call
  per document; on an open line the line becomes that document), a type is
  closed with `mark_document_type_as_not_required`. Neither needs the other.
  A second document with the same type and name is refused, with the id of the
  one on the list.
- `standaloneStep.ts` runs one step: answers, list, files, office question,
  reminders, download, then the ending. Each call is judged on what the calls
  before it left. A refused call changes nothing and stops nothing.
- The files of one step are one group: one company split, one batch of checks,
  an own verdict for each call.
- A call that ends the run (the two messages, the next question, finish,
  decline, end without a message) must be the only call of its step. Beside another call it is
  refused and nothing is sent.
- `nextStep.ts` adds a `NEXT STEP:` line to a result in four cases: an answer
  whose lines are still open, a rejected file, a question to the office, and
  nothing left open. It is advice; the checks hold without it.
- The engine works with the shared name of a tool (`sharedNameOf`); the model,
  the trace and the audit row carry the long name (`calledName`,
  `annualReport/tools/names.ts`; for the capital declaration
  `declarationOfCapital/toolNames.ts`). The long names are stored, never rename
  one. A name can exist in both agent types: it then stands for the same
  shared tool in both.
- `evals/annualRun.ts` is the same step runner with the client in memory, so
  the AI tests judge with the live checks.
- The declaration of capital has the same in the AI tests since 2026-12-24
  (openspec `planner-answer-tools`): `evals/capitalRun.ts` judges every turn
  the way `executeTurn` of `plan.ts` does (the same judge functions, in the
  same order), writes what a turn accepted to the rows in memory, and answers
  each call with the text the app writes. A required decision sent one turn
  before its items is refused there as in the app. Keep the two in step: a
  change of how `executeTurn` judges or applies a turn is also a change of
  `capitalRun.ts`.

**Fixed messages of the annual report** (openspec `weekly-reminder`). The
planner runs only when something waits for an answer. Everything else is code:

- `weeklyReminder.ts` holds the pure rules: `nextStep` (answer / intro /
  reminder), `reminderTime`, `answerSendAt`, `judgeCreateReminder`,
  `judgeRemoveReminder`, `judgeStopReminders`, `fixedMessage`. `weeklyReminderSend.ts` is the database wiring.
- The two texts are approved templates of the type: purpose `intro`
  (`annual_report_intro_v3`) and purpose `reopen` (`annual_report_update_v2`). With
  one missing, nothing is sent and the client shows the failed state with the
  reason (`clients.draft_failed_reason`) and a retry.
- A silent client is reminded 7 days after the last delivered message, in
  working hours (Sunday to Thursday, 09:00-17:00, no holiday). A client message
  cancels the waiting reminder, and its row is deleted.
- Three planner tools change that, and none of them ends the run or carries a
  text: `create_future_reminder(when, reason)` (one per client,
  `clients.next_reminder_at` + `next_reminder_reason`; the same fixed text at
  that time, no weekly reminder before it; it stays until it is sent, replaced
  or removed, also when the client writes), `remove_future_reminder(reason)`,
  and `stop_weekly_reminders(reason)` (only while an office question is open:
  `team_questions.weekly_stopped_reason`; cleared at the start of every planner
  run, and it ends with the question). The endings say nothing about reminders.
- A retry keeps the reminder's time; only "write now" on a waiting agent plans it
  for the next moment inside working hours. The reminder has no redraft control.
- An answer takes no `send_at`: at once inside the 24h window, else at the next
  moment inside working hours.

Rules that keep the two types apart:

- Type keys are unique across the catalogs; `getCatalogType` and the paper
  lookups search every catalog, while a listing (seed, prompt sections, the
  file-classification schema) takes the profile's catalog.
- The capital declaration's system prompt and tool list are pinned byte for
  byte by `tests/capitalPins.test.ts`: a change for the annual report must not
  move them (the provider prompt cache depends on it).
- A `wa_templates` row belongs to one agent type (`agent_type`); the annual
  report has its own `intro` / `reopen` / `handoff` templates and is never
  offered a capital one. With no `intro` template the first cycle fails loudly.
- Annual report types have no type module in `documentTypes/`: a file is
  checked with the generic verification (legible, expected type, identity).
- Website downloads work for both types: a provider finds a list item by its
  name, so the annual report item names carry the words the providers look for
  ("106", "פנסיה", "גמל", "השתלמות").

**The annual report's lists** (openspec `annual-report-real-documents`,
2026-12-10): every document type except the catch-all `ar_other` is decided
by exactly one question (`decides`; pinned by `tests/collectorProfile.test.ts`),
so a "no" settles all the types of a question at once. The catalog holds only
source documents the client has; forms the office fills are never an item. A
fund certificate is asked only for deposits the client made privately (not
through an employer). A fact with no paper (assets abroad, who keeps the
books, the rent received) stays in the answer text. Rare cases (kibbutz,
trust, solar roof…) go to the tax advisor with `ask_team` and come back as an
`ar_other` item. No question and no prompt line holds a money threshold.
Item names: "106" only on `ar_form_106` / `ar_pension_106` (the tax authority
download), "פנסיה" / "גמל" / "השתלמות" only on the two fund types (the fund
sites) — `tests/annualReportFetch.test.ts`. A tax authority download with
several Form 106 items ties each form to the item that names its employer or
pension payer (`documentFetch/fetchedRows.ts` · `fetchedTargetRow`), else to
the first matching item as before.

**Intake questions** (`intake: 'questions'`): code sends the questions one
by one with buttons, a list or a form, and stores an answer the client chose
with no model call; the planner reads only what the client writes in their own
words (`docs/pipeline.md`, part J). The list holds 28 questions (openspec
`split-employee-pension-question`, 2026-12-20). Seven subjects are asked about
one person at a time: work as an employee, a pension, a business, deposits as
self-employed, private life insurance, securities and grants each have a
question about the client and, for a married client, a question about the
spouse directly after it (keys `spouse_...`). So each document type is decided
by the answers about it, for both persons (`TYPE_WANTED_BY`): a "yes" to the
work question keeps only the employer's Form 106 open, and a "yes" to the
pension question only the pension payer's. Seven other questions (the three
about rent, income from abroad, a sale of an asset, tax credits, other income)
are one question for both, with a second text for a client who is not married
(`textAloneHe`). A yes-or-no question opens with "האם". The two combined
work-or-pension keys are retired (`RETIRED_QUESTION_KEYS`): an answer stored
under one counts nowhere. The answers live in `client_answers`
(migrations 093 and 104: one row per client and question — the readable
answer, the chosen option ids, the free text, `tap` or `text`, the quote, the
message it came from). The planner sees them in the INTAKE QUESTIONS AND
ANSWERS section and stores one with `record_answer`. After the last question
the client gets a summary (`summaryText`: a question with offered answers
shows its chosen options only — what was added to the answer stays in the
stored answer, the answers tab and the PDF; a question with no options shows
its text, cut at 80 characters); the approval (`clients.questionnaire_approved_at`)
marks the types the answers rule out as not required, and only then the
documents are collected. The forms of the questions with several answers are
made by hand in WhatsApp Manager and registered per WhatsApp Business Account
on `#/agents/annual_report_assistant/forms` (`wa_question_forms`); without a
form the answers are numbered in the text. The same numbered text is sent when
the whole text is longer than WhatsApp allows with a control (1,024
characters, `CONTROL_BODY_MAX`): with 28 questions the longest summary has
1,280, so it goes out as a plain text that ends with "1. הכל נכון" and
"2. צריך לתקן", and the client answers with the number or in words
(`askWith`; `replyMax` keeps the planner's reply before it short enough for
a plain message of 1,600). `GET /clients/:id/answers` serves
every question asked of this client with its answer and the state of the
questionnaire (`annualReport/answersView.ts`); it answers 404 for a type
without questions. The web shows it as the "answers" tab
(`components/AnswersCard.tsx`), which replaces the admin-only questionnaire
tab for this type.

`GET /clients/:id/answers.pdf` serves the same answers as a designed PDF file,
from the button "הורדת PDF" of that tab (openspec `questionnaire-pdf`). The
access rule is the one of the answers route. The file is made at every
download and stored nowhere, without an AI call.
`annualReport/answersPdf.ts` holds the texts (`answersPdfContent`) and the
drawing (`buildAnswersPdf`, plain data in and bytes out); the topics it groups
the questions under are `QUESTION_TOPICS` in `annualReport/questions.ts`.
`src/pdf/rtlText.ts` puts Hebrew, English, numbers and brackets of a line in
their order, because a PDF has no reading direction of its own. The fonts are
in `src/pdf/fonts/`; `npm run build` copies them beside the compiled code.

**Agent prompts are plain Markdown files**, not inline strings, and **every
section of the system instructions is its own file** (openspec
`admin-agent-type-page`). The template of an agent type is the folder
`src/agents/<type>/prompt/`: one `<sectionId>.md` per section, in the order of
the list in `prompt/index.ts`; the planner sends them joined with one blank
line (`joinPromptSections`). The three blocks that are one section each and
the same for every type are `src/agents/shared/prompt/scheduling_contract.md`,
`input_safety.md` and `calendar.md`; the code only fills in what changes (the
platform section names, the dates of the calendar). A type may word the first
and the last of them itself (`CollectorProfile.ownBlocks`): the annual report
does, in `annualReport/prompt/reply_contract.md` and `reminder_calendar.md`,
because its planner picks no `send_at`. Four blocks of the
planner's input have a static format, so their wording is a file there too:
`run_context.md`, `client_identity.md`, `intake_status.md` and
`collection_deadline.md` (`INPUT_BLOCK_TEXTS`; the section builders in
`prompt.ts` only compute the values, and `INPUT_TEXT_VARIABLE_INFO` describes
each variable for the admin's variables tab). Files use
`{{placeholder}}` substitution and are loaded at module init by
`src/agents/shared/promptFile.ts` (`loadPromptSections` / `renderTemplate`),
so a missing file stops the boot. tsc does not copy them — `npm run build`
runs `scripts/copyPromptAssets.mjs` to place them in `dist/src`; keep new
prompt text in .md files, never in template literals.

**Section ids are stable.** The id of a section is its file name without
`.md`, and the admin's section links use it:
`#/agents/<agentType>/prompt/<sectionId>` opens the agent type screen on that
section, and the same link pasted into a Claude session names the file
(CLAUDE.md, "Section links"). Do not rename a section file without intent —
old links stop working. To add a section: add the `.md` file and its id to
the list in `prompt/index.ts` (`tests/promptSections.test.ts` fails on a file
the list does not name, and on a section after the opening that does not
open with a `**bold title**`). A section with the same role keeps the same id
in every agent type.

**Blocked-day send guard**: the prompts tell the scheduling agents not to send
proactive messages on the Israeli weekend or on chag/erev chag, but that is
enforced in code, not trusted to the LLM: every planner passes the decision's
`send_at` through `rollBlockedSendAt` (`src/agents/shared/sendAtGuard.ts`) —
when the client has been silent for over 24h (i.e. the message is proactive,
not a reply in an active conversation), a send landing on Friday, Saturday, a
chag, or an erev chag rolls forward day by day to the first allowed day at
the same wall-clock time. Chag days come from `@hebcal/core` (Israel
calendar, yom tov only — chol hamoed/Chanukah/Purim stay open) via
`src/agents/shared/jewishHolidays.ts`, which also feeds the חג/ערב חג marks
in the calendar at the end of the planner's system prompt (it changes at local
midnight, so every call of one day reads it from the provider cache — openspec
`planner-prompt-caching`). New scheduling planners must
apply the same guard.

**Planner input order and prompt caching** (openspec `planner-prompt-caching`,
`llm-call-cache-usage`). A provider cache matches from the first byte forward,
so `buildPrompt` orders the input by how often each part changes:

1. `MESSAGE THREAD - EARLIER MESSAGES` — every delivered message up to and
   including the agent's last delivered one (`splitThreadAtLastOutbound`),
   each with the files that came with it under its text (`filesByMessage`,
   openspec `planner-files-under-messages`): the stored files with their
   content analysis and the files that could not be stored. It only grows at
   its end, so a later run repeats it byte for byte. The file lines are the
   only thing here that can change after delivery (an analysis that finishes
   late, a split PDF, a match that is set or dropped): the input then shows
   the current lines, and the cache is written again from that message on,
   once. There is no FILES section; on production 91% of its text was the
   same from call to call and all of it was written to the cache every time.
2. The stable sections (openspec `planner-per-run-cache-mark`) — CLIENT
   IDENTITY, INTAKE QUESTIONS AND ANSWERS (annual report only), REQUIRED
   DOCUMENTS, INTAKE STATUS, WEBSITE DOWNLOADS, QUESTIONS TO THE TEAM
   (openspec `status-after-lists-and-team-questions-name`: the intake status
   is a summary of the two lists, so it stands after both; the questions to
   the team are a separate topic and stand last). They change only when the client's record
   changes, never with the clock, so a run where the record did not change
   repeats them byte for byte. WHATSAPP TEMPLATES (openspec
   `whatsapp-templates-own-block`) is the list of approved templates, apart
   from WHATSAPP CHANNEL: it is the same for every client of the agent type
   and changes for a client once, after the first contact, so it is sent
   before the earlier messages, directly after DOCUMENT TYPE REQUIREMENTS
   and before COLLECTION DEADLINE (group `fixed`). COLLECTION DEADLINE is not one of them (openspec
   `deadline-before-earlier-messages`): its days-left number changes once per
   UTC day, at night, so it is sent before the earlier messages, directly
   after DOCUMENT TYPE REQUIREMENTS (group `daily` in `PLANNER_INPUT_LAYOUT`).
   A new day rewrites the cache from that block on, once, at a time when the
   calendar of the instructions ends the cached request anyway.
3. The volatile sections — FILE CONTENT VERIFICATION RESULTS (only while a
   verification result waits for a delivered message), WHATSAPP CHANNEL (the
   time the 24h window closes), RUN CONTEXT (clock). They change on most
   runs; RUN CONTEXT changes on every run and is last. A new section
   goes in the stable list only if it shows no fact that depends on the time
   of the run; the deadline is the only exception.
4. `MESSAGE THREAD - NEW MESSAGES` — what the client wrote after the agent's
   last message, then "Decide the next action now.". The model reads what it
   must answer last.

Two fixed sections come before the earlier messages, inside the cached start:
`SUBMITTED QUESTIONNAIRE` (when one is stored), then
`DOCUMENT TYPE REQUIREMENTS` (openspec `planner-static-type-requirements`).
The second holds the requirements paragraph ("דרישות הסוג") of every document
type of the catalog, once per type, in catalog order
(`buildTypeRequirementsSection`). A REQUIRED DOCUMENTS line no longer prints
the paragraph; it points to its type's entry (`typeRequirementsReference`,
under the condition of `typeKeyNeedingRequirements`). The section depends on
the tax year only: it shows the whole catalog (17 types, about 5,300
characters), not only the client's types, so it never changes between two
calls of a client and nothing is stored per client. Only a deploy that
changes the catalog changes it. The section is not in `PLATFORM_SECTIONS`
and the system instructions do not mention it: the section's opening line and
the reference on the document line explain the link.

The input stays one string for every provider. `Prompt.inputBlocks` carries
the block cuts (one block per earlier message, one block for the stable
sections, one block for the volatile sections and the new messages) and
`cacheBoundaries`: the index of the last earlier block (when an earlier
message exists) and the index of the stable block. Only the Anthropic adapter
uses it: `cacheMarksOf` (wireRequest.ts) puts up to four marks on a planner
request (the provider's limit) — the instructions, the end of the earlier
conversation and the end of the stable sections with the admin's lifetime,
and the end of the newest message of the tool loop with 5 minutes (it moves
every turn, so turn N+1 reads everything turn N sent). A stored copy ends at
a block border and a mark looks back at most 20 blocks, which is why the
earlier conversation is one block per message, why its closing fence is in
the block after it, and why the stable block ends exactly where its last
section ends. OpenAI and Gemini cache by prefix on their
own and need no mark. On OpenAI a later turn of the tool loop continues the
previous response (`previous_response_id`): the server keeps the input and
the model's answers, but not the instructions, so `openAiBodyOf`
(llm/openai.ts) sends the same instructions again on every turn (openspec
`openai-loop-resend-instructions`). Without them the model works without its
rules from turn 2 on, and the start of turn 2 (tools, then input) differs
from the start of turn 1 (tools, instructions, input), so nothing after the
tools is read from the cache. Because one call can write with both lifetimes,
`llm_calls` keeps the cache-write tokens and their rate per lifetime
(migration 086: `cache_write_5m_*`, `cache_write_1h_*`; `cache_write_tokens`
stays the total and `cache_ttl` the lifetime asked for on the instructions).

**Immediate replies** (openspec `reply-send-asap`): a follow_up may answer
`send_at: "asap"` instead of a time — the prompt allows it only for a reply
to a client who is active right now and waiting (including the reply after
verification); reminders, proactive messages and "I'll get back to you"
cases keep an explicit time. The code, not the model, then picks the time:
`resolveSendAt` (`src/agents/shared/sendAtGuard.ts`) turns `asap` into
now + 1 s and `scheduleReply` continues exactly as for a model-chosen time,
so every send-time gate (review mode, held first message, the 24h-window
check in the worker) applies unchanged. The guard above passes `asap`
through untouched. The `send_whatsapp_text` / `send_whatsapp_template` step (`send_reply` on older trails) records the picked time in
`send_at` and `requested: 'asap' | 'time'`.

**One planner run per client turn** (openspec `inbound-turn`): WhatsApp
delivers the text and each file of one client turn as separate webhooks, so an
inbound webhook never runs the planner itself. The webhook half wraps its work
in `withInboundInFlight` (`src/orchestration/inboundTurn.ts` — a per-client
Redis counter plus a last-inbound stamp), cancels the outdated pending send at
once, stamps `processing_since` (openspec `turn-activity-states`; the planner
later stamps `drafting_since`), and the agent's `onInboundMessage` ends with
`requestReplan(clientId)` — a delayed BullMQ job `replan-<clientId>` that every
further webhook of the client pushes `INBOUND_QUIET_SECONDS` (15) into the
future. The job (`src/queue/replanWorker.ts`) plans only when the turn is
settled (`inboundTurnRules.ts`: no handler in flight, no recent
`analysis_status='pending'` file row, quiet window passed); otherwise it looks
again every 2 s and plans anyway after `INBOUND_MAX_WAIT_SECONDS` (300, logged
as a warning). An inbound that lands while the planner runs leaves a dirty
flag and the same job plans again after the quiet window. Not deferred: the
document-fetch OTP fast path (returns before `requestReplan`) and the fixed reply
to a blocked message. Worker boot re-requests a lost job for clients with a
recent `drafting_since` or `processing_since` and nothing scheduled (`recoverLostReplans`). New
inbound reactions must call `requestReplan`, never `setFutureMessage` directly.

**Inbound files are fetched with a retry, and a lost file is a trace step**
(2026-09-24, openspec `inbound-files`): both channels go through
`src/webhook/ingestInboundFile.ts` (production wiring of the pure
`ingestInboundFileCore.ts`). Fetch from the provider + blob upload +
`client_files` insert are retried as one unit (`ingestRetry.ts`:
`INGEST_ATTEMPTS` = 3 attempts, pauses 2 s / 8 s, every error retried — both
steps are idempotent: deterministic blob key, insert unique on the provider
attachment id). Analysis runs once, outside the retry. A file that fails every
attempt is logged and recorded as `file.ingest_failed` (severity warning,
actor system, target the inbound message row; detail: `channel`,
`providerAttachmentId`, `index`, `contentType`, `fileNameHint` — the WhatsApp
caption / email attachment name —, `attempts`, `error`), so it shows in the
admin trace like any code step. The planner is told too: `plan.ts` loads the
client's `file.ingest_failed` rows, drops those whose attachment id is now in
`client_files` (a Twilio redelivery or a manual re-ingest stored it), and
`filesByMessage` prints under that message, in the message thread
of the input, "Attachments the client sent … the platform could NOT store …
ask the client to send them again" (`lostFiles.ts`). Before this, a lost download was one `logger.error` line
and the model guessed from the caption that "the file did not arrive".

Dispatch seams: `src/orchestration/setFutureMessage.ts` (generic dispatcher),
`src/webhook/onInbound{Email,WhatsApp}.ts` (reaction half),
`src/webhook/analyzeStoredFile.ts`, `src/agents/resolve.ts`
(`loadAgentContext(client)` → instance + definition + accountant).

Shared infrastructure (agent-agnostic, reuse as-is): Resend/Twilio transport,
`messages` table, BullMQ delayed-send queue + `scheduled_jobs` +
`withClientLock`, Azure blob storage, Gemini plumbing (`src/llm/`), auth /
tenancy / admin impersonation / monday token auth.

## API

- `GET /api/agents` — caller's enabled instances.
- `/api/agents/:agentId/...` — the agent-scoped workspace (clients, emails,
  files, dashboard, SSE); `resolveAgentInstance` middleware sets
  `req.agentInstance` (404 on other users' or disabled instances). The
  client read's `nextScheduled` carries `reviewPending` (the draft awaits
  admin approval) and `heldAt` (the worker already held it at its time)
  for every viewer — the timeline badge and the send-now refusal read
  them (`src/orchestration/reviewWait.ts`, openspec `review-wait-visibility`).
  The client read also returns `teamQuestions` (newest first) and every
  roster row carries `openTeamQuestion` (addressee + time, or null);
  `POST .../clients/:id/team-questions/:questionId/close` with
  `{ how: 'answered' | 'handled_outside', text? }` closes one (400 blank
  answer, 404 wrong client, 409 already closed) and is on the staff viewer's
  allow-list (openspec `team-questions`).
- Same three shapes under `/api/monday/app/...` (monday sessionToken auth).
- Account-level (not agent-scoped): `GET /api/mailbox` (`src/api/account.ts`)
  — read-only status of the legacy account mailbox; there is no
  accountant-facing claim anymore (addresses are per-instance and
  admin-assigned; grandfathered instances without one still send from the
  account mailbox — `resolveSenderMailbox` in `src/agents/instanceEmail.ts`
  encodes that fallback). `/api/wa-sender` is agent-scoped (workspace router):
  the instance's own dedicated number.
- Admin: `GET/POST /api/admin/accountants/:userId/agents`,
  `DELETE .../agents/:agentType` (disable = flip `enabled`, never delete).
  Activation of a type that emails clients (has `emailSuffix`) is email-gated:
  the first enable must carry `emailLocalPart` (the admin picks it with the
  accountant in the activation modal; a re-enable keeps the existing address).
  Types with `collectsTaxYear` (none today — the declaration year is per
  client) are year-gated
  the same way: the first enable must carry `taxYear` (the modal prefills the
  last concluded year), stored in `agent_instances.tax_year` (migration 042 —
  a column, not `settings`, because the accountant-facing settings PUT replaces
  that JSONB wholesale) and changeable later via
  `POST /api/admin/agent-tax-year`. `resolveTaxYear`
  (`src/agents/shared/taxYear.ts`) falls back to the last concluded year when
  unset (legacy instances from the auto-provisioning era). The year feeds the planner prompt
  (`{{tax_year}}` placeholder), the file analyzer (year-mismatched annual
  documents must not match), and new document-fetch sessions (external sites hold
  multiple years).
  There is deliberately NO auto-derivation of instance sender addresses
  anywhere — `POST /api/admin/agent-emails` (also modal-confirmed in the UI)
  is the only other way an instance gets or changes its address;
  `GET/POST /api/admin/wa-senders`, `DELETE /api/admin/wa-senders/:agentInstanceId`
  (per-instance number assignment).
  Per-call LLM observability (049, `src/api/llmAdmin.ts`):
  `GET /api/admin/agents/:agentInstanceId/clients` (instance roster),
  `GET /api/admin/clients/:clientId/conversation` (the full thread, drafts and
  held rows included — the admin conversation viewer),
  `GET /api/admin/llm-calls` + `GET /api/admin/llm-calls/:id` (the per-call
  log browser, payloads only on the detail route).
  Model testing (110 + 112, openspec `admin-model-comparison` and
  `model-comparison-checks`; screen "בדיקת מודלים" at `#/compare`,
  `#/compare/<callId>`, `#/compare/<callId>/<runId>` (one saved run shown) and
  `#/compare/checks/<model>[/<checkKey>]`, after the LLM calls tab,
  `web/src/components/admin/AdminCompare.tsx`). Every answer of a model is
  graded ON ITS OWN against a fixed list of rule checks, and every model gets
  a score over the answers it gave. **Nothing sets two answers, or two models,
  against each other**: there is no "equal / not equal" verdict on any screen
  or route.
  Reruns make the answers. The admin loads a planner call by its link and
  sends the stored request of one of its turns
  (`llm_calls.sent_bodies[turn - 1]`) again with ONLY `model` replaced
  (`rerunBodyOf`, `src/llm/callRerun.ts`). Routes, all `requireAdmin`:
  `GET /api/admin/llm-calls/:id/rerun-options` (can it be rerun, how many turns
  store a request, which models), `POST /api/admin/llm-calls/:id/rerun`
  (`{ model, turn }` → the saved run; 409 with `reason`, 400, or 502 with the
  provider's text), `GET /api/admin/llm-calls/:id/reruns` (a call's saved
  runs, each with the `grade` of its answer),
  `GET /api/admin/llm-call-reruns/:runId` (one saved run, below).
  Rules of a rerun (`executeRerun`): planner calls of Anthropic only, on the
  Anthropic models of the model list; sent once through `sendAnthropicBody`
  with a 180 s limit, no retry and no backup model; on the platform's own
  `ANTHROPIC_API_KEY`, never an accountant's dedicated key; no tool runs,
  nothing reaches the client and the planner is not woken. An answered rerun
  is one row of `llm_call_reruns` (answer, tokens, prices and cost at run time,
  duration, admin; deleted with its call) — it is NOT a row of `llm_calls`, so
  the usage screens, the client's cost, cost per version and the spend cap do
  not count it. Every rerun that reached the provider also records the audit
  event `admin.llm_call_rerun` (no client id, so it is not in a client's
  trace). Production needs migration 110.
  Runs of one call, one turn and one model are numbered by time, the oldest
  is 1 ("run 2 of 3", shown only when there is more than one): computed, not
  stored — `NUMBERED_RUNS` in `llmCallReruns.ts` for the lists (`runNumber`,
  `runsOnModel`) and `runNumbersOf` in `callLink.ts` for the inner screen.
  `GET /api/admin/llm-call-reruns/:runId` returns one saved run in one answer,
  `{ run, call, original, checks }`: the run with its numbers and `grade`,
  the call's date, client name, model and number of turns, `original` — the
  original answer of the run's turn without tool results, in the format of
  `run.response` (`originalAnswerOfTurn`) — and `checks: { version, original,
  rerun }`, the saved check result of each of the two answers (null while it
  has none). It is what a Claude Code session reads for a pasted link (see
  "Comparison links" in `CLAUDE.md`).
  The older judgment of a run ("equal enough" / "not equal", migration 111)
  is REMOVED: its route, its list and summary routes, `executeJudgment` and
  its screens are gone. The four columns of `llm_call_reruns`
  (`judgment_verdict`, `judgment_reason`, `judged_at`, `judged_by`) and the
  old audit events `admin.llm_call_rerun_judged` stay in the database and are
  read by nothing.
  Rule checks (112): the fixed, versioned list is `ANSWER_CHECKS`,
  `ANSWER_CHECKS_VERSION` in `src/llm/answerChecks.ts` (version 1 = 4 code
  checks + 8 judge checks; a changed list needs a new version, and an answer
  whose result is of an older version waits again). The same list runs on a
  rerun's answer and on the original answer of the same turn. Four results:
  `passed`, `failed`, `not_applicable`, `undecided`.
  The app computes the code checks (`codeChecksOf`: tool calls fit the tools
  of the request, one ending call and nothing after it — the ending tools are
  the call's own `request.continuation.terminalTools` — every id is in the
  request, the send time is "asap" or later than the local time of the RUN
  CONTEXT block) from `sent_bodies[turn - 1]` and the answer only. **The app
  calls NO model for the checks.** The judge checks are answered by a Claude
  Code session in the admin's signed-in session (project skill
  `.claude/skills/judge-comparisons`, "Checks links" in `CLAUDE.md`): one
  fresh subagent per answer, which never learns the model's name or another
  answer of the turn. Routes for the session, all `requireAdmin`
  (`src/api/answerChecksAdmin.ts`):
  `GET /api/admin/llm-call-checks/waiting?model=&limit=` (answers with no
  result of the current version, of one model or of all; `runId: null` = the
  original answer, listed once per turn and only for a turn with a saved run),
  `GET /api/admin/llm-call-checks/request/:callId/:turn?part=instructions|input[&page=N]`
  (the stored request as plain text; with `page`, page N of at most 40,000
  characters after a first line `PAGE N OF M`, because a judge's reading tool
  returns a limited amount of text per read),
  `GET /api/admin/llm-call-checks/answer/:callId/:turn[?runId=]` (one answer
  with the questions and the version; no model name),
  `PUT` on the same address (`{ version, judge, results: [{ key, result,
  note, evidence }] }`, exactly one entry per judge check; 404 unknown answer,
  409 another version, 400 bad entries). `executeWriteChecks` tests the
  entries, turns a failure whose quote is found neither in the answer nor in
  the request into `undecided`, adds the code checks and saves all twelve as
  one row of `llm_call_answer_checks` (one row per answer: `run_id` NULL =
  the original answer of `call_id` + `turn`; `results` JSONB; a second write
  replaces the first and clears `reviews`; deleted with its run or call), with
  the audit event `admin.llm_call_answer_checked` (no client id).
  `PUT /api/admin/llm-call-checks/:id/reviews/:key` (`{ right: true | false |
  null }`) is the admin's mark on a judge check that passed or failed; a
  result marked wrong counts as the opposite result everywhere.
  Grade and score (`gradeOf` in `answerChecks.ts`; SQL in
  `src/db/queries/llmCallAnswerChecks.ts`). The test set is: the answer of
  every saved run, and the original answer of every turn that has a saved run
  (once per turn). An answer belongs to the model that GAVE it — the run's
  model, or the call's model for an original answer. Its grade is `failed`
  when at least one check counts as failed (marks counted), `passed` when
  none does (`not_applicable` and `undecided` never fail an answer), and
  `waiting` while it has no result of the current version. A model's score is
  "passed of judged" over all its answers, original answers and reruns
  together; waiting answers are counted apart. Routes for the screens:
  `GET /api/admin/llm-call-checks/models` (per model: `answers`, `judged`,
  `passed`, `waiting`, and `checks` — per check of the list that was decided
  for at least one of its answers: `passed` of `decided`), `GET /api/admin/llm-call-checks/calls?offset=` (the
  calls with a saved run, the call with the newest run first, 50 per page;
  a call comes ONCE, with `preview` — the first words of its original answer,
  `answerPreviewOf` — and `answers`: every answer of it in the test set with
  its model, its grade and the names of the checks it failed; `openRunId` is
  the run whose address opens the call or the answer),
  `GET /api/admin/llm-call-checks/model?model=` (the model's score, the
  judges, and per check: passed and failed out of decided, and the admin's
  agreement),
  `GET /api/admin/llm-call-checks/failed?model=&check=` (the model's answers
  that failed one check).
  The tab has three screens. Main screen `#/compare` (`CompareMain`): the link
  field (a call link, a bare id or a run link — `compareTargetOfText`; the
  call is checked before the screen is left), one score card per model
  ("26 of 40 answers passed every check (65%)", "N answers wait", one row per
  check — an emoji of its kind (a gear for a code check, a robot for a judge
  check), "9 of 10 (90%)" answers passed THAT check (`passPercent`: never 100%
  with a failed answer), green or red, the check's `explainHe` of
  `ANSWER_CHECKS` as an in-page tooltip on hover and on keyboard focus, a
  click opens the model's checks screen on that check — and a link to the
  model's checks screen) and one list row per CALL (`CallList`): ONE line, in columns
  shared by all rows (the list is one grid, a row is a subgrid) — the client's
  name, the first words of the original answer, one colored dot per answer of
  the call (its model, kind and failed checks on hover) and the time of the
  call. A row has no grade of its own; a click opens the call on its newest
  run. A call leaves the test set through `DELETE
  /api/admin/llm-calls/:id/reruns` (`executeRemoveFromTesting`, the "remove
  from testing" button of the inner screen, behind an in-app confirmation):
  ALL its saved runs are deleted with their check results, never one run
  alone; the call and the results of its original answers stay; audit action
  `admin.llm_call_test_removed`. Inner
  screen `#/compare/<callId>[/<runId>]` (`CompareDetail`): one call only — a
  link back, and two halves, the original answer on the left and the shown
  run on the right, with the model picker, the run button and the saved-run
  buttons. The two answers stand side by side only because the rerun is made
  there: each half carries the grade and the check results of ITS answer
  (`AnswerCheckCells`: a card per shown check with the review controls, one
  line for the others, "waits for a Claude Code session" when nothing is
  saved — no control runs a check). Both halves show cards for the SAME
  checks (`shownChecksOf`: a check that failed, was not decided or carries a
  mark in either answer; one "show all" control for both). The halves are one
  grid of shared rows — top, answer, one row per line of the check part
  (`--check-rows`), tokens — so the two answers, the two cards of each check
  and the two token rows each start on one line. Checks screen
  `#/compare/checks/<model>[/<checkKey>]` (`CompareChecks`): the model's
  score, one card per check ("N of M answers passed"), a click on a card's top
  opens the answers that failed it, and a copy control that puts a request line with the screen's
  address on the clipboard for a session. Each screen reads its data when it
  opens. The three grades have one color everywhere: green passed, red
  failed, amber waits (badge, saved-run dot, the edge of a list card).
  Production needs migration 112.

## Frontend (`web/src/agents/`)

`AgentTypeUI`: `nameKey`/`descriptionKey` (i18n), `icon`, `clientTabs[]`
(id, labelKey, `render(ClientTabContext)`). The generic
`components/ClientView.tsx` owns load/SSE/poll logic, resolves the agent's
activity (`turnActivity.ts`: processing / drafting / stuck / nothing) and renders the
active type's tabs. Requests flow through `agentApi(agentId)` provided via
`WorkspaceApiContext` (`useWorkspaceApi()` in components; it throws outside a
provider — there is no unprefixed fallback).

Shell behavior (`Workspace.tsx`): boots on `GET /agents` and always
auto-enters an agent — the remembered one, else the first. The `AgentsHome`
card grid is
not accountant-reachable anymore (no landing page, no sidebar item) — it
survives only as the none-enabled message for agent-less accounts and as
the coming-soon pane's back target. A
`pinnedAgentType` prop can lock a surface to one type; no surface uses it
today — the monday custom object shows the same shell as the standalone app.

Workspace navigation lives in the URL hash on standalone surfaces
(`components/workspaceRoute.ts`), so a specific agent + client (conversation)
is deep-linkable: `#/agents/:instanceId/clients/:clientId`, prefixed
`#/as/:email/…` during impersonation (`/as/` is its own namespace because
`#/accountants/:email/agents/:type` is the admin drill-down). An admin
opening an `/as/` link without impersonating lands on that accountant's
admin page with the hash preserved, so "view as" continues straight to the
linked client. monday surfaces don't get hash routing (the iframe URL
belongs to monday) — `Workspace` falls back to in-memory navigation there
(`hashRouting` prop, set only by the standalone `App.tsx`).

### Admin "view as" session

The view-as session is a stateless signed cookie (`fm_impersonate`,
`src/api/auth.ts` + the pure `src/api/impersonationCookie.ts`) with a
**sliding idle timeout**: user activity re-issues it, and it ends after
`IMPERSONATION_IDLE_MINUTES` (default 1440 = 24h) with none. Three rules keep
that honest:

- **Background traffic does not count as activity.** Anything the SPA fetches
  on its own — interval refreshes, SSE-triggered reloads, a re-shown tab —
  must pass `{ background: true }` (`RequestOpts`, `web/src/api.ts`), which
  sends `X-FM-Background: 1`; SSE requests are recognized by their `Accept`
  header. **Every new timer-driven call must pass it**, or an untouched open
  tab keeps the session alive forever. Today: `ClientView`, `Overview`, the
  sidebar roster stream in `Workspace`, and the admin trace reload in
  `Timeline` (it follows every thread reload, so it is always background).
- **The workspace declares whose workspace it shows.** While viewing as an
  accountant, `request()` sends `X-FM-View-As: <userId>` and header-less URLs
  (SSE, downloads) carry `?viewAs=`. `requireAuth` answers `409 { code:
  'impersonation_ended' }` when its own view-as session disagrees (idled out,
  exited or switched in another tab) instead of serving the request as the
  admin — which used to surface as a misleading "Agent not found.".
  `/admin/*` is exempt so a new session can be started.
- **One reaction on the client.** `request()` turns that 409 into
  `ImpersonationEndedError` (empty message, so the usual `err instanceof
  ApiError ? err.message : …` banners stay silent) and signals `App.tsx`, which
  shows `ImpersonationEndedModal`: start a new session (reload keeps the
  `/as/…` hash → same agent + client) or go back to the admin panel.

Idle expiry is audited as `admin.impersonation_expired` (start/stop come from
the admin route map); extensions are not audited.

### The client link

Every client has an address that holds its id and nothing else:
`<site>/#/clients/<clients row id>` (`web/src/components/clientLink.ts`,
openspec `client-links`). It is the way from a place that knows a client by
id alone (a dashboard, a data page for analysis, a log line) to the
conversation. It sits next to the step link (`#/steps/<id>`) and the call
link (`#/llm-calls/<id>`): `App.tsx` handles the hash before the admin /
workspace split, for an admin only (not on his own side), also while he views
as an accountant, and mounts `ClientLinkPage`.

The page reads `GET /api/admin/clients/:clientId/link`
(`src/api/clientLinkAdmin.ts`, behind `requirePermission('view_as.start')`):
`{ clientId, deleted, accountant: { id, email, name }, agent: { instanceId,
agentType } }`, or 404 for an id that is malformed or matches no client. The
answer holds nothing of the client itself, and the read changes nothing. It
has no permission key of its own: it answers "which account do I enter for
this client", which is of use only to a person who may enter accounts.

Then, with no press of the person:

- He already views as that accountant: the address moves to
  `#/as/<email>/agents/<instanceId>/clients/<clientId>` and no session starts.
- He has no session, or views as another accountant: the page calls
  `POST /api/admin/impersonate` for the accountant of the client (the same
  request as the "view as" button, with the same audit row), sets that
  address and reloads. After the reload the address is the workspace address,
  so the page cannot start a second session.
- It shows one card and starts nothing for: an id that matches no client, a
  person without `view_as.start` (no request is sent), a deleted client, and a
  start the server refused (the target is the person himself or a full admin).

A non-admin who opens the address gets his workspace: for him it is an address
the app does not know. Opening the link enters the account in **every** tab of
the person, like every view-as start. So nothing in the app opens a client link
by itself: it is opened by a press of the person (a dashboard row,
`docs/dashboards.md` "Opening a conversation"), or pasted by him.

The sidebar list shows the row of the open client when a client is opened
(openspec `client-list-order`): a press on a row, a client link, a pasted
address, a refresh. `Sidebar.tsx` sets the `scrollTop` of the list once per
opened client, from `scrollTopToShowRow` (`web/src/components/rowIntoView.ts`):
a row that is not fully visible goes to the middle, a fully visible row moves
nothing. A new order of the list and a scroll of the person do not move it.
After a client link the list has no filter: `App.tsx` draws `ClientLinkPage`
in place of the workspace, so `Workspace` and `Sidebar` are built anew and
their filters (search, color button, tax advisor picker, questions button,
deleted-clients switch) start cleared. Keep it that way: the workspace never
stays on the screen under the client link page.

### Staff viewers (employees who may drive conversations)

An accountant lists employee email addresses in Settings → "צוות"
(`accountant_staff`, migration 068, openspec `accountant-employee-access`;
routes `GET/POST /api/staff`, `DELETE /api/staff/:id` in `src/api/staff.ts`,
keyed on `req.userId` so an impersonating admin manages the list too; one
accountant per email, global unique; adds/removes audited as `staff.added` /
`staff.removed`). An employee signs in with their own Google account, or
opens the monday custom object with a monday email on the list (openspec
`monday-staff-viewer-access`, 2026-11-01); both surfaces answer "may this
person in, and as whom?" with the one `resolveAccess` function in `auth.ts`
(admin → `whitelisted_emails` → staff row), used by `GET /api/me`,
`POST /api/monday/session` and `GET /api/monday/me`. The middleware chain in
`router.ts` is `requireAuth` → `resolveStaffViewer` → `viewerReadOnlyGate` →
`requireWhitelisted`, and the monday `/app` mount in `monday.ts` runs the same
three after `requireMondayUser`:

- `resolveStaffViewer` (`auth.ts`): a signed-in user who is neither admin nor
  whitelisted but whose email has a staff row gets `req.userId` = the
  accountant and `req.viewerRole = 'viewer'`. The row is read per request,
  so removal takes effect on the next one (the SPA then lands on the
  access-pending screen). Nothing else in the workspace changes — every
  query already keys on `req.userId`. `isViewingAs` (`viewAs.ts`) is false
  for a viewer, so test and deleted clients stay hidden as for the accountant.
- `viewerReadOnlyGate` applies the one rule in `viewerAccess.ts`: a viewer may
  send `GET /agents` and `GET /agents/*`, plus the conversation-flow actions on
  a client (openspec `staff-conversation-controls`, 2026-11-01): `PUT
  /agents/:agentId/clients/:id/pause` (pause and resume — the resume that
  releases a held first message included) and `POST .../send-now`,
  `.../retry-send`, `.../redraft` (retry draft and regenerate share the
  route). Every other write, the account routes (connections, mailbox, the
  staff list) and `/admin/*` answer `403 { code: 'read_only' }`. **A new GET
  under `/agents/:agentId` with side effects must check `req.viewerRole`
  itself; a new conversation-flow route is added to the regex in
  `viewerAccess.ts` and to `tests/viewerAccess.test.ts`.** The handlers run
  under `req.userId` = the accountant, so audit rows name the accountant.
- `GET /api/me` (and the monday pair above) report `role: 'viewer'` +
  `viewingFor` (the accountant). The SPA (`App.tsx`) and the monday shell
  (`MondayObject.tsx`) pass `viewer` into `Workspace`, which passes
  `viewer` into `ClientView`. `ClientTabContext` carries two flags: `readOnly`
  (deleted client under admin view-as — no action control anywhere) and
  `viewer` (staff). The conversation tab's `Timeline` gets `readOnly` alone,
  so a viewer sees pause / resume / send now / retry / regenerate; the
  details and documents cards get `readOnly || viewer`, so rename, due date,
  WhatsApp and document actions hide. `Workspace` hides add/delete client,
  shows the viewer notice ("may start, pause and resume conversations,
  cannot change anything else"), and renders Settings with the dashboard
  tab only (`viewerOnly`). `ViewerContext.readOnly` is set for components
  that read it directly.
- The admin accountants list holds accountants only: a staff viewer
  (`isStaffViewer` in `src/api/adminRoster.ts`) gets no row. Each accountant
  carries a `staff` array (`accountantStaff.listAllWithNames()`), shown as
  the team count column in the list and the read-only team card on the
  accountant page. The list search also matches staff emails and names
  (`matchingStaff`), and a staff email in an admin link opens the
  accountant's page.
- The Staff tab's "signed in" column (`signedInSql`) counts Google sign-ins
  only: an employee who has only ever opened the monday object shows as not
  signed in yet.

### Admin permissions (each person holds his own rows)

A person is a full admin, a limited admin, or no admin (openspec
`granular-permissions`, `explicit-admin-mark`). A full admin
(`users.is_admin`) sees and changes everything and holds no rows. A limited
admin is a person a full admin **made an admin** (`users.is_limited_admin`,
migration 119; never together with `is_admin`). He holds zero or more rows of
`user_permissions` (migration 117: one row per person per permission). The
level comes from the two flags, never from the rows (`adminLevelOf` in
`src/api/adminLevel.ts`, `loadAdminAccess` in
`src/api/permissions/access.ts`): switching a row on or off does not make a
person an admin and does not end it. So a person is in one of four states: not
an admin (for example a plain accountant), an admin with no row yet, an admin
with rows, a full admin. An admin with no row gets the admin panel at sign-in
with the "no screen" page; he passes `requireAnyAdmin` and fails every
`requirePermission`. A person who is not an admin holds no row: a stored row
of his is ignored when read, and a save that gives him one is refused
(`not_admin`). Alerts, the "last admin" count and the changes of a person's
access stay with full admins (`users.countAdmins`, `listAdminEmails`,
`requireFullAdmin`).

- **The list of permissions is code**: `src/api/permissions/catalog.ts` (pure,
  `tests/permissionCatalog.test.ts`). Each row has a key, a group, the rows it
  needs (`requires`, `requiresAny`), and its Hebrew name and sentence. Groups:
  `screen` (one per tab of the admin panel), `view_as` (`view_as.start`),
  `see` (one per item of a workspace under "view as": the client list, the
  conversation, the files, the documents, the LLM calls, the code steps, each
  settings part, ...), `data` (`data.*`: one per subject of the data pages
  for analysis, see below), `workspace` (`ws.*`: one per action under "view
  as"), `action` (one per action of the admin panel). Keys are stored: never
  rename one. The spec tables of `openspec/specs/admin-permissions` list the
  same rows.
- **The data pages for analysis** (openspec `analysis-data`,
  `docs/analysis-data.md`): read-only routes under
  `/api/admin/analysis-data/` that return rows with no personal data, for a
  person whose AI assistant computes usage and success numbers. Four rows
  (`data.usage`, `data.clients`, `data.documents`, `data.downloads`) open
  eight pages; a data row needs no other row and opens no screen, and the
  "sees everything" shortcut holds the four (migration 118). The list
  `GET /admin/analysis-data` is behind `requireAnyAdmin` and returns the
  pages the caller holds. A page is one definition file in
  `src/api/analysisData/pages/`; `tests/analysisDataDb.test.ts`
  (`npm run test:db`) holds the approved columns and fails when a personal
  value of a seeded client is in a reply. `tests/adminRoutesGuarded.test.ts`
  fails for a route behind a `data.*` key that is not a GET. The skill a
  person gives to his assistant is `skills/fiscalmind-analysis-data/`
  (`npm run pack:skill`).
- **The dashboards** (openspec `admin-dashboards`, `docs/dashboards.md`):
  HTML files the admins push, stored as data (`dashboards`, migration 120).
  Two rows: `screen.dashboards` (the tab, the cards and every dashboard,
  whoever created it) and the action `dashboards.create`, which needs
  `screen.dashboards`: push a new dashboard, replace and delete a dashboard
  the person created, and read the stored file of every dashboard. Only a
  full admin changes the dashboard of another person; the rule is
  `mayChangeDashboard` (`src/dashboards/mayChangeDashboard.ts`, openspec
  `dashboards-own-only`; migration 121 deleted the stored rows of the two
  older action keys, "replace any dashboard" and "delete any dashboard").
  No migration gives a row to anyone, so only full
  admins see the tab until a row is switched on. The push routes
  (`/api/dashboard-push`) are not `/admin` routes: they are guarded by a
  short push ticket (`requirePushTicket('<key>')`, `src/api/dashboardPush.ts`),
  which loads the person's rows on every request like the cookie guards.
  A dashboard reads live numbers only from the data pages for analysis,
  with the `data.*` rows of the person who is looking.
- **Every admin route starts with a guard** of `src/api/requireAdmin.ts`:
  `requirePermission('<key>', ...)` (a full admin passes; a limited admin
  passes with any one of the keys), `requireAnyAdmin`, or `requireFullAdmin`.
  A refused request answers `403 { code: 'no_permission' }`; a person with no
  admin access gets `403 "Admin access required."`.
  `tests/adminRoutesGuarded.test.ts` reads `router.ts` and fails for an
  `/admin` route without a guard, for a key that is not in the list, for a
  route that changes data behind a `screen.*` or `see.*` key, and for a row
  of the list that guards nothing.
- **Under "view as", every workspace request needs one row.**
  `viewAsPermissionFor(method, path, query)`
  (`src/api/permissions/viewAsMap.ts`, pure, `tests/viewAsPermissions.test.ts`)
  names it; `adminViewerGate` (`auth.ts`, mounted right after `requireAuth`)
  applies it to a limited admin. A request the map does not know is refused, a
  GET too, so a new workspace route needs a row in the map (the test fails
  until it has one). Some GETs hand out a credential or a connect link and sit
  under the `ws.*` row that changes the thing.
- **Replies that carry several items leave parts out.** `can(req, key)`
  (`permissions/access.ts`) is true for everyone but a limited admin without
  the row. `clientFor` and `partFor` (`permissions/workspaceReplies.ts`,
  `tests/permissionReplies.test.ts`) blank the contact details, the stored
  form, the documents, the team questions and the next message of one client;
  the client list holds test clients and the cost only with their rows; the
  admin trace sends calls and steps each with its own row; a file opens by a
  reading row only together with `see.files` (`filesRowWhenBySee`). The hint
  of a dedicated Anthropic key is `••••` without `anthropic_keys.edit`
  (`keyHintFor`), and `kickoffWebhookUrl` is sent only with
  `ws.kickoff_link.see`.
- **The rows are read on every request.** The guards read them, and under a
  "view as" cookie `requireAuth` reads the real user too: without the full
  level or `view_as.start` the cookie is cleared, the request answers
  `409 { code: 'impersonation_ended' }` (the admin routes continue under his
  own identity), and the audit trail gets one `admin.impersonation_expired`
  row with `reason: 'admin_access_removed'`.
- **He can also be an accountant.** A limited admin can hold an activated
  accountant account; a full admin cannot, and a staff address gets no admin
  access (`src/api/accessRules.ts`, pure, `tests/accessRules.test.ts`).
  `GET /api/me` reports `adminLevel`, `permissions` (a limited admin only)
  and `ownWorkspace`. In his own workspace he is an accountant like any
  other: `req.adminLevel` is set only by the admin guards and under "view
  as". The SPA keeps his own workspace under `#/my/…` (`App.tsx`, `ownSide`).
- **The screens.** `useViewer().can(key)` / `canAny(...keys)`
  (`web/src/agents/ApiContext.tsx`) are true for everyone but a limited admin
  without the row, in the admin panel and in a workspace he views as an
  accountant. A screen shows a tab, a list or a control only when `can` is
  true **and sends its request only then**: a request the server would refuse
  is never sent. `AdminDashboard` shows the tabs he holds (`ADMIN_TABS`,
  `screenPermission`, `firstAllowedTab` in `admin/routePaths.ts`), lands on
  the first, and shows a "no screen" page when he holds none. A client tab
  names its row (`ClientTab.permission`, `web/src/agents/types.ts`). The top
  bar shows a "גישה מוגבלת" badge and the workspace shows a notice with the
  same words. Each has a button that hides both for good: one choice per
  person and per browser, kept in `localStorage` and never sent to the
  server (`web/src/components/limitedNotice.ts`). `request()`
  (`web/src/api.ts`) turns `403 no_permission` into the Hebrew message
  `NO_PERMISSION_MESSAGE`, the net under a control a screen missed.
- **The permissions screen** (`#/permissions`, `AdminPermissions.tsx`): one
  card per **admin** (full or limited, with rows or with none yet) with a line
  per kind of access; an accountant, a staff member and a person with no
  access are not listed. `GET /api/admin/people` (`peopleAdmin.ts`, list built
  by the pure `peopleList.ts`, `adminsOnly`) returns the admins; with
  `?userId=` it returns that one person, an admin or not. A card opens
  **the page of the person** (`#/permissions/<userId>`, `AdminPerson.tsx`).
  For a person who is not an admin the page shows one button, "make admin"
  (not pressable for a staff address), and no row. For an admin it shows
  three access level buttons ("no permissions": every row off, and he stays an
  admin; "sees everything, changes
  nothing"; "full admin"), each of which sets every row at once and none of
  which is drawn as chosen (the one that would change nothing is disabled),
  the sample of the app (see the next point), whose tabs "הרשאות ניתוח" and "הרשאות אחרות"
  show, in place of the sample, a card with a switch for every row the
  sample does not draw, and a "remove admin" button,
  which takes every row with it. The page holds permissions only: an accountant
  account is activated and deactivated on the accountants screen. The web app reads the list of rows from
  `GET /api/admin/permissions/catalog`. A switch follows `requires` on the
  client (`admin/permissionSwitches.ts`, pure,
  `tests/permissionSwitches.test.ts`). The page has no save button: every
  change is saved at once, and each save sends the whole set with
  `PUT /api/admin/users/:userId/permissions { admin, fullAdmin, permissions }`
  (`adminAccess.ts`; `admin: false` goes with no full level and no row; the
  server refuses a set that misses a needed row). "Make admin", "remove
  admin", an access level button, and a row whose switching off takes other
  rows with it, ask first in a warning dialog; one row on or off does not. An
  admin is added by email with `POST /api/admin/people`: the address may be
  new (an invited users row carries the access until the first sign-in) or
  belong to a person who already has an account, also an activated
  accountant, whose accountant account stays as it is. It refuses a person
  who is already an admin (`already_listed`), a staff address, and the full
  level for an activated accountant. The add card picks the
  starting access with a switch of three choices (`AccessLevelSwitch.tsx`); the first is an admin with no
  permission yet. Adding never creates an accountant account: that is the
  activation, a step of its own on the accountants screen. Both routes are
  `requireFullAdmin`. A save that gives the full level, or after which the
  person holds every row of "sees everything", is audited as critical
  (`admin.permissions_set`) and alerts the full admins; any other save, also
  one that gives a row, is a warning (`accessChangeAlerts` in
  `accessRules.ts`). Nobody changes his own access, and the last
  full admin is not lowered.

- **The sample of the app** (openspec `visual-permissions`, capability
  `permission-sample-app`): on the page of a person, the admin chooses the
  thing a permission opens by pressing it, in a copy of the real app with
  fictional data, and gives or takes the permission with the switch of
  the bar above the copy. No press inside the copy changes a permission.
  - The copy is the web app itself, in a frame at `/permission-sample`
    (`main.tsx` → `web/src/sample/boot.tsx`, `SampleApp.tsx`). In that mode
    `api.ts` answers every GET from the table of fictional answers
    (`web/src/sample/fixtures/`, one file per group of screens;
    `sampleTransport.ts`) and refuses every other method before it is sent.
    Nothing reaches the server. Every name, address and number is invented.
  - `Gate` (`web/src/agents/Gate.tsx`, rules in `gateRules.ts`) wraps an
    element that a permission shows. In the normal app it renders its
    children when `can(key)` is true. In the sample it always renders them,
    marks them (held: a full purple line; not held: grey with a broken line;
    what the bar speaks of: a green line)
    and turns a press into a pick: the bar then speaks of that permission.
    `kind="place"` is a tab: the press opens it. `shownAlways` is a control the normal app shows
    switched off without the permission. Where a flag also decides a request
    or a handler (`const canEdit = can('x')`), the flag stays and the `Gate`
    goes around the element inside it.
  - The page (`PermissionSample.tsx`) draws, above the frame, the switch
    between the admin dashboard and the account of an accountant, the bar of
    the open place or the chosen part with its one switch, and the
    sentence of the permission under the pointer. Page and frame talk in
    checked messages (`sampleMessages.ts`). The frame only shows the access
    and reports a press; the page keeps the access, follows `requires`, asks
    in its dialog and saves, as before.
  - `web/src/sample/drawnPermissions.ts` (one file per group in `drawn/`)
    lists the permissions the sample draws, each with the address where its
    place or part is shown. A permission that is not listed is a row of the
    box: the four `data.*` rows, a control inside a dialog
    (`see.fetch_evidence`), a control no agent type shows (`ws.client.add`),
    and every new permission until its screen is drawn. On the page they
    are two tabs of cards after the two tabs of the sample: "הרשאות ניתוח"
    (the `data.*` rows) and "הרשאות אחרות" (the rest). Each card says in plain Hebrew
    what it reveals or allows (`personUndrawn` in `web/src/i18n.tsx`); a
    change of a column of a data page also changes its lines there. Each row
    is a card that names the server addresses its permission opens
    (`web/src/sample/undrawnAddresses.ts`); `tests/undrawnAddresses.test.ts`
    fails when a list there is not the routes the server guards with the key.
  - Checks: `tests/gate.test.ts`, `tests/sampleTransport.test.ts`,
    `tests/sampleMessages.test.ts`, `tests/drawnPermissions.test.ts`, and the
    browser walk `npm run check:permission-sample` (builds the web app, opens
    every listed address, and fails for a listed permission with no element,
    for a request with no fictional answer, and for any request sent to the
    server; then checks the page of a person with mocked answers).

**A new admin route** starts with a guard and names its permission. **A new
action** gets its own row in `catalog.ts` (Hebrew name and sentence, the screen
row it needs) and in the spec table, never the key of another action. **A new
workspace route** gets a row in `viewAsMap.ts`. **A new control or tab** is
shown, and its request sent, only when `can('<its key>')` is true: the control
is wrapped in `<Gate permission="<its key>">`, a tab names its key in its tab
table. To draw it in the sample of the app, its screen gets fictional answers
in `web/src/sample/fixtures/` and its key an entry in `web/src/sample/drawn/`;
without them it is a card with a switch in the tab "הרשאות אחרות".

## Adding an agent type (checklist)

1. `src/agents/<type>/index.ts` — the `AgentTypeDefinition` (see
   `declarationOfCapital/` for the full shape).
2. Register in `src/agents/registry.ts` and give the type its group (see
   "Groups and flavours"): `AGENT_TYPE_GROUPS` in `src/agents/collectorTypes.ts`,
   and for a new group its Hebrew name in `GROUP_INSTANCE_NAMES`
   (`src/db/queries/agentInstances.ts`). The name of the group is the name a
   new agent is stored with.
3. `web/src/agents/<type>.tsx` — `AgentTypeUI` with tabs; register in
   `web/src/agents/registry.ts`; add `agent<Type>Name/Desc` strings to
   `web/src/i18n.tsx` (the texts of the type on admin screens), and the type
   to `AGENT_TYPE_GROUP` in `web/src/agents/groups.ts`.
4. Per-client scalar fields → `agent_fields` JSONB; relational data → new
   tables keyed by `client_id` (own migration).
5. No migration needed for the type itself (`agent_type` is TEXT, validated in
   code). Enable it per accountant from the admin panel.
6. A new **collector** type (documents chased over WhatsApp) is a profile, not
   a new engine: add `src/agents/<type>/profile.ts` (catalog with its own key
   prefix, `prompt/` folder of section files, tool list, questions), list it in
   `shared/collectorProfile.ts` and `collectorTypes.ts`, and export
   `collectorAgentDefinition(profile)` (`declarationOfCapital/collectorAgent.ts`)
   as its definition. Seed its own WhatsApp templates (`wa_templates.agent_type`),
   add its `planner` prompt variant in `llm/llmStages.ts`, and give the
   planner evals cases that name the type (`agent_type` on a case in
   `evals/cases/planner.json`).
7. A collector type that is a variant of another one
   (`capitalDeclarationFormless/`) shares by object, never by copy: the same
   catalog and tool list, the other type's section objects for every section
   that does not differ, and `templatesFrom` for the templates it may use.
   Also: set `work` and `intake` on the profile, add the id to
   `CheckAgentType` and to the code check entries that apply to it, copy the
   per-type settings rows in a migration (pattern: 124), add the id to the
   `agent_type` unions of `evals/stages.ts`, and add the type to the lists of
   `tests/promptSections.test.ts`, `tests/agentTypeStages.test.ts`,
   `tests/stageVariables.test.ts` and `tests/agentTypeTools.test.ts`.

## Collection lifecycle (completion & due date)

- **Goal complete** (every row settled — approved, stated, not required or
  retired; no confirmation from the client, openspec `declaration-completion`;
  the planner ends the run with `goal_complete`, and the accountant's manual
  change that settles the last row completes it in `router.ts` ·
  `onDocumentsChanged`): the
  agent stops (guards in `setFutureMessage`/`sendMessageWorker`) and emails the
  accountant — `notifyAccountant.ts`, sent from a no-reply platform address
  to their login address, deliberately *not* stored in `messages` (that table is
  the client conversation). Its record is the client's trace (openspec
  `conversation-trace`): every accountant notification (goal complete,
  claimed documents, verification problem, overdue) writes an
  `email.accountant_sent` step with `kind`, `to`, `subject`, `body` and
  `resendId` (a `blocked-` stand-in when the outbound fence kept it in), and
  a refused send writes an `email.accountant_failed` warning step with the
  same content plus `error` (`notifyAccountantCore.ts` ·
  `sendToAccountantWith`). The trace shows these rows with an envelope glyph
  and the subject; their step modal shows the email and a delivery badge read
  live from Resend on open (`GET /api/admin/audit-events/:id/email-status`,
  admin only; `resend/deliveryStatus.ts` folds `last_event` into
  delivered / pending / failed; `blocked` and `unavailable` for fenced and
  old rows). Both completion paths notify: the LLM plan
  (`plan.ts`) and the manual documents toggle (`router.ts`). Both paths also
  send the client one fixed closing message (`closingMessage.ts` ·
  `closingMessageText`, sent by `plan.ts` · `sendClosingMessage`, openspec
  `declaration-completion`): thanks by first name, and the accountant will be
  in touch if anything else is needed. It is code-authored (the goal_complete
  answer carries no message), goes out at once as a free-form WhatsApp text
  only inside an open 24h window (never a template), is stored as a sent
  outbound row, and is skipped silently otherwise — a provider failure is
  logged and the goal stays complete. The planner path records step
  `send_closing` (`{draftId}` or `{skipped}`).
- **No closing summary**: the agent never sends a summary of the list and
  never asks the client to confirm it (the attestation was removed —
  change `complete-without-attestation`). One thing still comes before
  `goal_complete`: a received file that matches no row and was not asked
  about yet (`unlisted-files`). Old clients keep their
  `attestation_*` keys in `agent_fields`; nothing reads them. Old trace rows
  (`attestation`, `apply_attestation`, `client.attestation_requested`,
  `client.attestation_confirmed`) still render.
- **Due date passed** (`agent_fields.due_date`, "YYYY-MM-DD"): the
  `overdue_scan` BullMQ queue (daily job scheduler at 00:10 local +
  a catch-up scan on worker boot, `overdueScan.ts`) pauses the
  client and emails the accountant the missing documents — the client is
  handed off. Two `agent_fields` markers: `overdue_notified_at` (idempotency —
  cleared only by a due-date edit) and `overdue_stopped_at` (the "handed off"
  UI state — cleared on resume or due-date edit). Resuming, or editing the due
  date (`PUT /clients/:id/due-date`, the agent router), puts the agent
  back to work; manually paused clients are never overdue-stopped.
- **Status set by hand** (openspec `manual-conversation-status`): a full
  admin moves one client to complete, window ended or refused with
  `POST /api/admin/clients/:clientId/status`, body
  `{ "status": "complete" | "window_ended" | "refused" }` (`requireFullAdmin`;
  no permission row opens it and no screen has a control for it). It exists
  for clients that were contacted before the collection window and never
  stopped. The change is **silent**: no closing message, no acknowledgement,
  no handoff notice, no email to the accountant, no monday write, no planner
  run. It writes what the agent's own stops write (`goal_status`; or `paused`
  with `overdue_stopped_at` + `overdue_notified_at`; or `paused` with
  `declined_at`), removes the pending send and a future reminder, and stamps
  `agent_fields.status_set_by_hand_at` — the mark that keeps the 09:00
  handoff notice away. One audit row, `client.status_set_by_hand`, with
  `from` and `to` (dot states). Refusals: `invalid_status` (400),
  `client_not_found` (404, also a deleted client), `already_complete` (409),
  `list_not_settled` with `unsettledRows` (409 — complete is accepted only
  when every row is settled, so a later change of a row cannot reopen the
  goal and wake the agent). The state the client already has answers
  `changed: false`. The board is not written, so the documents status column
  and the dot disagree until the client's next ordinary event. The client
  returns to the agent as after a real stop: a resume or a new due date
  (both remove the mark); a client completed by hand reopens when a row is
  reopened. Rules in `manualStatusRules.ts`, the write in `manualStatus.ts`.
- **Collection window** (openspec `collection-window`, migration 070):
  `agent_instances.collection_window_days` (integer 1..365; a new instance
  gets its type's default from `DEFAULT_COLLECTION_WINDOW_DAYS` in
  `src/db/queries/agentInstances.ts`: 14 for the capital declaration, 120 for
  the annual report, whose older instances migration 101 moved from 14;
  admin-set on the agent page via `POST /api/admin/agent-collection-window`,
  shown as `collectionWindowDays` in the admin agents payload). When the
  agent's first message to a client is delivered — `sendMessageWorker` reads
  `emails.hasDeliveredOutbound` before the send and, when it was false and
  the send succeeded, calls the agent type's `onFirstContact` hook before
  the replan — `collectionWindow.ts` · `startCollectionWindow` stamps
  `agent_fields.due_date` = the delivery's local date (accountant timezone)
  + the window (`dueDateFromWindow`), through `clients.setDueDateIfAbsent`
  (conditional on no `due_date`). A hand-set date wins, the stamp happens
  only at first contact (a cleared date stays cleared), and from there the
  ordinary due-date path above does the rest: deadline in the prompt, the
  overdue scan stops the chase the night after the date. Clients contacted
  before migration 070 with no date are not backfilled; test clients and
  admin-paused clients are stamped but, as before, never overdue-stopped.

## Tax-authority 106 fetch (browser automation)

The agent can fetch a client's Form 106 (טופס 106) straight from the
Israeli tax authority by driving a real browser, entirely as a **conversational
capability** — there is no accountant button.

- **Flow**: the LLM offers the fetch when a pending required document matches
  `/106/` and credentials are on file; on agreement it explains the code step
  (the tax authority emails the client a one-time code, which the client relays
  back on WhatsApp). The action ladder is deliberately loose (2026-07-25): the
  model judges when to offer/agree/start, and the code keeps only the hard
  gates. `start_login` is allowed in any non-mid-flight state, but **only while
  the conversation is live on WhatsApp** (`clientOnWhatsapp` in
  `loadDocumentFetchContext`: channel allowed + 24h window open + an inbound WhatsApp
  message exists — email is spoof-adjacent and must never be able to arm the
  login, which fires a real OTP email at the client). On `start_login` with no
  pre-login session in flight (first time, or retry after failed/expired),
  `flow.ts` creates a fresh session directly at `wa_intro_sent`.
  The login job is then enqueued delayed to the heads-up message's send time and
  the runner verifies that message's row is `sent` (bounded re-checks; an
  abandoned draft never sends → the login never runs), so the tax authority's
  OTP email can't precede the WhatsApp message warning about it. The first
  WhatsApp message is prompted to read as a continuation of the email thread
  (prefer a dedicated 106 template when the 24h window is closed). The client's
  WhatsApp reply with the code is intercepted (`documentFetch/inboundOtp.ts`, before
  the LLM re-plan — OTPs expire in minutes), the worker submits it, downloads
  the year's 106 for **every employer** (the site lists one להצגת טופס 106 link
  per employer; the provider scrapes each row's employer name — exactly as the
  site spells it — and captures each PDF from the blob: viewer popup the click
  opens), plus the year's all-employers **salary summary** (ריכוז נתוני שכר)
  when the site offers one (`kind: 'salary_summary'` — an employer link sits
  alone in its own `div.row`, the summary link's nearest row is the container
  holding the whole employer table), and stores each as its own
  `client_files` row, labeled `טופס 106 — <employer>` /
  `ריכוז נתוני שכר מכלל המעסיקים <year>` (`label` column, migration 035), all linked to the one
  matching `client_documents` row, which is marked collected. The workspace
  documents card lists every labeled file under the checklist item with its own
  view/download buttons. The client's copies go by **email attachment** (never
  WhatsApp media — possession of the phone number must not be enough to receive
  the document); the WhatsApp conversation only gets a confirmation text. A
  client with no email address / sender mailbox gets the platform copy only.
- **State machine**: `document_fetch_sessions` (migration 025) tracks one attempt
  consent→delivery; the LLM sees every mechanically-possible action in the
  current state (`allowedDocumentFetchActions` in `decisionSchema.ts`, shown in the
  prompt's `buildDocumentFetchSection` and re-validated on the `document_fetch`
  call by `validateDocumentFetch`). Offering is NOT a state or an action
  (the `offered` status was retired in migration 045): the model offers in
  message text and reads the thread to know it already did; the session first
  exists when the client agrees — `client_agreed` creates it directly at
  `wa_intro_sent` — or when a login starts. The hard guards: no action at all
  after `delivered` (never re-fetch), `cancel` only while a live browser
  session is mid-flight, consent/login require `available`, and `start_login`
  requires `clientOnWhatsapp` (above). Everything conversational is the
  model's judgment; only side-effecting steps are code-gated.
  `documentFetch/flow.ts` loads state + acts.
- **Prompt layout**: the fixed fetch rules (what `client_agreed` / `start_login`
  / `cancel` mean, the several-documents rule, the code-step channel rule) are
  in the system prompt (`prompt/website_downloads.md`), so the prompt
  cache covers them; they say they apply only when a WEBSITE DOWNLOADS section is
  in the input. `buildDocumentFetchSection` writes only the per-client state
  into the input: one block per site (documents, status, code channel, state
  note, allowed actions). No site → no section (openspec
  `planner-prompt-caching`).
- **Whose item a download is for** (openspec `document-fetch`): the login
  always uses the client's own ID and phone, so a download reaches only the
  client's own accounts. Under each document line that waits for download the
  section lists the pending list items the line stands for
  (`documentFetch/typeState.ts` · `documentTypeState`, printed by
  `fetchItemLine`: id, title, description), then one line that says the login
  is with the client's own details only. The rule itself is in `prompt/website_downloads.md`: an
  item of the spouse is never offered or downloaded, the agent asks for the
  file, and with a recorded agreement it sends `cancel`. The `agreed` and
  `wa_intro_sent` state notes repeat that rule next to the allowed actions.
  This is a rule for the model only: the code does not read the owner of an
  item, still marks it as waiting and still accepts the login action.
- **Where the browser lives — secret isolation**: NOT in the worker. Real
  fetches run in the browser-runner sidecar (`src/browserRunner.ts`, own
  process/container), which holds no platform secrets — its env
  (`src/browserRunner/env.ts`, never `src/config/env.ts`) is only its port,
  the shared bearer token and the TTL, so a compromised page (Chrome exploit
  on the external site) can't reach `DATABASE_URL`, `SECRET_ENC_KEY` or any
  API key. The worker drives it over HTTP (`documentFetch/fetchClient.ts` →
  `BROWSER_RUNNER_URL` + `BROWSER_RUNNER_TOKEN`), keeps only bookkeeping in
  memory (`documentFetch/sessionTracker.ts`), and treats responses as untrusted
  (size cap, content-type allowlist, filename sanitization). Jobs still flow
  through the `document_fetch` BullMQ queue (`start_login` / `submit_otp` /
  `cancel`); the live page is held in the runner between the login and OTP
  jobs. TTLs: the worker's timer (`DOCUMENT_FETCH_SESSION_TTL_MS`) expires the
  session and messages the client; the runner reaps orphaned browsers a grace
  period later; a worker-boot sweep marks orphaned DB rows `expired`. Keep
  `src/browserRunner/` free of imports from worker/web code — pulling in
  `config/env.ts` would defeat the isolation.
- **Egress proxy per provider** (openspec `fetch-egress-proxy`, 2026-11-28):
  a provider whose `DOCUMENT_FETCH_PROXY_<PROVIDER>` variable is set (a proxy
  URL `http://user:password@host:port`) launches its Chrome with Playwright's
  `proxy` option (`launchOptionsFor` in `src/browserRunner/launch.ts`), so
  every request — pages, the login script, frames, PDF downloads — leaves
  through that proxy; every other provider launches direct, byte-for-byte as
  before. Phoenix is the one routed provider: its login form is a script on
  `auth0-login.fnx-public.com` that answers 404 to the Azure outbound address
  (datacenter reputation, not geo) and 200 to an Israeli ISP address, so
  production runs it through a Bright Data ISP zone (dedicated address, Israel).
  The runner reads the variables from its own env (`proxyFor` in
  `src/browserRunner/env.ts`; a malformed value fails that provider's session
  with an error naming the variable, never a silent direct connection); the
  worker only forwards them to the session container as secure values
  (`containerEnvFor` in `documentFetch/aciSessionPool.ts`), and logs the
  routed provider ids — never the values. The route is written on the
  session's first evidence record (`egress: direct | proxy host:port`) and
  shown on the admin evidence gallery's session summary, so a login that
  failed because the form never appeared can be read as an egress problem at
  once. The proxy operator is a new party in the path: HTTPS stays end to end
  between Chrome and the site (CONNECT tunnel), so it sees host names and byte
  counts only, never the id, the code or the PDFs. Owner check without a
  client: `npm run proxy:check -- phoenix` launches the runner's Chrome the
  same way and prints the exit address and the check URL's status (exit 0
  only on 200); the worker image has no Chrome, so a production value is
  checked by pasting it into the local `.env` for the run.
- **Route per site, chosen by the admin** (openspec `admin-fetch-proxy-toggle`,
  2026-12-04): beside the per-provider variables there is one shared
  `DOCUMENT_FETCH_PROXY` any site can use; the proxy available to a provider
  is its own variable, else the shared one (`proxyFor` in
  `src/browserRunner/env.ts`). Whether a session uses it is no longer decided
  by the variable alone: `runStartLogin` calls `resolveFetchRoute(providerId)`
  (`documentFetch/fetchRoute.ts`; pure rule `routeFor` in
  `fetchRouteRules.ts`) and sends the answer as `route: 'proxy' | 'direct'` in
  the start-login body (runner protocol version 6). `direct` launches with no
  proxy and reads no proxy variable; `proxy` with none available fails the
  login naming both variables. The admin's choice is one `app_settings` key
  per provider, `document_fetch_route.<providerId>` (`proxy` | `direct`), set
  from the "outbound route" group of `#/site-access` (`PUT
  /api/admin/site-access/routes/:provider`) and read at every login, so it
  applies from the next session with no restart. With no stored choice the
  default is `defaultRoute` (`src/browserRunner/protocol.ts`): proxy only for
  a provider with a variable of its OWN — the shared variable never moves the
  default, so setting it changes nothing until a switch is pressed. The web
  app does not hold the secrets: the worker publishes host and port only to
  the `app_settings` key `document_fetch_proxy_hosts` at start-up
  (`publishProxyHosts`), and the screen draws the cards from that. The
  session container still receives every proxy variable, the shared one
  included. `npm run proxy:check` ignores the switch and tests the proxy the
  site would use.
- **Step evidence** (openspec `fetch-step-evidence`): every provider step —
  each `debugShot(page, name)` call in `src/browserRunner/<provider>.ts`, plus
  a final `<stage>-failed` item recorded by the server's `failureBody` — leaves
  an evidence item on the page's collector (`src/browserRunner/stepEvidence.ts`,
  attached in `launch.ts`): a full-page screenshot, the live DOM of every frame
  as one HTML document, a complete MHTML snapshot (CDP `Page.captureSnapshot`)
  and a record (seq, name, time, url, title, frame URLs, console messages and
  failed / ≥400 responses since the previous step, error text, missing parts
  with reasons, sizes). Each part is guarded by a 10 s timeout and size caps
  (8/4/24 MB, 120 MB per session, MHTML dropped first) — capture never fails
  a step. The runner keeps items in memory past `closeSession()` and serves
  them on `GET /sessions/:id/evidence?after=N` (records; `after` releases
  what the worker confirmed) and `GET /sessions/:id/evidence/:seq/:part`
  (bytes); protocol version 4. The worker (`HttpDocumentFetchClient.pullEvidence`,
  called after every step on success and failure, before any ACI teardown)
  stores each item under `debug/documentfetch/<creation day>/<sessionId>/
  <seq>-<name>.<png|html|mhtml|json>` in the documents blob container
  (`documentFetch/stepEvidence.ts`; no DB row — the prefix is the index, and the
  `document_fetch.login_started` / `document_fetch.failed` audit rows carry it as
  `evidencePrefix`). A 502 whose pull yielded nothing keeps its
  `screenshotBase64` as a `<stage>-failed-fallback` item. The mock client
  writes two synthetic items per session. Admins see the gallery in the step
  modal of any `document_fetch_session` step and at `#/site-access/sessions/:id`
  (linked from each site-access card's last access) via
  `GET /api/admin/document-fetch/:sessionId/evidence` and
  `.../evidence/:seq/:part?as=view|download` (`src/api/fetchEvidenceAdmin.ts`):
  the HTML view is served with `Content-Security-Policy: sandbox` (no
  scripts, opaque origin) inside a `sandbox=""` iframe, the MHTML is
  download-only. The daily `debug_cleanup` job (03:20 local) deletes
  evidence older than `DOCUMENT_FETCH_DEBUG_RETENTION_DAYS` (default 14); old flat
  failure shots under the same prefix age out the same way. One exception:
  the evidence of the Meitav reports page (steps named `meitav-06…` and
  `meitav-07…`) is kept for good, so the owner can read later which cards
  an account showed (`isPermanentEvidenceKey`, `PERMANENT_STEP_PREFIXES` in
  `stepEvidence.ts`); the login steps of the same session still age out.
  Those two Meitav steps hold every card: the runner scrolls through the
  cards before the picture and adds `…-part-N` pictures for a card the
  picture of the whole page does not hold (`cardShots.ts` · `shotEveryBox`). The dev-only
  `DOCUMENT_FETCH_DEBUG_DIR` PNG dump is unchanged.
- **Failure diagnostics**: a failed runner step (login/OTP/download) answers
  its 502 with a full-page screenshot of the moment of failure plus an optional
  machine-readable `code`. `code: 'no_documents'` marks the login-worked-but-the-site-
  listed-nothing outcome (e.g. Harel's filter query answered with an empty
  table): the session still ends `failed`, but with a marker error prefix that
  becomes the `failed_no_documents` prompt state — the client hears "the
  document isn't there" (`messages.noDocumentsOnSite`) and the planner is told
  to check with the client rather than blindly retry.
  `code: 'details_mismatch'` (openspec `fetch-login-details-mismatch`, protocol
  5) marks a login the site refused because the ID number and the phone number
  do not match its records — today read on Altshuler Shaham only
  (`altshulerShaham.ts` · `waitForOtpScreenOrRefusal`, the dialog rules in
  `altshulerLoginDialog.ts`). The session ends `failed` with the
  `DETAILS_MISMATCH_ERROR_PREFIX` marker, which becomes the
  `failed_details_mismatch` prompt state (`types.ts` · `failedPromptState`):
  the client hears that the site did not recognise the details and no code was
  sent (`providers.ts` · `detailsMismatchMessage`), the planner is told to ask
  about the account and the phone number the company has, and
  `allowedDocumentFetchActions` offers only `client_agreed` — a new login needs
  the client's fresh agreement first, so the same login cannot loop. The admin
  site-access screen counts it as a working site (`loginSucceeded`).
- **Providers**: `src/browserRunner/` is provider-structured
  (`DocumentFetchProvider` in `providerTypes.ts`) so other sites can be added;
  today `israel_tax_authority` (Form 106), `altshuler_shaham` (the short
  annual report + tax certificates of the two tabs of its reports page,
  openspec `altshuler-fetch`: the document keys name the tabs, not products —
  `pension_annual` is the "פנסיה" tab, `study_fund_annual` is the "גמל" tab,
  whose ONE file holds the study fund, the provident fund and the investment
  provident fund. A list item waits for the tab of the fund product its name
  names (`altshulerItemProduct` in `documentFetch/providers.ts`, the word
  rule of `documentFetch/fundProduct.ts`: "השתלמות" = study fund, "גמל
  להשקעה" = investment provident fund, "גמל" = provident fund, "פנסיה" =
  pension fund, both "גמל" and "פנסיה" = a general item that waits for both
  tabs). That item rule serves the offer only: Altshuler is a
  `takesAllDocuments` provider like the other five fund sites (owner,
  2026-12-26), so a session carries every key and a client who declared a
  study fund only still gets the file of the "פנסיה" tab. The runner walks
  every tab the page shows — a third tab gets the kind
  `other` — and downloads every report of the tax year of each tab except the
  quarterly and the detailed ones (`altshulerTabsToWalk`,
  `chooseAltshulerReports` in `altshulerTabs.ts`); it never opens the area
  "דוחות תקופתיים – פסגות" (`isPsagotAreaName`). It skips a tab that is not
  shown, does not offer the year or lists no such report (`downloadTabReports`
  in `altshulerShaham.ts`, `noDocumentsMessage` in `altshulerTabs.ts`). At
  delivery the rules of Altshuler Shaham (`classifyAltshulerFiles` in
  `documentFetch/classifiers/altshulerShaham.ts`, see "The classification of
  a download" below) read the
  fund of every page from its printed title — "דוח שנתי לעמית ב<product>" and
  "אישור מס עבור <product>"; a page with no title belongs to the page before —
  and a file of several products is cut into one part per product
  (`fundPartsOfPages` in `documentFetch/classifiers/marks/fundTitles.ts`,
  `cutPdfPages` in `pdfPages.ts`). The tab a file came from decides nothing.
  The original is stored with the status `split` and no list item; each part
  is its child file (`parent_file_id`, `page_from`/`page_to`, and `page_list`
  — migration 115 — when its pages are not one run, such as 1, 2 and 5) with
  the status `not_needed`. Each part goes to the item of its own product
  (`fundPartTargetRow` in `documentFetch/fetchedRows.ts`); a product the
  list lacks gets its own item (`planFundPartRows`, audit
  `document_fetch.document_created`). A file with no title is read by no
  model: it is stored with no list item and a warning step. The step
  `classify_fetched_file` sits on the original (the product of each page,
  the parts and their items, with the part files as chips) and on each part.
  The email attaches the files as the site gave them. Tested in
  `tests/fundProduct.test.ts`, `tests/fundTitles.test.ts`,
  `tests/siteClassifiers.test.ts`, `tests/altshulerSpec.test.ts` and
  `tests/altshulerTabs.test.ts`), `harel` (study-fund + pension annual reports in
  one SMS-OTP login, openspec `harel-fetch`: three filter rounds on the
  reports app, תחום גמל והשתלמות, then פנסיה, then פוליסות חיים (where
  managers insurance sits; its files get the kind `other`, and a list without
  that option is logged and skipped) — options picked by label via
  the pure `resolveHarelSectors`, tested in `tests/harelSectors.test.ts` —
  each round downloads every row for the year across all result pages,
  except the account's full annual report (report type "דוחות תקופתיים",
  the pure `isHarelFullReport` — never downloaded, openspec
  `document-fetch`), and tags it with its kind; a round that delivers
  nothing is a kind with no document, only both delivering nothing is "no
  documents"; Harel is a
  `takesAllDocuments` provider like Phoenix below, rows named " — הראל"; the
  group גמל והשתלמות holds provident funds too and the table names no product
  per row, so the group a file sat in says nothing about what it is. At
  delivery the rules of Harel (`classifyHarelFiles` in
  `documentFetch/classifiers/harel.ts`) decide each file from its text: the
  tax certificate title "אישור מס עבור <product>" ("השתלמות" = study fund,
  "גמל" = provident fund, "גמל להשקעה" = investment provident fund; words
  outside the title never decide), the line "שם קרן הפנסיה", and the insurance
  marks. Only one file of an account holds the title (the tax certificate;
  the short report does not), so a file with no mark takes the product of the
  other files of the same `accountNumber` when they name one product. No
  model is called. A provident fund is filed as `pension_annual`. A file a
  fund title decided carries the product words (`productRead` on the
  worker-side `FetchedDocument`), and `readNamedRow` in
  `documentFetch/fetchedRows.ts` then picks the one live item of the site and
  kind whose name holds those words, before the choice by kind
  (`fetchedTargetRow`), so two items of one kind at the same site each get
  their own file. Tested in `tests/siteClassifiers.test.ts`,
  `tests/classifyFetchedFiles.test.ts`, `tests/pdfText.test.ts` and
  `tests/fetchedRows.test.ts`) and
  `phoenix` (pension + study fund in one SMS-OTP login, openspec
  `phoenix-fetch`: on my.fnx.co.il/mails/reports it chooses the tax year in
  the site's year filter — that year only, after a click on "הצגת שנים
  נוספות" when the year is not shown; the section and the type filters are
  never used — and walks every page of that list with the page bar. The
  filter only makes the list shorter: when it cannot be used, or the list of
  the tax year gives no row to take, every page of the full list is walked
  (`downloadFromReportsPage`, `chooseTaxYear`; the years of a filter group
  are the pure `phoenixYearsOf`, and the three filter lists go to the trace,
  `phoenixSiteLists`). The open page is the button with the bold number, the
  pure `pagerOf`, which never counts a year choice of the filter panel as a
  page button; the next page is reached by its number button, else by the
  chevron-left arrow. The page code is checked on a synthetic page by
  `scripts/phoenixYearFilterCheck.ts` (no account needed). It takes the rows of
  every תחום except health and dental (פנסיה → pension, השתלמות → study fund,
  any other sector → the kind `other`, `phoenixKindOfSector`) whose NAME
  carries the tax year, skipping
  names with רבעון and the detailed reports (a name holding the word מפורט
  or מלא — the shared pure `isDetailedReportName` in
  `browserRunner/reportNames.ts`, tested in
  `tests/detailedReportName.test.ts`; never downloaded, openspec
  `document-fetch`); the date column is the publication date and is ignored;
  identical names are several policies and are all downloaded; selection is
  the pure `choosePhoenixRows` (taken rows and dropped rows with their
  reasons; `selectPhoenixRows` gives the taken ones) in
  `browserRunner/phoenix.ts`, tested in
  `tests/phoenixSelect.test.ts`; the sector "גמל והשתלמות" holds provident
  funds too (קופת גמל, קופת גמל להשקעה) and the runner tags all its rows as a
  study fund, so the sector says nothing about what a file is. At delivery
  the rules of Phoenix (`classifyPhoenixFiles` in
  `documentFetch/classifiers/phoenix.ts`) decide each file from its text,
  with the same marks as Harel — Phoenix returns no account number, so each
  file is decided on its own — and the client texts name "קופת הגמל" for a
  provident fund or an investment provident fund file, "הפנסיה" for a pension
  fund file. The sector "חיים/פנסיה" also holds managers insurance and risk
  policies; the same rules tell them apart. Openspec
  `phoenix-provident-fund-kind`, tested in `tests/phoenixSpec.test.ts`; a
  worker-side spec in `documentFetch/providers.ts`
  mirrors each provider). Phoenix (and Harel) is a `takesAllDocuments` provider: the
  client's consent is to the fetch itself, the session always covers both
  kinds (`effectiveFetchKeys` in `documentFetch/fetchedRows.ts`; the planner's
  `document_keys` is ignored and the prompt block says so), and at delivery a
  fetched kind with no live Phoenix row on the list gets one created by code
  (`planFetchedRows`: the open / not-needed catalog row is settled as needed,
  otherwise a sibling is added; name = catalog name for the year + " — הפניקס";
  evidence `source: 'fetched_file'` with the session, provider, site name and
  first file; audit `document_fetch.document_created`; documents tab shows "נוצר
  ממסמך שנמשך מאתר הפניקס"). The WhatsApp confirmation then adds one "also found
  … added to the list" sentence per created kind. Tested in
  `tests/fetchedRows.test.ts`. `migdal` (pension + study fund in one SMS-OTP
  login with the national id only — the site sends the code to the mobile
  number it holds for that id; openspec `migdal-fetch`): filter rounds on
  my.migdal.co.il/mymigdal/info/approvals using the page's own dropdowns —
  ONE report type, "דוח שנתי מקוצר", by its exact label (`migdalReportTypes`:
  a list without it fails; the owner's decision of 2026-12-26: the types
  "הצהרת הון" and "אישור מס" are not searched), for every product the
  list offers except the placeholder, "כל המוצרים" and health (`migdalProducts`;
  the kind of a file comes from its product label, `migdalKindOfProduct`:
  פנסיה, השתלמות, any other → `other`). The full
  report type "דוח שנתי" is never searched: the detailed report is of no
  use, openspec `document-fetch`. A failed search fails the download: the
  rule that keeps the files of an earlier report type (`failureKeepsFiles`,
  the failed searches on the delivery step) applies to no search while one
  type is searched. The options of the three lists of the reports page
  (report type, product per report type, year) go with the download answer
  (`siteLists`) and are written on the filter step, or on the delivery step
  when nothing is filtered, so the products a client's account showed stay
  in the trace (`noteSiteLists`, `siteListsDetail`). Year by label (a year the dropdown lacks fails loudly; a product
  the account lacks ends its round quietly; "לא מצאנו נתונים לתצוגה" is an
  empty round) — every row of an answered round whose title carries the year
  is downloaded through the browser download event and tagged with the
  round's kind, so every short report of a product lands on the same
  checklist row (a row is never skipped because of its title: two rows with
  one title are two files); health reports are never requested. The pure
  `chooseMigdalRows` / `selectMigdalRows` in `browserRunner/migdal.ts` are tested in
  `tests/migdalSelect.test.ts`; Migdal is a `takesAllDocuments` provider like
  Harel and Phoenix (rows created at delivery are named " — מגדל").
  `scripts/migdalFetchSmoke.ts <id> [year]` is its live check.
  `meitav` (pension + study fund in one SMS-OTP login with the national id
  and the WhatsApp number, typed as the site's mobile-prefix dropdown + seven
  digits — `splitMeitavPhone` rejects a number the form cannot take before
  the site is touched; a wrong code is read from the site's own error label
  "הקוד שהזנת שגוי"; openspec `meitav-fetch`): opens
  customers.meitav.co.il/home/myaccount/periodicreports ("דוחות תקופתיים",
  crawled live 2026-11-24), sets the tax year in the page's MUI year picker
  (it lists only the years with reports, so a missing year is "no documents",
  not a failure), then reads every product card — the kind comes from the
  card header (השתלמות → study fund, פנסיה/גמל → pension, a health card
  skipped, any other card → the kind `other`) — and downloads every row of
  the year of the card (the detailed "דוח שנתי מפורט דצמבר <year>" row and
  quarterly rows never; a row is never skipped because of its title, so two
  rows with one title are two files, the pure `chooseMeitavRows`)
  through
  `captureNextPdf`: the row click opens the download URL in a popup that
  saves the PDF and closes itself. The pure `selectMeitavRows` /
  `meitavKindOf` / `splitMeitavPhone` in `browserRunner/meitav.ts` are tested
  in `tests/meitavSelect.test.ts`, the spec's row matching (Meitav Trade
  securities rows never match) in `tests/meitavSpec.test.ts`; Meitav is a
  `takesAllDocuments` provider like Migdal (rows created at delivery are named
  " — מיטב"). `scripts/meitavFetchSmoke.ts <id> <phone> [year]` is its live
  check.
  `menora_mivtachim` (pension + study fund in one SMS-OTP login with the
  national id and the WhatsApp number typed as one full number into the
  site's phone-or-email field; six code boxes; openspec `menora-fetch`): one
  filter on menoramivt.co.il/personal/reports ("הדוחות שלי", crawled live
  2026-11-24) through the page's three Material-UI selects — report type
  "שנתי מקוצר / אישור מס והצהרת הון" ONLY (the owner's decision: the short
  report carries the tax certificate; the detailed one is not fetched),
  sectors פנסיה + גמל והשתלמות, and ביטוח חיים when the list offers it
  (managers insurance; its rows get the kind `other`; `menoraSectorsToTick`;
  never "כל התחומים" or "ביטוח בריאות"), the tax year (a fixed site range — a year outside it fails
  loudly; a filter answered "לצערנו, לא נמצאו תוצאות" is "no documents") —
  then every result row is read from its button's aria-label ("סוג הדוח: …
  שנה: … מוצר: … תחום …"), tagged by its sector, titled "<type> <year> —
  <product>" and downloaded through `captureNextPdf` (the לצפיה click fetches
  a base64 PDF and opens it as a blob in a viewer tab); a row is never
  skipped because of its title, so two rows with one title are two files. The pure
  `parseMenoraRowLabel` / `chooseMenoraRows` / `selectMenoraRows` / `normalizeMenoraPhone` in
  `browserRunner/menora.ts` are tested in `tests/menoraSelect.test.ts`, the
  spec's row matching in `tests/menoraSpec.test.ts`; Menora is a
  `takesAllDocuments` provider (rows created at delivery are named
  " — מנורה מבטחים"). `scripts/menoraFetchSmoke.ts <id> <phone> [year]` is its
  live check (the owner's account holds a 2018 pension row).
  `DOCUMENT_FETCH_MOCK=true` swaps in an
  in-worker no-runner mock (`fetchClient.ts` — every real login emails a real
  citizen an OTP, so iterate on the mock). `scripts/documentFetchSmoke.ts` validates the
  real-site port once, interactively (no token/runner needed).
- **The wide download and the keep rule** (openspec `pension-all-year-files`):
  a fund site download takes every report of the tax year that is not
  quarterly and not detailed, so that managers insurance (ביטוח מנהלים) and
  both pension funds of a client (מקיפה, משלימה) are brought when they exist.
  The runner never reads a file: it gives each file a kind from its place on
  the site, the kind `other` (`OTHER_KIND`) for a place that does not say, and
  the place itself (`siteGroup`). Runner protocol version 8.
  At the start of `deliver`, for a site with `keepsOnlyCapitalDeclarationFiles`
  (all six fund sites) and a client whose profile has `work:
  'capital_declaration'` (both capital declaration agent types;
  `keepsOnlyCapitalFilesFor`),
  `keepCapitalDeclarationFiles` (`documentFetch/keepCapitalDeclarationFiles.ts`)
  keeps only the files whose text holds "אישור מס להצהרת הון"
  (`holdsCapitalDeclarationCertificate` in `capitalDeclarationText.ts`: each
  line as read, with its words reversed, with its letters reversed). A file
  without the words, with no readable text, or with the same bytes as another
  file is dropped before any model call and is never stored; the step
  `document_fetch.files_filtered` lists every downloaded file with its place
  and reason, and no line of a file. No file kept ends the session as "no
  documents on the site".
  Then every file that is left is classified, as "The classification of a
  download" below describes. A file decided as life insurance with no
  savings, or as a product the provider has no type for, is left out: not
  stored, not attached, not counted in the texts.
  Managers insurance is a document type of Phoenix, Harel, Menora and Migdal
  (`managersInsuranceType`, key `life_insurance_annual`, list type
  `life_insurance_savings`; `namesManagersInsurance` says which list item
  counts, and such an item is no pension item of the site). For an agent type
  whose list has no such type the provider is described without it
  (`specForProfile`). An item the list lacks is created at delivery like any
  other kind (`planFetchedRows`), and the texts say "ביטוח המנהלים".
  When the list holds two live pension items of a site, `pensionFundOfText`
  reads which fund a pension file is and `pensionFundTargetRow`
  (`fetchedRows.ts`) sends it to the item of its own fund.
  Tested in `tests/keepCapitalDeclarationFiles.test.ts`,
  `tests/capitalDeclarationText.test.ts`, `tests/siteClassifiers.test.ts`,
  `tests/pensionFundOfText.test.ts`, `tests/reportNames.test.ts`,
  `tests/altshulerSelect.test.ts`, `tests/migdalSpec.test.ts`,
  `tests/classifyFetchedFiles.test.ts` and `tests/fetchedRows.test.ts`.
- **The classification of a download** (openspec `document-fetch`,
  `classify-fetched-files-by-content`): a download from a fund site has two
  stages, the same on the six sites. Stage one is the download code of the
  site (the runner): it hands the files over, each with the place it came
  from. Stage two is `classifyFetchedFiles`
  (`documentFetch/classifyFetchedFiles.ts`), called by `deliver` after the
  keep rule: code decides what every file is from its text, with the rules of
  its own site. The rules differ per site and live one file per site in
  `documentFetch/classifiers/` (`altshulerShaham.ts`, `harel.ts`,
  `phoenix.ts`, `menoraMivtachim.ts`, `migdal.ts`, `meitav.ts`; the provider
  names its rules in `classifyFiles`, the list is `SITE_CLASSIFIERS` in
  `index.ts`). The marks they read are in `classifiers/marks/`
  (`siteMarks.ts`, `fundTitles.ts`), one key per mark. A mark enters the
  rules of a site only from a real file of that site: Menora prints no
  "אישור מס עבור" title, so its rules read the annual report title instead.
  The rules are given the text of the pages, the page count and the account
  number only (`ClassifierFile`): the kind and the place the download code
  wrote decide nothing, and no model is called.
  Each file ends one of four ways. One product: the file is delivered under
  the kind of that product (`kindOfProduct`). Several products (Altshuler
  Shaham): the file is cut into one file per product. A product that is no
  document of the list (life insurance with no savings; managers insurance
  for a list with no such type): the file is left out. No answer (no text, no
  mark, marks of two products, a failed cut): the file is not recognised — it
  is stored with the status `not_needed`, attached to no item, left out of
  the confirmation, the email and the file checks, and the planner is told
  not to tie it (`formatFileAnalysis` in `prompt.ts`). When no file is
  classified or cut, the session ends as "no documents on the site", and the
  files that were not recognised are still stored.
  Every file gets one step `classify_fetched_file`
  (`documentFetch/fetchedClassificationDetail.ts`): the marks of the site's
  rules as checks (found or not found), the product of each page, the
  decision, how it was decided, the place on the site (shown only) and the
  list item. It sits on the stored file, in the block of that file in the
  trace; a file that is left out has its step on the session; a file that
  was not recognised has a warning step. The older steps
  `document_fetch.product_read` and `document_fetch.file_split` are no longer
  written and stay readable.
  To read one real file by hand: `npm run classify-fetched -- <site>
  <file.pdf>` (`scripts/classifyFetchedPdf.ts`) prints the marks and the
  answer with the same rules. What the real files of each site showed is in
  the archived change folder (`real-files.md`).
- **Credentials**: `client_portal_credentials` (migration 025, plaintext, same
  precedent as the OAuth token tables), imported from the accountant's
  boards/sheets via the shared client-import mapping (two optional columns:
  national ID + permanent user code), synced for new *and* existing clients.
  Only the tax authority needs that row (its login also takes the user code).
  Altshuler, Harel, Phoenix, Meitav and Menora log in with a national id + the client's WhatsApp
  number (Migdal with the national id alone — it sends its SMS to the number
  it holds, so the WhatsApp number is only the relay channel), and take the id from `documentFetch/clientId.ts` `clientIdNumber` in
  one shared order — the provider's own credentials row → the tax-authority
  row → `agent_fields.id_number` stored by the kickoff from the CRM card —
  used both by the availability check (`flow.ts`) and the runner's login, so
  an offer the agent makes can always be carried out; verification's
  `clientIdOnFile` uses the same helper before its lazy CRM fetch (openspec
  `document-fetch`).
- **WhatsApp media (outbound infra, currently unused)**: `sendWhatsAppMedia` +
  a signed, expiring public link (`src/storage/mediaUrl.ts` +
  `GET /media/:token`, `MEDIA_SIGNING_SECRET`), since Twilio fetches media
  server-side and blobs are otherwise private. The 106 flow stopped using it —
  documents go to clients by email attachment only (see above).
- **Prod**: `Dockerfile.browser-runner` (Playwright/noble base, Chrome
  channel, Xvfb, non-root) is the only image with a browser — web/worker stay
  Alpine. Two runner modes (`DOCUMENT_FETCH_RUNNER_MODE`, `fetchClient.ts`):
  - `static` (local dev): one long-lived runner process at
    `BROWSER_RUNNER_URL`, with ONLY
    `BROWSER_RUNNER_PORT`/`BROWSER_RUNNER_TOKEN`/`DOCUMENT_FETCH_SESSION_TTL_MS` in
    its env.
  - `aci` (prod): the tax authority drops non-Israeli source IPs (and only
    some Azure Israel ranges pass its filter), so each session gets its own
    throwaway Azure Container Instance (`documentFetch/aciSessionPool.ts`) in the
    `fiscalmind-israel` RG's `aci-sessions` subnet, whose NAT gateway holds a
    static egress IP verified against the site. Group names derive from the
    session id (worker restarts re-find containers via ARM — no DB state);
    containers are deleted on download/close/expiry, with a 15-min orphan
    sweep as backstop. The worker's managed identity has Contributor on that
    RG; image pulls use an AcrPull user-assigned identity
    (`DOCUMENT_FETCH_ACI_ACR_IDENTITY_ID`). The Israel vnet is peered to the
    Poland vnet, so the worker reaches session containers on private IPs.
    Capacity: `sessionTracker` caps at 100 (`DOCUMENT_FETCH_MAX_LIVE_SESSIONS`);
    the document-fetch queue runs concurrency 8 in this mode.

### Site access screen (admin, `#/site-access`)

Admin-only monitor of every external site the agent is meant to log in to
(openspec `admin-site-access`). The list is a fixed catalog in
`documentFetch/accessCatalog.ts`: one entry per site × product (9 pension funds,
11 study funds, the tax authority). Each card shows a **built** badge (a
provider in `documentFetch/providers.ts` has that site id and offers that product
key), access counts (total / today / 7 days / 30 days, calendar days in
`ACCOUNTANT_TIMEZONE`, by `created_at`) and a **health** badge from the two
newest `delivered`/`failed` sessions (healthy, warning, failing; a
"no documents on the site" failure counts as a successful login; expired and
cancelled sessions never judge health). A session counts as an access once it
reached the site (`status` logging_in/verifying/downloading/delivered/failed,
or `otp_requested_at` set); a NULL `document_keys` counts under every product
the provider offers. Data: `GET /api/admin/site-access`
(`db/queries/siteAccess.ts` → `documentFetch/siteAccessReport.ts`); no table of
its own. **Rule for new providers:** the provider id must equal the catalog
`site`, which for fund managers is the `institutionsTable.ts` key (a Meitav
provider is `meitav`); `tests/accessCatalog.test.ts` fails on drift.

## Prompt-injection defenses (content-level)

All untrusted content (email subject/body, WhatsApp text, file bytes and the
analyses derived from them, sheet/board cells, monday docs) is treated as
hostile on its way into any LLM prompt. Three layers, all mandatory when
touching prompt builders or planners:

- **Structural** (`src/agents/shared/promptSafety.ts`): every data section is
  delimited by nonce fences (`--- NAME [a1b2c3d4] ---` via
  `makeFenceToken`/`fence`/`endFence`) so content can't forge a boundary it
  can't name. The token is random per call for every stage except the
  planner, whose token is fixed per client (`plannerFenceToken`: HMAC of the
  client id with `SECRET_ENC_KEY`, never stored) so the start of its input
  repeats and the provider cache can serve it; the planner's gate refuses an
  outgoing text that contains the token (`fenceTokenFault`); every untrusted string passes `sanitizeUntrusted`/`sanitizeInline`
  (strips bidi/zero-width/control chars, defangs `---`/`===`/``` ``` ``` runs,
  caps length); an untrusted-data doctrine (`buildUntrustedDataDoctrine`) is
  appended to every agent's system instruction **outside** any
  accountant-editable template; inbound messages that trip the regex heuristics
  (`detectInjectionHeuristics`, also logged at ingestion in the webhooks) get a
  SECURITY NOTE annotation in the transcript. The doctrine names the
  platform-written sections (`PLATFORM_SECTIONS` in `prompt.ts`: WhatsApp
  channel, document fetch, deadline, intake status) as trusted — their
  guidance is binding; client-sourced content never is. The planner gives
  **no** injection verdict (its schema has no `suspected_injection`; removed
  2026-09-18 after it flagged the platform's own WEBSITE DOWNLOADS block):
  detection belongs only to the dedicated screens below, which run before the
  planner, and every planner state change stays behind the code gates.
- **Analyzer isolation + quarantine** (`analyzeFile`/`analyzeReceipt`): the
  file analyzers see only the file bytes (never the conversation), are told
  the file is untrusted, report `injection_suspected`, and their
  `matched_document_id` is validated against the real list at write time.
  Quarantined files (`isQuarantined` in `src/agents/shared/fileEvidence.ts`:
  suspected or illegible) render as an explicit warning in transcripts, are
  never linked to documents, and never count as evidence; the workspace files
  card shows a "תוכן חשוד" badge.
- **Authority reduction** — LLM verdicts alone can't flip consequential state:
  - Documents: `collected` requires file evidence — the
    analyzer's own match (tier A, `fileMatchesDocument`) or a planner pairing
    with a verified legible file (tier B, `isVerifiedLegibleFile`). A no-file
    claim ("delivered by fax / in person") becomes status **`claimed`**
    (migration 030) + a confirm-request email to the accountant; only the
    accountant's click (documents-tab checkbox → `collected`) completes it.
    Goal completion counts only `collected`.
  - Document fetch: `start_login` requires a live WhatsApp conversation — an email
    alone can never arm it (see the 106-fetch section above).

Tests for the pure helpers live in `tests/` (`npm test`, node:test via tsx).

## Current state & deferred work

- **Client-import sources**: the accountant links monday boards (per-instance
  in `agent_instances.settings`, `declarationOfCapital/settings.ts`; Google
  Sheets are supported by the shared machinery but hidden for this
  phone-keyed, kickoff-only type) and rows are enrolled via the kickoff
  webhook — the settings panel's per-source "import now"
  (`POST /client-sources/scan`, optional `source` body narrows the sweep to
  one board/sheet) and the daily sweep (queue `client_import_scan`, 00:50
  local + boot catch-up) exist but skip catalog-seeded types. Shared
  machinery lives in `src/agents/shared/`: `clientSources.ts` (source schemas
  + whole-source sweep + candidate collection), `clientImportScan.ts`
  (enroll-all scan; no LLM screening), `clientSourcesRoutes.ts` (the
  `/client-sources/*` routes the agent mounts), `mondayData.ts` /
  `googleData.ts` (the live board/sheet reads, also used by the kickoff
  webhook and the board status sync). Web: `ClientSourcesSettings.tsx` is the
  shared panel (connections, board/sheet pickers, import-now).
- Deferred (unblocked by design, not built):
  inbound **email** fan-out when one accountant has the same client email in
  two agents (the 019 uniqueness relaxation to `(client_id, message_id)`
  already allows it — today routing picks the user-scoped match). The
  WhatsApp half of that ambiguity is resolved since migration 021: each
  number is dedicated to one instance, so the `To` number picks the agent.
  Also deferred: BullMQ repeatable-job queue for `'none'`-model periodic
  agents; a retention / purge rule for deleted clients' personal data and
  blobs (soft delete keeps `client_files` rows, so a purge job has the
  keys); undelete.
- Per-agent LLM cost attribution shipped with migration 023: `llmUsage.add`
  writes both the lifetime `llm_model_usage` counters and a daily
  `llm_usage_daily` bucket per (day, accountant, agent instance, model), days
  bucketed in `ACCOUNTANT_TIMEZONE`; both carry `cached_tokens` since 049
  (prompt-cache reads, a subset of input, billed at the discounted
  `cache_read_input_token_cost` rate — `computeCost` in `src/llm/pricing.ts`
  is the single arithmetic path). `GET /api/admin/llm-usage/daily?days=N`
  returns the priced cube; the admin `#/usage` page (AdminUsage.tsx) charts it
  with client-side grouping (accountants / agent types) and filters. Every new
  Gemini call site must pass its agent instance id to `llmUsage.add`.
- **Per-call LLM log** (migration 049, admin-only; the A/B experiment arms
  that shipped alongside it were removed by migration 052).
  `llm_calls` is the per-call record: the exact
  request (binary parts reduced to `{mimeType, sizeBytes}` placeholders —
  never bytes), the response text, tokens by kind incl. cached, and the four
  per-token USD prices **at call time** plus the computed cost. It is written
  centrally from `generateWithRetry` for every call site that passes an
  `LlmCallLogContext` (fire-and-forget; logging never fails the call). **Every
  new LLM call site should pass a `LlmCallLogContext` to `generateWithRetry`**
  alongside the existing `llmUsage.add` obligation (today wired: the
  the agent's eight sites — `planner`, `message_judge`, `questionnaire_schema_mapping`, `injection_detection_llm`, `page_orientation`, `file_splitting`, `file_classification`, `file_content_extraction`).
  Like `audit_events`, `llm_calls` has no FKs — call history outlives clients.
- **Audit trail + anomaly detection** (migrations 031-032): `audit_events` is
  the per-action forensic record — one row per outbound email/WhatsApp,
  tax-authority login/OTP/delivery, LLM-driven status change
  (collected/claimed/goal-complete statuses), injection-suppressed
  planning cycle, auto-enrollment, accountant override and mutating admin API
  call. **Every new outward-facing or state-changing action site must call
  `recordAudit`** (`src/audit/audit.ts`, fire-and-forget — it never fails or
  slows the action), the same way every Gemini call site must call
  `llmUsage.add`. Two deliberate deviations from house conventions, both
  because audit history must outlive what it describes: the user/instance/client
  id columns have NO foreign keys (migration 036 — FK cascades would trip the
  append-only trigger, and keeping the historical id beats nulling it; labels
  live in `detail` JSONB), and it carries the repo's only DB trigger, which
  makes it append-only at the database layer (`auditEvents.ts` is insert+read
  only — never add update/delete functions).
  Admin mutations are recorded centrally from `requireAdmin`
  (`src/audit/adminAudit.ts`), attributed to `req.realUserId` so impersonation
  attributes to the real admin; request bodies pass through `redactForAudit`
  (`src/audit/redact.ts`, pure + tested). Detection is two-tier: `critical`
  audit events (injection suppression, kill-switch flips, whitelist grants)
  alert at event time from `recordAudit`, and the `anomaly_scan` queue
  (every 15 min, `src/alerts/anomalyScan.ts` over pure rule evaluators in
  `anomalyRules.ts`) sweeps for send-volume/enrollment/token spikes, repeated
  document-fetch failures and off-hours tax logins. Findings land in
  `anomaly_alerts` (deduped per rule+scope by `insertIfNotRecent`) and email
  the DB-managed admins (`users.is_admin`, falling back to `ADMIN_EMAILS`
  before the one-time bootstrap has seeded any) via
  `src/alerts/adminAlert.ts` — the platform's only admin-facing email path. Alerts + the raw trail are on the admin `#/audit`
  page (AdminAudit.tsx); the dashboard shows only the open-alert count badge.
  Two intentional kill-switch exceptions, per the flag-and-notify doctrine
  (detection never auto-acts): `recordAudit` and the anomaly scan are NOT
  kill-switch-gated — they are the layer that must keep seeing during an
  incident.

## Code gates and the three injection layers (2026-09-11)

Ported from the standalone sibling DoC agent (`projects/salesforce-agent`):

- **Every LLM result is followed by a named code gate**, audited as one row
  per run with `detail.result: true|false`, the reason, and — since
  2026-09-12 (openspec `code-gates`) — `detail.checks`: the ordered list of
  the checks that actually ran, each `{ key, passed, note, observed, expected }`
  (`note` = the failure reason, `null` on a pass; `observed` = the value the
  check looked at, also on a pass; `expected` = the reference it was compared
  with, when there is one; a check that did not apply is absent, not
  "passed" — except in `verify_extraction`, which since 2026-10-10 (openspec
  `skipped-checks-in-trace`) lists EVERY check of the document type's list in
  the type's order, a check that did not apply as `passed: null` with the
  Hebrew skip reason as `note` and no values, so the trace never shows a
  silent gap against the type's documented list; `verdictOf` ignores those
  entries). National ids never appear in full — `maskId` keeps the last three
  digits. The type, the `check()` builder and `maskId` live in
  `shared/gateChecks.ts`; the pure rules modules return the list and the call
  sites only copy it into the audit row.
- **Every check of a model answer is one function in its own file** (openspec
  `code-gates`, since 2026-12-23): `checks/<stageKey>/<id in camelCase>.ts`
  under `declarationOfCapital/` (both agent types run it), `annualReport/`
  (the annual report tools) or `shared/`. The function is pure, returns
  `null` on a pass or the failure text, and that text is written nowhere
  else. The rules modules keep the order of the checks and the audit
  entries and call these files. One list names every check:
  `CODE_CHECKS` in `shared/codeChecks.ts`, built from the entry files in
  `shared/codeCheckEntries/` (id, stage, tools, agent types, Hebrew name,
  outcome, trace key). The admin's code checks tab
  (`#/agents/<type>/checks`, `shared/agentTypeChecks.ts` →
  `GET /api/admin/agent-types/:agentType/checks`) shows that list with the
  text of each file. `tests/codeChecks.test.ts` fails when a check file has
  no entry, an entry has no file, or a rules module writes a failure text
  itself (a line that throws a system error and is not a check carries the
  comment `// not a check`). `npm run build` copies the check files into
  `dist/` so the tab shows them in production.
- Gates and their checks:
  `injection_detection_regex` (one check per named pattern, the match as the
  note), `validate_injection_scan` (`clean_without_evidence` |
  `hit_has_evidence` + `evidence_verbatim` when the text was readable),
  `validate_form_resolutions` (one check per proposed catalog type key, drop
  reason as note), `validate_page_orientation` (`turned_pages_inside_file`,
  then `turned_pages_listed_once` — a failed check ends the list),
  `validate_file_split` (`document_count_within_cap`, then
  `ranges_inside_file`, `ranges_ordered_no_overlap`, `all_pages_covered` — a
  failed check ends the list), `validate_classification` (`matched_id_known`,
  `matched_type_agrees`, then `not_injection_suspected` / `legible` — the
  quarantine checks are reported but never change `result`),
  `validate_tool_calls` (one row per planner turn, stored before the steps of
  the calls: the one check `tool_calls`; the trace shows it as the first row
  of its turn),
  `validate_message` (one row per decide attempt: `tool_calls` — offered
  tools, per-tool schema, exactly one `conclude` — then `business_rules` via
  `gateDecision` in `decisionTools.ts`; the second is absent when the calls
  failed; plus `message_judge` in a turn whose message the judge read:
  failed only when the judge refused the message, with the failed judgment
  keys as the note), `validate_message_judge` (`judgments_complete`, then one
  entry per judgment key — `grounded`, `asks_open_only`,
  `reports_file_results` — passed, failed with the judge's reason and quote,
  or not decided: `not_applicable`, or a failure the gate did not keep),
  `verify_extraction` (the per-document table
  from `verifyChecks.ts`, judged over the document's OWNER parties:
  `legible`, `expected_type`, `subject` (some owner is the client or the
  spouse), `id_checksum` (every owner id), `id_matches_client` (passes when
  the document was accepted for the client and/or the one spouse on file;
  its `expected` names the person(s) matched and the source of each id:
  `client ••••••448 (monday CRM)`, `spouse ••••••821 (document)` — on a
  failure both persons on file); for `pension_provident` and `study_fund`,
  right after `expected_type`, `fund_kind_matches_item` (openspec
  `document-extraction`, since 2026-12-25: the fund kind the file prints —
  study fund, pension fund, or provident fund with the investment provident
  fund — against the kind the item's name names; the kinds of the file are
  read by code from its fund titles, `readFundKindsOfFile` in
  `verifyDocument.ts` → `fundKindsOfPages`, else from the extracted fund
  name; skipped for a general item and when no kind can be read; a file of
  several kinds fits when one is the item's), then `spouse_adopted` (informational, only
  when an owner's id was just adopted as the spouse's — see "Spouse
  identity" below), `co_owners` (informational: the other owners, never a
  rejection), `client_id_on_file` (when an owner prints an id but none is on
  file — reported, never enforced),
  `as_of_date`, `not_expired`, then `type_fields` and
  `period_covers_valuation_date` for a type that declares extraction fields
  (see "Type-specific extraction fields" above) — each with the value read
  from the document as `observed` and the reference as `expected`;
  `type_fields` names the missing or malformed field by label in its reason
  (a number below the field's bound included); rows recorded before
  2026-10-10 also carry an `amounts` entry, rendered as recorded; the row's
  detail also carries `fields` (key, Hebrew label, value) so the step modal
  lists the typed values by name). In the trace viewers every
  step row is a button that opens `StepDetailModal`: a "what the step did"
  section built by `stepSummary.ts` from the row's detail (document names,
  evidence quotes, channel, scheduled time; labels in `i18n.stepFieldLabels`,
  unknown keys listed generically so nothing is hidden), then, for a gate
  row, its `checks` list (✓ / ✗ per check, "נבדק:" / "צפוי:" value lines,
  the note under a failure; labels in `i18n.gateCheckLabels`; a check whose
  two values are not "found" against "expected", like `issuer_matches_item`,
  names them itself in `i18n.gateCheckValueLabels`), then the raw
  JSON collapsed.
  Every step has its own link, `<site>/#/steps/<audit row id>`
  (`stepLink.ts`). `App.tsx` handles that hash before the admin / workspace
  split (the workspace router would rewrite it) and, for an admin only,
  mounts `StepLinkPage`, which loads the row from
  `GET /api/admin/audit-events/:id` (requireAdmin; same step shape as the
  conversation endpoint, no `discarded`) and shows the same modal, or an
  in-app "step not found" card. The modal has no close button (it closes on
  the backdrop and Escape); at its top, beside the title, sit two copy
  buttons: "copy link",
  and "copy details" (the link, then the whole step as JSON — the way to hand
  a step from sandbox / production to Claude, whose shell reads only the
  local database). Locally, `npm run step -- "<link-or-id>"`
  (`scripts/showStep.ts`) prints the row as JSON.
  A step about a received file (audit target `document_file`:
  `validate_classification`, `validate_page_orientation`, `file.pages_turned`,
  `validate_file_split`,
  `injection.cycle_suppressed`, `email.document_sent`; or audit target
  `client_document` with the file in `detail.fileId`: `verify_extraction`,
  `document.verified`, `document.verification_failed` after a failed check,
  `client.spouse_inferred`) opens as a two-pane
  modal: the details on one side, the document itself on the other (PDF in
  the browser's viewer, image as a picture, "download" and "open full size"
  above it; stacked under 900px). The file is read by the step id alone —
  `GET /api/admin/audit-events/:id/file` (name and type), `/file/view`
  (inline) and `/file/download` (requireAdmin; `stepFile.ts` resolves step →
  file, 404 for a non-file step, a deleted file, or a detail-named file of
  another client) — so it also works from a step link with no impersonation.
  The browser applies the same rule (`isFileStep` in `stepLink.ts`) to decide
  whether to ask; keep the two in step. The modal asks for it only on open. The
  streaming and the inline-type allowlist live in `src/api/fileStream.ts` /
  `fileDisposition.ts`, shared with the workspace file routes — never copy
  them: an HTML or SVG file served inline would run script on the API origin.
  The documents card's "download all" button reads `GET /clients/:id/files.zip`
  (openspec `workspace-documents`): `src/api/filesZip.ts` picks the files (every
  file except the original of a split), their paths and names
  (`downloadName.ts`, the same name rule as the single-file download) and
  streams the zip; the browser hides the button by the same `split` rule.
  LLM calls have the same handles (`callLink.ts`, mirror of `stepLink.ts`):
  the call modal (`CallDetailModal` in `admin/AdminLlmCalls.tsx`, opened
  from a trace chip, the admin call browser, or a call link) carries "copy
  link" (`<origin>/#/llm-calls/<llm_calls id>` — the call browser's own
  drill-down address) and "copy details" (the link, then the whole call as
  JSON: metadata, exact request, raw response). The single-call answer also
  carries `names` (`{documents: {id: name}, files: {id: label ?? filename}}`
  of the call's client, built by `callNames` in `api/llmAdmin.ts`): the
  tool-calls pane prints each call's args through `withNamedIds`
  (`callLink.ts`), which adds `document_name` after `document_id`,
  `file_names` after `file_ids` and so on for every known id — the ids
  themselves are never changed — so a failed planner answer (no tool steps
  recorded) is still readable; "copy details" carries the map too. While impersonating, the
  workspace router would rewrite that hash, so `App.tsx` mounts
  `CallLinkPage` for `isAdmin && impersonating && isCallHash(hash)` (modal
  by id, in-app "call not found" card for a malformed id; close → `#/`);
  without impersonation the admin dashboard router opens it as today.
  Locally, `npm run call -- "<link-or-id>"` (`scripts/showCall.ts`) prints
  the call in the "copy details" shape.
  A gate never flips a security verdict: it drops or rejects, it does not
  make a "suspected" answer "clean". Pure rules modules (no llm/db/audit
  imports, tests run without an API key): `shared/injectionRegex.ts`,
  `shared/injectionScanRules.ts`, `splitFileRules.ts`, `analyzeFileRules.ts`,
  `formIntakeRules.ts`, `verifyChecks.ts`,
  `decisionSchema.ts`.
- **Request builders**: each stage exports the exact `generate()` request it
  sends (`buildFormIntakeCall`, `buildInjectionScreenCall` /
  `buildFileScreenCall`, `buildFileSplitCall`, `buildAnalysisCall`, `buildExtractionCall`,
  `buildDecisionCall`) and the runtime does `runLlmCall(build…(), { log })`
  (`llm/llmCall.ts`). The evals harness (`evals/`) calls the same builders
  with a per-call `model` override and a file log sink, so it tests what the
  app sends and leaves no trace in `llm_calls`.
- **Three injection layers on every untrusted input** — form answers
  (`formIntake.ts`), every inbound message (`screenInbound.ts`,
  before planning) and every attached file (`analyzeInboundFile.ts`,
  before classification): (1) `injection_detection_regex` — eleven named
  patterns, first hit wins, no model; for a PDF also over the text layer
  `shared/fileText.ts` can read (dependency-free; Hebrew CID fonts come out as
  glyph ids, so '' / short text means "not checkable", never "clean");
  (2) `injection_detection_llm` — the dedicated LLM scan, a text variant and a
  multimodal file variant (margins, footers, tiny/low-contrast text), fails
  closed; (3) `validate_injection_scan` — a hit must quote the reviewed text
  verbatim, a clean verdict carries no evidence, a rejected proof never flips
  a hit. A hit on a message sets `messages.blocked` (migration 054): the
  transcript shows `[message withheld …]`, the client gets a fixed WhatsApp
  reply with no model consulted (`BLOCKED_REPLY_HE`), and the re-plan still
  runs so the follow-up chain survives. A hit on a file sets
  `client_files.analysis_status = 'blocked'` + `blocked`: quarantined before
  classification (`isQuarantined`), never evidence, never linked. Both audit
  one `injection.cycle_suppressed` row (the sibling's name; targets the email
  / document_file, `detail.source` = `inbound_message_screen` /
  `inbound_file_screen`). Stage purposes carry the sibling's names too since
  migration 056: `injection_detection_llm`, `questionnaire_schema_mapping`,
  `planner`, `file_classification`, `file_content_extraction`.
- **Multi-document PDFs are split before classification** (2026-09-19,
  migration 058, openspec `file-splitting`). Inbound-file order in
  `analyzeInboundFile.ts`: analyzable check → what the model reads
  (`renderForModel` → `shared/modelFile.ts`: a PDF or image as is, an xlsx
  or CSV rendered to tab-separated text by `shared/spreadsheetText.ts`,
  openspec `spreadsheet-files`; an unreadable spreadsheet is marked
  `failed`) → the three injection layers on
  the whole file → for a scanned PDF (a PDF that holds no font, so it has no
  text layer: `pdfPages.ts` · `readPdfFacts`), whatever its number of pages,
  the `page_orientation` stage (`pageOrientation.ts`: "which pages are not
  upright, and on which side of the page is the top of the text" — `left`,
  `right` or `bottom`; the answer is page numbers and values of that list) →
  the `validate_page_orientation` gate (`pageOrientationRules.ts`: every
  listed page is a page of the file, and no page is listed twice; audited on
  the file) → when the accepted list is not empty, code turns those pages
  (`uprightPdf.ts`: the rotation number of the page, so the content keeps its
  quality), stores the upright copy next to the received file
  (`<blob key>.upright.pdf`) and points the row to it: `blob_key`,
  `size_bytes` and `sha256` describe the copy, and `original_blob_key`
  (migration 122) keeps where the file as the client sent it is stored. One
  `file.pages_turned` step row says which pages were turned and how far, or
  that the turn failed (`cannot_turn`, `store_failed`). Every later reader —
  the split, the classifier, the document check, the file viewers, the
  downloads — follows `blob_key`, so it gets upright pages with no code of its
  own. A file is turned at most once (a row with `original_blob_key` skips the
  stage), any failure of the stage leaves the file as received, and only a
  held provider makes the file wait (openspec `upright-scanned-pages`; the
  flow with its side effects injected is `uprightFileCore.ts`) → for a PDF
  whose page count (read by code, `pdfPages.ts`) is 2 or more, the
  `file_splitting` stage (`splitFile.ts`: "which pages form each document";
  the answer is page numbers plus an audit-only `kind`) → the
  `validate_file_split` gate (`splitFileRules.ts`: 1..20 documents, every
  range inside the file, ascending with no shared page, every page in exactly
  one range; audited on the parent file) → when 2+ documents are accepted,
  `cutPdf` makes one child PDF per range, each stored as an ordinary
  `client_files` row (`parent_file_id`, `page_from`, `page_to`, the parent's
  `message_id`, attachment id `<parent>#p<from>-<to>` so a re-run inserts
  nothing) → the parent gets `analysis_status = 'split'` → **each child goes
  through the unchanged classifier** (one file, one verdict) and then links and
  verifies like any file. Children skip the injection layers (the whole parent
  passed them); the classifier's and the extractor's own flags still apply per
  child. Anything else — an image, a one-page PDF, a PDF the library cannot
  open, a rejected answer, a single accepted document, any error — cuts nothing
  and classifies the whole file as before. The parent is kept as the original
  the client sent: never classified, never evidence (`isSplitParent`), never
  paired by the planner (`applicableFilePairs` drops it; the transcript tells
  the planner to judge the children), shown in the documents tab's unmatched
  group with a "split into N documents" badge. The conversation shows the
  parent and every child as attachment chips under the message the file came
  on; a child chip reads "<original's name> · pages X–Y". Known limit: ranges
  are consecutive pages, so a scan with pages in mixed order will not split
  correctly.
- **Attachment chips carry a preview** (2026-11-11, openspec
  `conversation-attachments`). Every chip in `Timeline` (message bubbles and
  the children under a `validate_file_split` row) is a small card: the image
  itself, or the first page of a PDF, above the name/size line. PDFs are drawn
  in the browser by `pdfjs-dist` (`web/src/components/pdfThumbnail.ts`,
  imported on demand so it is its own chunk; worker emitted as a Vite asset),
  from the same `/files/:id/view` stream the viewer uses — no server route, no
  stored thumbnails. `previewKind` (`attachmentPreview.ts`) mirrors the
  server's `INLINE_VIEW_TYPES`; anything else, or a PDF that fails to render,
  keeps the icon-only chip. Loading is IntersectionObserver-gated and PDF
  renders are cached per file id for the page's lifetime.
- **A matched child is named after its list document** (2026-09-19, openspec
  `file-splitting`, no migration). When the classifier matches a child and
  `validate_classification` keeps the match (and the child is not
  quarantined), `classifyAndStore` writes the matched row's name to
  `client_files.label` (`splitChildNames.ts` `childDisplayName`; our own
  list text only, never the model's `kind` or the file's text). Quarantine or
  a failed analysis → `label = NULL` and the page-range name stays. The label
  follows a planner link to another row (`plan.ts`, after `linkToDocument`).
  Since 2026-09-22 (change `name-matched-files-by-company`) a matched row of
  an institution-bound type that names no company gets the file's company
  appended — `companySuffixedName` in `splitChildNames.ts`: "<row name> —
  <institutions-table nameHe>" when `identifyInstitution(issuer_name)` finds
  exactly one company, the row's name alone otherwise. The same function
  names the rows the per-company split makes (below), so a child's label and
  the row it ends under carry the same string. Since 2026-12-03 (change
  `repair-newer-unchecked-file`) a row whose name names several companies —
  the fund's own and an employer that is a bank or an insurer, "קופת גמל
  הראל — בנק לאומי בע"מ" — gets nothing appended when the file's company is
  one of them (`institutionsNamedIn` in `institutions.ts`); before, such a
  name read as "no company" and the company was appended on every tie.
- **An unmatched child is named after its type and company** (2026-09-20,
  openspec `file-splitting`, no migration). With no kept match,
  `splitChildNames.ts` `childLabel` builds the label from two of our own word
  lists: the catalog's `shortNameHe` of the file's `document_type` (a few
  words, never a date — no code has checked the date of an unmatched file)
  and, when `identifyInstitution(issuer_name)` finds exactly one company, that
  entry's `nameHe` from the institutions table (always one of its own
  `aliases`; English `name` for the foreign banks) — "קרן השתלמות — הראל".
  Unknown company or two companies → the type words alone; type `other` →
  no label. The model's `issuer_name` is only looked up, never shown. A label
  is display only: it links nothing and the planner's view is unchanged. Two
  children of the same type and company get the same label; the page range
  next to it tells them apart. Children analysed before this change:
  `npm run db:backfill-child-labels` (idempotent).
- **Child names, common rules.** The stored `filename`, the blob key and what the planner
  sees do not change. Shown as: documents tab = label + "pages X–Y of
  <original>"; conversation chip = "<label> · <original's name> · pages X–Y";
  viewer title = "<label> · <stored name>"; download =
  `<label> (<original base> pX-Y).pdf` (`childDownloadName`, illegal file-name
  characters replaced). Files that were never split get no label from this.
- **Classification cross-check**: capital-declaration files answer with a
  closed `document_type` (catalog keys + `other`, `CAPITAL_DOCUMENT_TYPE_VALUES`);
  `validateClassification` drops a matched id the model was not shown or
  whose row type disagrees with `document_type`.
- **Document papers** (2026-10-03, openspec `document-papers`, migration
  060): a catalog type may declare `papers` — a closed sub-list of the
  concrete papers the office accepts under it (`CatalogPaper`: `key` unique
  across the catalog, `shortNameHe`, optional `analysisHintHe`). Only
  `real_estate` declares them today: `purchase_contract`,
  `payments_appendix`, `tabu_extract`, `purchase_tax_assessment`,
  `cost_declaration`, `inheritance_order`, `builder_payments_report`.
  Which papers a property needs is prompt text only (catalog
  `descriptionHe`, the mapping prompt's `real_estate` rule, the planner's
  real-estate branch; openspec `real-estate-second-hand-contract-only`,
  2026-10-07): second hand → contract only; from a builder → contract +
  appendix (+ builder report when not delivered / not fully paid on
  31.12); "bought" with no source → contract only and the planner asks;
  contract lost → assessment + tabu as the second option; assessment
  without a cost → signed cost declaration + tabu. The owner's reference is
  the Notion page Accounting → Real estate. A
  checklist item of such a type carries `client_documents.paper_key` (set by
  the questionnaire mapping's and the planner's instance `paper_key`, '' =
  none; `instancePaperFault` is the shared rule; `splitByCompany` copies the
  head's); the classifier answers `document_paper` (nullable enum of all
  paper keys; the gate nulls a paper not of the answered type) and
  `validateClassification` adds `matched_paper_agrees` after the type check
  when the matched row carries a paper; `paperRefusal` (`fileTies.ts`)
  refuses a planner tie whose papers differ (`paper_differs`);
  `buildExtractionCall` names the expected paper + its hint; `childLabel`
  names an unmatched child of a type with papers after the paper's short
  name; the planner's file line shows `document paper: <key>` and the
  documents section shows `נייר: <name> (paper_key: <key>)`. Rows with
  `paper_key = NULL` (older rows, ad-hoc rows, types without papers) behave
  exactly as before. Why a sub-list and not new catalog types: every catalog
  type is also an interview question and a questionnaire verdict. Synthetic
  evals: `purchase_contract_dinovitz_2001.pdf`,
  `payments_appendix_dinovitz_2001.pdf`, `tabu_extract_dinovitz_2025.pdf`
  (cases `cls_18`–`cls_20`).
- **Chat-stated cost** (2026-10-12, openspec `chat-stated-cost`, migration
  062). A cost declaration — the property paper `cost_declaration`
  (`clientMayStateInChat: true` on `CatalogPaper`, `paperMayBeStatedInChat`;
  `paperStatedBy` names the tool: `state_cost` for it, `state_vehicle` for the
  vehicle declaration below) — may be closed by the client's own WhatsApp
  message instead of a file. `vehicle` therefore declares papers too
  (`vehicle_license`, `vehicle_purchase_document` and, since 2026-10-18,
  `vehicle_declaration` in place of the former `vehicle_cost_declaration`;
  062 backfilled existing rows by name prefix, 066 renames the paper).
  The planner answers `stated_costs` (existing pending item) or an
  instance's `stated_cost` (a row created in the same answer; `amount: 0` =
  none, a non-nullable shape against the Anthropic union budget);
  `validateStatedCosts` checks the paper, the quote (the usual evidence
  rule) and that the amount is written in the quote as digits or "N אלף" /
  "N מיליון" (`amountAppearsIn`), reporting `stated_cost_item_allows` and
  `stated_cost_amount_in_quote` in the `validate_message` row. The prompt
  keeps the paper first: the statement is accepted only after the client said
  the receipt / contract is missing. `applyStatedCosts` (step
  `state_cost`, audit `document.stated`) sets the new status `stated`
  with `resolution_evidence = {source:'chat', message_id, quote, amount,
  currency}`; `stated` is settled like `approved` (`allDocumentsSettled`, the
  card's progress count, INTAKE STATUS) and the documents section shows
  `הוצהר בצ'אט: <amount> <currency> — "<quote>"` (`statedCostLine`). The
  documents card shows a stated row with its own badge and a clickable note
  that opens the Conversation tab on that message (`focusMessage` on the tab
  context; every bubble carries `id="message-<id>"`).
- **Show a file in the conversation** (2026-12-13, openspec
  `file-origin-jump`, web only, no migration). Every file on the documents
  card has a third icon, "הצגה בשיחה" (`FileActions` in `DocumentsCard.tsx`,
  shown when the file has a `message_id`, also in read-only mode). It calls
  `focusFile` on the tab context; `Timeline` receives `focusedFileId`, asks the
  pure `fileOriginTargets` (`web/src/components/fileOrigin.ts`,
  tests/fileOrigin.test.ts) for the places to try, and lands on the first one
  the list shows: the file's own chip (`data-file-id` on every chip — on the
  client's message for a sent file, on the agent's delivery message for a
  downloaded file, under the `validate_file_split` row for a child), then the
  chip of the file a child was cut out of, then the message bubble. A child's
  request waits for the admin trace while the code-steps rows are due, so an
  admin lands on the split row and every other viewer on the original file.
  The chip glows for 2 seconds and the scroll hold (`focusHoldRef`, a CSS
  selector) keeps it centred. The card's status tab is kept per client
  (`lastStatusTab`) so the way back reopens the same tab.
- **Vehicle declaration** (2026-10-18, openspec `vehicle-license-optional`,
  capability `vehicle-declaration`, migration 066). One item per vehicle,
  paper `vehicle_declaration` ("הצהרת הלקוח על הרכב"), replaces the licence or
  the receipt the client cannot send: the planner adds it once (`add_instance`),
  retires the missing paper's item on the client's words, and records the
  facts the client wrote with the tool `state_vehicle` (make, model,
  production year, plate, cost + currency — any subset, '' / 0 = not stated;
  no fact at all is allowed when the client says they know nothing more).
  `validateStatedVehicles` (`decisionSchema.ts`) reports
  `stated_vehicle_item_allows` (a pending OR stated `vehicle_declaration`
  item, or a new instance of that paper) and `stated_vehicle_facts_in_quote`
  (`vehicleDeclaration.ts` · `vehicleFactMissingFromQuote`: year and plate as
  digits, the cost through `amountAppearsIn`, make/model as text); `state_cost`
  now refuses a vehicle item. `applyVehicleDeclarations` (step
  `state_vehicle`, audit `document.stated`) merges the statement
  into the row's evidence — `{source:'chat_vehicle', statements:[{message_id,
  quote}], facts}` (`mergeVehicleEvidence`: a newer fact replaces an older
  one, every quote is kept) — through `clientDocuments.markStatedVehicle`
  (pending or stated → stated). The documents section shows
  `הוצהר בצ'אט (N הודעות): תוצר: … · דגם: לא ידוע · …` (`statedVehicleLine`);
  the card lists the facts and one clickable note per statement; the step
  summary row is `vehicle_declarations`. `vehicleEvidenceOf` also reads a
  pre-066 `source:'chat'` cost on a vehicle-declaration row.
- **Goal-driven real-estate clarification** (2026-10-10, openspec
  `real-estate-goal-driven-clarification`, no migration). The catalog
  description and the planner's real-estate case state the goal first — proof
  of ownership and of the purchase cost (ownership only for inheritance /
  gift) — and present the per-route papers as the ways to reach it, not as
  steps; the route question ("second hand or from a builder?") is asked only
  when no approved paper settles it and the answer still decides which paper
  to ask for. `real_estate` declares typed extraction fields
  (`property_address`, `purchase_price`, `price_currency`, `purchase_year`,
  `seller_kind` ∈ private | builder; all optional — a tabu extract prints no
  price and no seller). `provenFacts.ts` · `provenFactsOf` reads an APPROVED
  row's stored extraction (owners from `parties`, the typed fields) into the
  "הוכח במסמך שאושר" line that `buildDocumentsSection` appends to the row and
  `promptResultsAwaitingDelivery` appends to the APPROVED verdict; the prompt
  says a proven fact is never asked (private seller = second hand, builder =
  from a builder, a proven cost closes the property). `proven_by_file_id` on
  `added_instances` / `retired_documents` lets an approved contract stand in
  for a client quote for exactly the change its seller kind implies (private
  → retire `payments_appendix` / `builder_payments_report`; builder → add
  `payments_appendix`), checked by `validateProvenByFile` against
  `approvedPropertyFilesOf` (keyed by the record's `file_id`); everything else
  is rejected by name. The evidence then is
  `{source:'approved_file', file_id, document_id, fact}` (`ResolutionEvidence`,
  the audit detail, the tool-call step rows as `quote` + `provenByFileId`, the
  Documents card note). Rows approved before the fields existed show the
  owners only. Evals: `ext_19`–`ext_22`, `dec_22`–`dec_23`.
- **Files that belong to no agreed item** (2026-09-19, openspec
  `unlisted-files`, no migration). Owner rule: the document list is an
  agreement with the client; a received file never changes it. Four pieces:
  1. *Candidates* — `classifyAndStore` offers the classifier only
     `classifierCandidates(rows)` (`analyzeFileRules.ts`): rows that are not
     `unresolved` / `not_required` / `retired`. A file of a type never discussed
     therefore ends as "matches no required document".
  2. *Company check in code* — for the institution-bound types
     (`institutionBound` in `catalog.ts`: bank_balance, securities_portfolio,
     pension_provident, study_fund, life_insurance_savings, mortgage_balance)
     the classifier also answers `issuer_name`; `institutions.ts`
     (`identifyInstitution`, whole-word aliases, Hebrew prefix letters, longer
     alias wins, two companies in one text = ambiguous) maps the issuer and the
     row's name to a key of `institutionsTable.ts`. One rule,
     `tieAllowedByCompany`, serves the gate and the planner: same company →
     kept; two identified, different companies → never; the row names no
     company the table knows (questionnaire rows are often named after a
     person, "קרן השתלמות ניב") → kept on the type agreement alone (change
     `accept-match-without-item-company`, 2026-09-22); the file's company not
     identified → only on the client's quoted words, which the gate never has.
     `validate_classification` reports check `issuer_matches_item` (a kept
     no-company row shows as passed with expected "not identified"); a drop
     reason is stored as `analysis.match_dropped` and shown to the planner.
     A person-named row that collects files from several companies is split
     by company at tie time (item 5 below), so the list ends with one row per
     company. The table is a snapshot of the public registers
     (`INSTITUTIONS_AS_OF`, sources and every entry's origin in
     `docs/institutions-register.md`) — refresh it by editing the table, never
     from memory. One key per brand, not per legal entity.
  3. *Items only on the client's quoted words* — `decisionSchema.ts`: every
     `required` resolution and every `added_instances` entry needs `evidence`
     (stored inbound message id + verbatim quote); a file-only message has no
     text to quote, the questionnaire / file names / analysis text are never
     evidence. The quote is stored in `resolution_evidence` of every created row
     and shown in the `set_required` / `add_instance` step. The prompt
     tells the planner to mention a relevant unmatched file and ask, and not to
     ask again after a "no".
  4. *Same-cycle attach* — each new instance carries `file_ids`; after the rows
     are created `assignFilesToNewRows` (`fileTies.ts`) lets a row take a named
     file only when it is the client's, not a split parent, verified legible,
     unattached, of the row's type, not taken twice, the row is `pending`, and
     the company check allows it. Accepted pairs join the cycle's pairs and
     collected ids, so the normal path links, verifies and runs one follow-up
     cycle (the answer was a `collect`, so it carried no message). This lifts the old limit "a row created in a
     cycle cannot be collected in that cycle" for this case only.
  5. *Per-company split* (2026-09-22, change `name-matched-files-by-company`,
     no migration). The one code-made exception to rule 3: when the cycle's
     allowed pairs tie files of recognised companies to a row of an
     institution-bound type that names no company, `planCompanySplit`
     (`companySplit.ts`, pure) renames the row after the first company (by
     pair order) and plans one sibling per further company, each "<row name>
     — <nameHe>"; files of one company share a row, a file of an unrecognised
     company stays on the head. A row whose name names several companies
     (`institutionsNamedIn`: the fund's own and an employer that is one too)
     keeps its name when a tied file is of one of them, and that file stays
     on it (2026-12-03, change `repair-newer-unchecked-file`; migration 088
     removed the repeated endings the old code had stored). `clientDocuments.splitByCompany` applies it in
     one transaction (head `name` only, siblings copy `type_key` and
     `description`, born `pending` with `resolution_evidence = {source:'file',
     file_id, issuer}`); a head no longer pending/claimed/collected is skipped
     whole and its files fall back to it. `plan.ts` runs this before the
     collect decision (never in the after-verification follow-up), redirects
     the pairs, adds the created ids to `pendingIds` and — when the model
     proposed the head collected — to the proposed set, so each row is
     collected on its own tied file and verified against it (an item the split
     touched takes this cycle's pair as its verification file, not a strong
     match from the pre-link `files` snapshot). Created rows are audited as
     `document.instances_added` with `reason: 'company_split'`; the
     `tie_file` step of the file that caused it carries `renamedFrom` / `renamedTo` / `created`,
     shown in the step modal as "old → new" and "row ← file". Consequence,
     accepted by the owner: after the split every row names a company, so a
     later file of a fourth company matches none of them and the agent asks
     the client as for any unmatched file. Companion rule in
     `fileEvidence.ts`: `fileMatchesDocument` also requires the file to be
     unfiled or filed under that same row, so a sibling's file (whose stored
     `matched_document_id` still names the head) is no longer evidence for the
     head in later cycles.
  6. *Per-employer split* (2026-09-23, change `name-items-by-employer`, no
     migration). Second stage of the same `planCompanySplit`, for
     employer-bound rows only, run whether or not stage 1 renamed the row (a
     row that already names its company, such as "… — ניב — מיטב", is divided
     too): within each resulting row (the head and every stage-1 sibling) the
     files are grouped by `cleanEmployer(analysis.employer_name)`; the first
     employer whose text the row's name does not already contain renames the
     row (or extends the sibling's planned name) to "<name> — <employer>", each
     further employer gets one more sibling built on `employerBaseName` (the
     name without a trailing employer part that follows the company part, so
     a row "… — מיטב — פרייסמנס" spawns "… — מיטב — טבע", not a double
     suffix); a file with no printed employer stays where it is, so does a
     file whose employer the row already names. Created rows carry
     `employer` (`CompanySplitCreated`), their evidence
     `{source:'file', file_id, issuer, employer}` and the audit `reason:
     'employer_split'`; the `tie_file` step's `created[]`
     carries `employer` and the step modal shows "row ← file (employer)".
     `plan.ts` writes through `splitByCompany` every touched row, also one
     with no rename (its unchanged name is the live-status check). Owner
     decision (2026-09-23): the employer is a classifier field, not a typed
     extraction field — extraction runs after collection, too late for the
     label and the split.
  The same company check guards planner pairs (`filterPairsByCompany`): two
  identified, different companies are always refused; a file of an
  unidentified company needs `matched_files[].evidence` (the client's quoted
  words); a row that names no company takes the file when the analysed
  `document_type` equals the row's type (else `type_differs`). A refused tie
  never turns the row `claimed`; a refusal is the outcome of its `tie_file` step
  (`refused`). Known limit: `gemini-2.5-flash` sometimes files a confirmed
  extra fund under the wrong open type (eval `dec_13`); code then refuses the
  attach (`type_differs`).
- **State what the file shows, ask only to confirm** (2026-09-20, openspec
  `unlisted-files`, change `confirm-file-findings`, no migration). Owner rule:
  the agent never asks the client for a fact a file already shows ("how many
  policies, in whose name?"); it says what it read and asks for a yes. For the
  institution-bound types the classifier also answers `holdings` — one entry
  per account / fund / policy the file shows: `product`, `holder_name` (null =
  no readable name, never guessed from the file name or the list),
  `account_number` — plus `holdings_partial`. `validate_classification` keeps
  the list only for an institution-bound `document_type` and cuts it to
  `MAX_HOLDINGS`; it adds no check and never touches the verdict. The list is
  descriptive: it ties nothing, creates nothing, and is not evidence.
  `formatHoldings` (`prompt.ts`) prints it on the file's analysis line with our
  own count, sanitized texts, "hidden in the file" for a null holder and only
  the last 4 characters of the number (the full number stays in
  `client_files.analysis`). The prompt rule ("קובץ שאינו שייך לרשימה"):
  state company / kind / count / holders and ask to confirm; an open question
  only for a fact the line does not show, saying that it is missing (a hidden
  holder must be said and asked); many files of one turn = one grouped
  statement and one confirmation request; a short "yes, all correct" is the
  client's own words, so all confirmed items are created in that cycle, each
  with its waiting file in `file_ids`. Analyses stored before the change have
  no list and are shown as before. Known limit: one file that shows several
  policies can still be attached to one item only. Evals: `cls_12`–`cls_14`,
  `dec_15`–`dec_18`.
- **Employer on a fund report** (2026-09-23, openspec `unlisted-files` +
  `file-splitting`, change `name-items-by-employer`, no migration). A study
  fund or pension fund is opened per employer, so one client often holds
  several funds at one company, each with its own report, while the tax
  certificate page lists every account — `holdings` cannot tell the reports
  apart, the employer can. For the two *employer-bound* catalog types
  (`employerBound: true` on `study_fund` and `pension_provident`,
  `isEmployerBound`) the classifier also answers `employer_name` — the
  "שם המעסיק" line as printed, null when none is printed or the file shows
  funds of several employers; `validate_classification` nulls it for every
  other type and adds no check. It is the one word a name may carry from the
  file: every use goes through `cleanEmployer` (`splitChildNames.ts` —
  unprintables out, spaces collapsed, our " — " separator replaced, ≤
  `MAX_EMPLOYER` = 60 characters or dropped, at least one letter), and
  `employerSuffixedName` appends it after the company: a matched child of an
  employer-bound row becomes "<row name> — <company> — <employer>", an
  unmatched one "קרן השתלמות — מיטב — פרייסמנס בע"מ" (each part optional).
  `formatEmployer` (`prompt.ts`) prints `employer: <cleaned>` on the file's
  analysis line for those types only, and the planner prompt says the
  platform divides such a row per employer in code (no question, no
  instances). Older analyses have no employer and are shown as before.
- **Reply after verification** (openspec `verification-reply`;
  `decisionSchema.ts`, `verifyBatchRules.ts`, `verifyDocument.ts` →
  `verifyBatch`): the planner's `decision` has three values. `collect` is
  mandatory whenever the answer ties a file to a row (`collected_document_ids`,
  `matched_files`, or an instance's `file_ids` — `answerTiesFiles`) or claims a
  document, and a `collect` answer carries **no message**: every message
  field, `send_at` and `document_fetch_action` must be
  null (the gate rejects a `collect` with a message and a `follow_up` with
  ties, then asks for one correction; change `no-draft-when-collecting`,
  2026-09-23 — before it the collecting cycle wrote a full message that was
  thrown away). `plan.ts` branches on the value: it records the `conclude`
  step (decision `collect`, the pairs being verified, "reply withheld" —
  `withhold_reply` on older trails), applies the
  message-independent state changes, verifies every just-collected document
  inline (one after the other, under the caller's client lock and inside the
  same `setFutureMessage` drafting attempt, so a restart cannot lose the reply;
  a throwing verification is logged and skipped), records ONE
  `planner.rerun_after_verification` step listing each document with its
  outcome (approved / reopened / stalled / skipped / error), and calls
  `planFollowUp` once more with the `afterVerification` hint (`PlanHints` on
  `AgentContext`) — also when the batch is empty because the code refused
  every tie or every collected document was claimed without a file. That
  follow-up cycle writes the single reply with every verdict in view; its
  tool set is the same fixed list as any other run (`DECISION_TOOLS`) and its ties are ignored, so it cannot verify
  again — no loop. Message-bound actions (the fetch action —
  `client_agreed` assumes this cycle's message is the intro) are absent from
  the collecting answer; the follow-up decides them. `verifyCollectedDocument`
  only returns its outcome and never re-plans. Batches started outside a
  planning cycle (fetch delivery, `documentFetch/deliver.ts`) use
  `verifyBatchAndReplan`: verify the batch, then one locked re-plan with the
  hint. Every planner run is told which verification results the client has
  not heard yet (openspec `verification-reply`, "A file check result stays in
  the input until a message is delivered"): the **FILE CONTENT VERIFICATION
  RESULTS** prompt block (`buildVerificationResultsSection`, a trusted
  `PLATFORM_SECTIONS` entry, placed before the new messages; named
  VERIFICATION RESULTS before 2026-12-12). Its lines are read from the stored
  record of each document (`client_documents.verification`: `file_id`,
  `verified_at`, `passed`, `stalled`, `reasons`), not from the run:
  `verifyBatchRules.ts` · `resultsAwaitingDelivery` lists every record written
  after the agent's last delivered message (`lastDeliveredOutboundAt`: the
  latest `sent_at` of an outbound row), oldest first, at most 10, and
  `promptResultsAwaitingDelivery` adds the names, the reasons and the proven
  facts. So a file the planner tied in an earlier run and a fetched file are
  listed alike, in every run, until a message is delivered; a reply that was
  replaced, held or not yet sent removes nothing. From
  `PlanHints.verificationResults` the block takes only the outcomes that leave
  no record (`skipped`, `error`), in the run that follows the batch. A tie of
  the current run is answered in its result text only; the block is built once,
  at the start of the run. One line per document with the checked file and
  `APPROVED` / `REJECTED: <reasons>` / `HANDED TO THE OFFICE` /
  `NOT VERIFIED YET`; with the `afterVerification` hint set and nothing to list
  the block instead says that no file of this turn was verified and that the
  answer may not collect. The planner no longer reads its own undelivered
  replies: the UNSENT DRAFTS block is removed (same change), and the section
  `message_thread` of the system instructions says that the thread shows
  delivered messages only. Without it the model only saw
  the row note "קובץ קודם נפסל באימות" and described just-rejected files as
  "received, being checked" (live test 2026-09-19). the prompt template (`prompt/`) keys its
  report-the-verdict rule on this block, not on "the last message is yours".
- **Spend cap** (`llm/budget.ts`, admin Settings → "תקרת הוצאה למודלים",
  `GET/PUT /api/admin/llm-budget`): two daily USD ceilings in `app_settings`
  (`llm_budget_daily_usd` platform-wide, `llm_budget_daily_instance_usd` per
  agent instance) judged against today's priced `llm_calls` rows (cached per
  process for a minute, incremented in-process per call). Reached →
  `generateWithRetry` refuses the call before sending it, audits
  `llm.budget_exceeded` (critical → admin alert) and throws
  `LlmBudgetExceededError`. 0 = unlimited. Harness calls (file sink) are
  exempt and carry their own `EVALS_MAX_SPEND_USD`.
- **System/user split on every stage**: builders put instructions + trusted
  context in `systemInstruction` and only the client's fenced/sanitized data
  (or the file bytes + filename) in the user turn (`formIntakeCall.ts`,
  `injectionScreen.ts`, `analyzeFile.ts`, `extractionCall.ts`).
- **Evals harness** (`evals/`, `npm run evals`, skills `run-evals` /
  `add-eval-case` / `add-llm-stage`): 55 code-judged cases over the five
  stages, a model matrix, `latest.json` + a self-contained `report.html`,
  synthetic PDFs (`evals/make-files.ts`), its own spend cap
  `EVALS_MAX_SPEND_USD`. Sends the app's exact requests via the builders
  with a per-call model override and the file log sink.
- **Admin agent type screen** (openspec `admin-agent-type-page`): a row of
  `#/agents` opens `#/agents/:agentType` (`AdminAgentType.tsx`,
  `GET /api/admin/agent-types/:agentType`, `shared/agentTypeDescription.ts` ·
  `describeAgentType`). Read-only: the planner's system instructions block
  by block (`prompt.ts` · `systemPromptBlocks`), the input sections in order
  (`prompt.ts` · `PLANNER_INPUT_LAYOUT`), the tools, the intake questions and
  the document types of the type; it also lists the variables
  (`PROMPT_PLACEHOLDER_MEANINGS`) and marks where the cache marks sit
  (`PLANNER_CACHE_BOUNDARY_GROUPS`). The notes of the layout are Hebrew: the
  screen shows them as they are. `buildSystemPrompt` joins the same blocks
  and `buildPrompt` orders its sections from the same layout, so the screen
  cannot drift; `tests/plannerInputLayout.test.ts` pins the whole request of
  both types. A new agent type with a collector profile gets the screen with
  no extra code. To add or move an input section: build it in `buildPrompt`
  and add or move its entry in `PLANNER_INPUT_LAYOUT`.
- **Tools tab of the agent type screen** (openspec
  `admin-agent-type-page`, "The screen has a tools tab"):
  `#/agents/:agentType/tools` (`AgentTypeTools.tsx`,
  `GET /api/admin/agent-types/:agentType/tools`,
  `shared/agentTypeTools.ts` · `describeAgentTypeTools`). One card per
  tool of the planner (`profile.tools`), in the order the request carries
  them: one Hebrew line on what the tool does, the description and the
  parameters as the model receives them, the code checks of the tool
  (the planner checks of `describeAgentTypeChecks` that name it, each a
  link to its card on the code checks tab) and the places of the
  instructions that name it (a section of the system instructions or a
  fixed input text that writes the name between backticks, each a link to
  the prompt tab). The Hebrew line is the required field `doesHe` of the
  tool definition (`DecisionTool`, in `decisionTools.ts` and
  `annualReport/tools/*.ts`): a new tool without it does not compile. No
  request carries it (`toolJsonSchemas` reads the name, the description
  and the parameters only), and `tests/agentTypeTools.test.ts` pins the
  tools of both agent types as they are sent with a hash: when a tool is
  changed on purpose, replace the hash in the same commit. Every card has
  an address, `#/agents/:agentType/tools/:toolName` (`routePaths.ts` ·
  `toolHash`); a tool on a code check card and a tool card of the prompt
  tab link to it. Read-only.
- **Documents tab of the agent type screen** (openspec
  `admin-agent-type-page`, "The screen has a documents tab"):
  `#/agents/:agentType/documents` (`AgentTypeDocuments.tsx`,
  `GET /api/admin/agent-types/:agentType/documents`,
  `shared/agentTypeDocuments.ts` · `describeAgentTypeDocuments`). One card
  per type of the agent type's catalog, then one card for the shared
  instructions (`documentTypes/generic.ts`). A card shows the catalog texts
  of the type (item name, description, recognition guidance, papers), the
  full unfilled system prompt of its `file_content_extraction` call
  (`documentTypes/<type>.ts` · `prompt`) and its own fields. A type with no
  module (every annual report type) links to the shared card instead. Every
  card has an address, `#/agents/:agentType/documents/:typeKey`
  (`routePaths.ts` · `documentHash`). The meanings of the prompt
  placeholders are `EXTRACTION_PLACEHOLDER_MEANINGS`
  (`documentTypes/types.ts`); `tests/agentTypeDocuments.test.ts` fails when
  a module prompt holds a placeholder with no meaning. Under every catalog
  text (item name, description, recognition guidance, papers) the card
  names who reads it (`readers` of the answer): the stages whose variable
  is built from that text (`catalogTextReaders` in
  `shared/stageVariables.ts`, read from the same `reads` lists the
  functions tab shows), the planner input sections and the code steps
  (`OTHER_CATALOG_READERS`), and a note when the file check instructions
  of the type hold a fixed copy of the text (`fixedCopy`, decided from the
  instructions themselves). Read-only.
- **Stages tab of the agent type screen** (openspec
  `admin-agent-type-page`, "The screen has a stages tab"):
  `#/agents/:agentType/stages` (`AgentTypeStages.tsx`,
  `GET /api/admin/agent-types/:agentType/stages`,
  `shared/agentTypeStages.ts` · `describeAgentTypeStages`). One card per LLM
  stage the agent type runs (`llmStagesOfAgentType`), in the order of
  `STAGES` (`llm/llmStages.ts`). A card shows when the stage runs, its code
  check, the model and backup model of this agent type, the full unfilled
  instructions, their variables, the build of the user message and the
  answer form. Every variable is its own small card: its meaning, where
  its value comes from (`origin`), the function that builds it as a link
  to the functions tab (`fn`), and an example value that opens on a click
  (`texts[].examples`, built by the real function for a new client of the
  agent type and the last tax year that ended). The `planner` card links
  to the prompt tab (`shownOn` of the stage entry), which already shows
  its instructions whole. The `file_content_extraction` card has one text
  per document type of the catalog and the shared instructions last
  (`textChoice: 'documentType'`): a picker chooses the type, and the card
  shows its instructions, its variables with the examples of that type,
  and its own answer form. The Hebrew
  of a stage (`nameHe`, `noteHe`, `runsWhenHe`, `titleHe` of a text) and the
  meanings of the variables (`STAGE_PLACEHOLDER_MEANINGS`) live in
  `llm/llmStages.ts`, beside the stage entry. A text that differs per agent
  type comes from the function the call site itself calls: the
  `file_classification` text is `analyzeFile.ts` · `analysisPromptFor(profile)`
  (`TEXT_OF_AGENT_TYPE` in `agentTypeStages.ts`).
  `tests/agentTypeStages.test.ts` fails when a text of the tab is not the
  text the call sends, or when a variable has no meaning or no source.
  Every card has an address, `#/agents/:agentType/stages/:stageKey`
  (`routePaths.ts` · `stageHash`). The global `#/llm-stages` screen is
  unchanged. Read-only.
- **Functions tab of the agent type screen, and the variable sources**
  (openspec `admin-agent-type-page`, "The screen has a functions tab"):
  `#/agents/:agentType/functions` (`AgentTypeFunctions.tsx`,
  `GET /api/admin/agent-types/:agentType/functions`,
  `shared/agentTypeFunctions.ts` · `describeAgentTypeFunctions`). One card
  per function that builds the value of a variable of a stage's
  instructions, for the stages the agent type runs (the planner is not
  part of it yet): who uses it, what it reads, an example value and its
  code. Every such function is one file of a `promptValues` folder, and
  the file name is the function name:
  `src/agents/shared/promptValues/makeFenceToken.ts`, and in
  `src/agents/declarationOfCapital/promptValues/` `catalogLines.ts`,
  `classificationDocumentLines.ts`, `documentTypesBlock.ts`,
  `institutionBoundTypeKeys.ts`, `employerBoundTypeKeys.ts`,
  `expectedDescription.ts` and `paperContext.ts`. The request builders
  call these functions, and the tab shows the file as it is written
  (`shared/promptFile.ts` · `loadValueSource`; the build copies the `.ts`
  files of every `promptValues` folder into `dist/src`,
  `scripts/copyPromptAssets.mjs`). The list that ties a variable to its
  function is `STAGE_VARIABLES` in `shared/stageVariables.ts`: per
  variable a Hebrew source line, and for a built value the function, its
  Hebrew note, what it reads (`reads`) and how to build its example. The
  stages tab, the functions tab and the readers lines of the documents
  tab all read this one list. `tests/stageVariables.test.ts` fails when a
  shown variable has no entry, when an example leaves a `{{name}}` in its
  text, or when a `reads` list does not match what the function returns.
  To add a variable to a stage's instructions: add its meaning
  (`STAGE_PLACEHOLDER_MEANINGS`) and its entry in `STAGE_VARIABLES`; when
  code builds the value, put that code in its own `promptValues` file and
  call it from the request builder. Every card has an address,
  `#/agents/:agentType/functions/:functionName` (`routePaths.ts` ·
  `functionHash`). Read-only.
- **Models per agent type** (openspec `agent-type-model-settings`,
  migration 097): each agent type has its own model and backup model per LLM
  stage and its own Anthropic cache lifetime. The screen
  `#/agents/:agentType` has the tabs "prompt", "variables", "documents",
  "stages", "functions", "models" and, for a type with question forms, "forms". The models tab is
  `#/agents/:agentType/models` (`AgentTypeModels.tsx`,
  `GET/PUT /api/admin/agent-types/:agentType/models…`). The settings screen
  has no model section. Storage: `app_settings` keys
  `llm_model:<agentType>:<stage>`, `llm_backup_model:<agentType>:<stage>`,
  `anthropic_cache_ttl:<agentType>`. Lookup for one call
  (`llm/llmCall.ts` · `runLlmCall`): the agent type comes from the call's
  instance (`llm/modelSettings.ts` · `agentTypeOfInstance`), then the type's
  model for the stage, else the platform-wide model (`gemini_model`), else
  the server default. A call with no instance and no pinned model runs on the
  platform default and logs a warning. The stages of a type:
  `shared/collectorProfile.ts` · `llmStagesOfAgentType` (no questionnaire
  mapping when the intake is questions). A new agent type starts with no saved
  models: add it to a migration like 097 or pick its models on the tab.
- **Admin observability**: `#/llm-stages` (`GET /api/admin/llm-stages`,
  `llm/llmStages.ts` — every stage from the call sites' own constants, a
  unit test fails on an undocumented purpose) and the admin conversation
  viewer now interleaves messages, LLM calls and code steps (gates, the
  planner's tool-call steps, `send_closing`) into one timeline (`GET /api/admin/clients/:id/conversation`
  returns `calls` + `steps`). The same trace is available inside the
  accountant workspace's conversation tab, but only to an admin who is
  impersonating: `ViewerProvider` (`web/src/agents/ApiContext.tsx`) carries
  `isAdmin`, `Timeline` shows the view picker of the trace and fetches the
  admin endpoint, which `requireAdmin` gates on
  the REAL user — an accountant's session never gets the data, and the monday
  embed has no provider so the picker never renders there.
  The **view picker** (openspec `conversation-trace`, 2026-12-31;
  `TraceViewPicker.tsx`, rules in `traceView.ts`, unit-tested in
  `tests/traceView.test.ts`) is one dropdown that replaced the three
  checkboxes "קריאות LLM", "קריאות מתכנן" and "שלבי קוד". Its four options
  are levels, each adding rows to the one before it: "ללא" (`none`),
  "קריאות מתכנן" (`planner`: the planner call rows), "כל קריאות ה-LLM"
  (`calls`: every call row), "שלבי קוד" (`steps`: every call row and every
  code step row). An option is offered only with the permission of the rows
  it adds (`see.llm_calls`, `see.code_steps`); a viewer with the code steps
  alone gets step rows only. The choice is stored in
  `fm.conversationTrace.view`; a browser with no choice starts from its three
  old checkbox keys. The "עלויות" checkbox (`fm.conversationTrace.costs`)
  is separate and always shown beside the picker for a viewer who holds
  `see.llm_calls`. Where the text below says "the LLM calls toggle is on"
  read: the picker is on `calls` or `steps`; "the code steps toggle is on":
  the picker is on `steps`. In the sample of the app the options are drawn
  side by side, each the part of its permission.
  The picker's choice feeds `mergeTrace`
  (`web/src/components/timelineRows.ts`, unit-tested in
  `tests/timelineRows.test.ts`). The endpoint flags every unsent outbound
  row other than the live job's draft as `discarded` (a re-plan — admin
  regenerate, a reply before the send, a resume redraft — keeps the row and
  only drops its job), and flags its send step (`send_whatsapp_text` /
  `send_whatsapp_template`, `send_reply` on older trails) and the
  `planner` call that wrote it. With the LLM calls toggle off none
  of these show; with it on (openspec `conversation-trace`, "Discarded drafts
  are shown with the LLM calls") each discarded draft is a greyed
  `DiscardedDraftRow` bubble at its `createdAt` with a "טיוטה שנזנחה" badge
  and no controls, its call shows like any call, and its step shows when the
  code steps toggle is on as well. Discarded drafts never enter
  `visibleMessages`, so the message count and the "no messages" notice ignore
  them; the channel filter applies to them like to messages.
- **File blocks** (openspec `conversation-file-blocks`, 2026-12-23): the
  trace rows always show in their blocks (the checkbox that turned the
  blocks off was removed on 2026-12-31, and the flat list of trace rows
  with it; this holds for every kind of block, see the next item).
  `Timeline` runs
  the output of `mergeTrace` through `groupByFile`
  (`web/src/components/fileBlocks.ts`, unit-tested in
  `tests/fileBlocks.test.ts`): every trace row of one received file moves
  into that file's block (`FileBlockRow`), which takes the place of the
  file's earliest row; a part cut out of a file has its own block inside the
  original's block (indigo solid card for an original, teal dashed card for
  a part). The rule is strict: **a row joins a block only by a recorded
  file** — a call's `clientFileId`, a step's `document_file` target, or the
  `detail.fileId` of a list-item step (`stepFileIdOf` in `stepLink.ts`,
  mirror of `src/api/stepFile.ts`). Nothing is guessed from the time of a
  row, so a row that recorded no file stays in the main list. Two links are
  recorded for this: the file screen call logs its file
  (`screenCallLog` in `injectionScreen.ts`), and the adapter steps of a
  per-file call (`translate_request`, `restore_answer`, `fallback_model`,
  `api_key_switch`) take the file as their target (`traceStepTargetOf` in
  `wireRequest.ts`). Rows recorded before that have no link and stay
  outside the blocks. Side effect: the document cost tab counts a file
  screen call as file-reading cost (it sums the calls with a
  `client_file_id`). Closed blocks are view state of `Timeline`; a
  "show in conversation" jump opens the blocks around its target first
  (`enclosingFileIds`).
- **Message blocks, run blocks, adapter steps under their call** (openspec
  `conversation-step-blocks`, 2026-12-24): the
  rows that are not about a file are grouped too, always. `Timeline` runs
  `mergeTrace` → `holdAdapterSteps` → `groupByFile` →
  `groupByMessageAndRun` (`web/src/components/stepBlocks.ts`, unit-tested in
  `tests/stepBlocks.test.ts`), for every option of the view picker: with
  the planner calls alone, each `planner` call row sits in the block of its run.
  - A **message block** (`MessageBlockRow`, blue-grey card, "עיבוד ההודעה")
    sits directly under the bubble of a client message and holds the rows
    of that message's screen: `injection_detection_regex`, the
    `injection_detection_llm` call, `validate_injection_scan`,
    `injection.cycle_suppressed`, `file.ingest_failed`.
  - A **run block** (`RunBlockRow`, purple card, "ריצת מתכנן") holds every
    row of one planner run: the `planner` call, `validate_tool_calls` as the
    first row of every turn, `validate_message` as the last row of a turn
    when it lists a check that no other row of the turn shows (`ending`,
    `message_judge`; `timelineRows.ts` · `showsTurnSummary`), the
    `message_judge` call and the `validate_message_judge` step of a
    turn that wrote a message (the call row carries its turn in
    `llm_calls.plan_turn`, migration 114), the tool-call steps, the state changes the run wrote, `conclude`,
    and a discarded draft of the run. Its top line shows the `reason` of the
    run's `conclude` step; a line "תור N" names each turn when the run took
    more than one.
  - The **adapter steps** of a call (`translate_request`, `restore_answer`,
    `fallback_model`, `api_key_switch`) are not rows: the call's row shows a
    control with their count, and a click shows them under the call. When
    the call rows are not shown (a viewer with the code steps alone) they are
    rows of the block their call belongs to.
  The rule is the same as for file blocks: **a row joins a block only by an
  id it recorded**, never by its time. Three links are recorded for this
  (migration 113): `llm_calls.message_id` (the screen call of a client
  message, set by `screenCallLog`); `audit_events.plan_run_id` (every code
  step written while a planner run executes: `setFutureMessage` opens
  `runInPlanRun` around `planNextAction`, and `recordAudit` reads
  `currentPlanRunId()`, `src/audit/planRunScope.ts`); and
  `audit_events.llm_call_id` (the adapter steps: the call path makes the id
  of the call's row before the call is sent, `withCallId` in `generate.ts`,
  and `traceStepLinksOf` in `wireRequest.ts` writes it on the steps; a
  `fallback_model` step names the backup's call). `llm_calls.plan_run_id`
  keeps its meaning, planner calls only, so the cost screens do not move.
  Where a row sits, in order: a tool-call step (`detail.tool`) that recorded
  a run → its run block; else a row with a file → the file block; else a
  row with a client message → the message block; else a row with a run →
  the run block; else the main list. So `tie_file` of a new run is in the
  run block, and the file reading it caused stays in the file block. Rows
  recorded before migration 113 keep what they recorded: the old screen
  steps of a message still join its block (they always recorded the
  message as target), an old `planner` call sits alone in its run block,
  and every other old row stays in the main list.
- **Apply phase** (openspec `conversation-trace`, 2026-11-11): after the
  gate accepts the answer, `plan.ts` executes the tool calls in a fixed
  order and records ONE step per accepted call, named after the tool
  (`set_required`, `add_instance`, `retire_document`, `state_cost`,
  `state_vehicle`, `tie_file`, `mark_collected`, `conclude`,
  `send_whatsapp_text` / `send_whatsapp_template`, `document_fetch`;
  `recordToolStep`, builders in `toolStepDetails.ts`). Each detail is flat:
  the call's parameters with every id next to its name, `turn` for a
  continued answer, `applied` / `outcome`, and `reason` = the short outcome
  line the trace row shows ("tied → ביטוח מנהלים ניב — כלל", "claimed: no
  file proves it…", "scheduled 2026-11-08 10:14 (asap)"). A call that changed
  nothing still gets its step with the reason. Beside these facts every tool
  step holds two things the step modal shows in parts of their own (openspec
  `conversation-trace`; `web/src/components/toolStepView.ts`): `args` = the
  parameters of the call exactly as the model sent them (`sentParameters`),
  and on a refused call `refusedBy` = the id of the code check that wrote
  the refusal. The id comes from `shared/checkFailure.ts`: every planner
  check file returns its failure through `failed('<its id>', text)`, which
  notes which check wrote the text, and `recordToolStep` asks
  `checkOfRefusal(refusal)`. The Hebrew name and line of the check are added
  when a step is served (`shared/refusedCheck.ts`, `toAdminStep`), so the
  step stores the id only. `result` is the text the model received back.
  A refusal text is written for the model (openspec `code-gates`, "A refusal
  text of the planner stage uses only names the model was given"): it names
  the tools by the names the client's agent type offers them under
  (`offeredName`), the parameters by their names in the tool definition, and
  never a field of the old answer form the engine still assembles the calls
  into (`resolved_documents`, `added_instances`, …). When another call fixes
  the refusal the text names that call: a "required" decision with no item is
  told to be sent again with its add calls in the same turn, and an add call
  under a row that is not marked required yet is told to send the decision
  call in the same turn. A refused file attach keeps its code on the step
  (`refusal`) and the model receives `refused: <code> — <sentence>`
  (`TIE_REFUSAL_ADVICE` in `fileTies.ts`, `refusedTieLine`); the files an add
  call named and the code refused are listed the same way in its result.
  Outcomes code adds on top of
  a call stay on that call's step: the per-company split on the `tie_file`
  of the file that caused it (`renamedFrom` / `renamedTo` / `created`), the
  files assigned to a new row on its `add_instance` (written in
  `collectFiles` after `assignFilesToNewRows`), the verification batch on
  `conclude` (decision `collect`), goal completion on `conclude`. The old
  group rows `apply_*`, `send_reply`, `withhold_reply` are no longer written
  (their labels and renderers stay for old trails). `tie_file` /
  `mark_collected` outcomes come from the pure
  `attributeCollectionOutcome` (tests/toolStepDetails.test.ts). The web marks
  a tool step with 🛠️ (`stepGlyph.ts`), checks with 🛡️, code-only and
  legacy rows with ⚙️.
