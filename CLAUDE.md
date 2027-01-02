# fiscalMindAgent — repo instructions

## Git workflow

Work happens directly on `master`. When committing:

1. `git pull --rebase origin master` first, and resolve any conflicts.
2. Run `npm run typecheck` before committing.
3. Commit, then `git push origin master`. If the push is rejected,
   `git pull --rebase origin master` and push again.
4. Never commit `.env` — it holds local ports, secrets, and the ngrok domain.
   Document new env vars in `.env.example` instead.

## OpenSpec workflow (required for feature work)

This repo uses OpenSpec (`openspec/`, skills in `.claude/skills/openspec-*`,
commands `/opsx:*`). Any change that adds, removes, or alters user-visible
behavior goes through it — do not start editing code from a plain feature
request.

1. Unclear problem or several options → `/opsx:explore` first (read-only;
   asks before writing anything).
2. Plan → `/opsx:propose <kebab-name>` creates `openspec/changes/<name>/`
   with proposal, delta spec, design, tasks. Stop there; the user reviews.
3. Plan corrections → `/opsx:update`, never by editing code.
4. Implement → `/opsx:apply <name>` only after the user asks. Work
   `tasks.md` top to bottom and tick each box when its behavior is fully
   built. Commit per the Git workflow above as tasks complete.
5. Done → `/opsx:archive <name>`, accept "Sync now" so the delta lands in
   `openspec/specs/`.

Skip OpenSpec only for: bug fixes with no behavior change, refactors,
tooling, docs, dependency bumps, and one-line tweaks. When in doubt, ask
whether the user wants a change proposal.

Always read `openspec/specs/` for the affected capability before planning;
never create a change folder by hand (use `openspec new change`); never
delete an `openspec/changes/` folder — archive it.

## Notion

Before creating or editing any Notion page, read `STYLE.md` (repo root) and
follow it. It holds the user's layout preferences for Notion — first rule:
cards (big title, small inner data) instead of table rows.

When the user makes a style request about a Notion page (layout, wording,
diagrams, text size), also record it as a rule in `STYLE.md` in the same
turn, so the next sessions follow it. Update an existing rule instead of
adding a duplicate.

## Dev stack

The user runs `npm run dev` in their own terminal — never start it (or its
parts) from Claude's shell. Dev ports are driven by the root `.env`
(`PORT`, `GUI_PORT`, `LANDING_PORT`, `*_HOST_PORT`, `NGROK_DOMAIN`,
`COMPOSE_PROJECT_NAME`).

## Step links

When the user pastes a step link (`<site>/#/steps/<id>`), read it with
`npm run step -- "<link>"` — it prints that code step from the local
database. Never fetch the link over HTTP (the site needs a login). The
script reads the local database only; for a step from another host see
"Production problems" below. Pasted "copy details" text (the link, then
JSON) is complete on its own — no lookup needed.

LLM call links (`<site>/#/llm-calls/<id>`) work the same way: read a local
one with `npm run call -- "<link>"` (prints the call: prompt, response,
model, file).

## Client links

When the user pastes a client link (`<site>/#/clients/<clientId>`), it names
one client by its id, and nothing else (openspec `client-links`,
`web/src/components/clientLink.ts`). For an admin who holds `view_as.start`
the page enters the account of the accountant of that client by itself and
shows the conversation (`ClientLinkPage.tsx`). So never open the link in the
user's Chrome and never fetch it over HTTP: opening it starts a view-as
session in every tab of the user, and the start is audited in his name.

To read that client, use the id: on production, "Production problems" route 3
(`/api/admin/clients/<clientId>/conversation`). Which accountant and which
agent the client belongs to:
`fetch('/api/admin/clients/<clientId>/link', {credentials:'include'})`. That
read changes nothing and returns nothing of the client itself; it is behind
`view_as.start`, and it stays a read with no other guard key.

The address of a client inside an account
(`.../#/as/<email>/agents/<instanceId>/clients/<clientId>`) is not a client
link: it holds the email of the accountant, so it never goes into a dashboard
or a data page.

## Comparison links

When the user pastes a comparison link
(`<site>/#/compare/<callId>/<runId>`), it names one saved rerun of the admin
"model testing" tab: one turn of a planner call (`<callId>`) that was sent
again to another model (`<runId>`). Never fetch the link over HTTP and never
open the page itself. Read it through the user's Chrome, as in "Production
problems" route 3, with one request:
`fetch('/api/admin/llm-call-reruns/<runId>', {credentials:'include'})`. The
answer holds `run` (both models, the turn, `response` = the new answer, its
`grade`, `runNumber` of `runsOnModel`), `call` (date, client name, number
of turns), `original` (the original answer of the same turn, in the same
format as `run.response`) and `checks` (the saved rule checks of the two
answers, `original` and `rerun`, each with its own `grade` and
`failedChecks`, each null while it has none — see "Checks links"). What the
model was asked is in `/api/admin/llm-calls/<callId>`.

Every answer is graded on its own: `passed`, `failed` or `waiting`. There
is no "equal / not equal" verdict about the two answers, and no route writes
one. To grade the two answers of a link, follow "One run only" in the
`judge-comparisons` skill.

## Checks links

When the user pastes a checks link (`<site>/#/compare/checks/<model>`, with
or without a check key at the end), or the request line that the checks
screen copies, it names one model of the admin "model testing" tab. The
request is: judge the answers of that model that wait for a judge. Follow
the project skill
`judge-comparisons` (`.claude/skills/judge-comparisons/SKILL.md`): it reads
the waiting answers through the user's Chrome, judges each answer in a fresh
subagent that is given that one answer only, and writes the results with
`PUT /api/admin/llm-call-checks/answer/<callId>/<turn>[?runId=<runId>]`.
Never fetch the link over HTTP, and never judge two answers of one turn in
the same context. The app calls no model for the checks; the session is the
judge.

## Section links

When the user pastes a section link
(`<site>/#/agents/<agentType>/prompt/<sectionId>`), it names one section of
an agent type's system instructions, and the section is one file. Read that
file directly; never fetch the link over HTTP (the site needs a login):

- `<sectionId>` is `scheduling_contract`, `input_safety`, `calendar`,
  `run_context`, `client_identity`, `intake_status` or `collection_deadline`
  → `src/agents/shared/prompt/<sectionId>.md` (the same file for every agent
  type). The last four are not sections of the system instructions: each is
  the text of one block of the input (RUN CONTEXT, CLIENT IDENTITY, INTAKE
  STATUS, COLLECTION DEADLINE), with one `{{variable}}` per value the code
  fills in at call time.
- `reply_contract` and `reminder_calendar` of `annual_report_assistant` are its
  own texts for the `scheduling_contract` and `calendar` blocks, so for this
  type those two are `src/agents/annualReport/prompt/<sectionId>.md`.
- `conversation_input_safety` of `capital_declaration_formless` is its own text
  for the `input_safety` block:
  `src/agents/capitalDeclarationFormless/prompt/conversation_input_safety.md`.
  It is the shared `input_safety.md` without the questionnaire answers, so a
  change of the shared file is made in it too.
- any other `<sectionId>` → `src/agents/<folder>/prompt/<sectionId>.md`, where
  `<folder>` is `declarationOfCapital` for `declaration_of_capital` and
  `annualReport` for `annual_report_assistant`.
- `capital_declaration_formless` → the file
  `src/agents/capitalDeclarationFormless/prompt/<sectionId>.md` when it exists
  there (`FORMLESS_OWN_SECTION_IDS` in that folder's `index.ts`); any other
  section of this type is the capital declaration's own file,
  `src/agents/declarationOfCapital/prompt/<sectionId>.md`, and a change of it
  changes both agent types. A change of a capital declaration section that has
  a formless copy is made in both files. No section of this type may hold the
  word "שאלון": a shared section that needs it gets an own copy first. The same
  holds for every text a model receives for this type (a tool description, a
  value of the input, the instructions of a stage):
  `tests/formlessModelTexts.test.ts` fails for one that names a questionnaire
  (`docs/agents.md`, "A text that names the questionnaire is not shared").

The same id (for example `goal`) exists in several agent types with different
text, so always take the folder from the link. The order of the sections is
the list in `src/agents/<folder>/prompt/index.ts`. Section ids are stable:
do not rename a section file unless the user asks.

## Document type links

When the user pastes a document type link
(`<site>/#/agents/<agentType>/documents/<typeKey>`), it names one document
type of an agent type, as the documents tab of the agent type screen shows
it. Read its files directly; never fetch the link over HTTP (the site needs a
login):

- The instructions of the file check (the system prompt of the
  `file_content_extraction` call) and the type's own fields →
  `src/agents/declarationOfCapital/documentTypes/<typeKey in camelCase>.ts`
  (`mortgage_balance` → `mortgageBalance.ts`).
- Its other texts (item name, description, recognition guidance, papers) →
  the entry with that key in `src/agents/declarationOfCapital/catalog.ts`.
- A key that starts with `ar_` is an annual report type: its entry is in
  `src/agents/annualReport/catalog.ts`, and it has no file of its own in
  `documentTypes/`. Its file check uses the shared instructions.
- `generic` is the shared instructions → `documentTypes/generic.ts`.
- `capital_declaration_formless` has the document types of
  `declaration_of_capital`: the same files, so a change reaches both.

## Stage links

When the user pastes a stage link
(`<site>/#/agents/<agentType>/stages/<stageKey>`), it names one LLM stage of
an agent type, as the stages tab of the agent type screen shows it. Read its
files directly; never fetch the link over HTTP (the site needs a login):

- `injection_detection_llm` → `src/agents/shared/injectionScreen.ts`
  (`SCREEN_PROMPT` for a text, `FILE_SCREEN_PROMPT` for a file). The text
  instructions are one text for every agent type; `{{typed_content}}` (what
  kind of typed content the screen reads) is `screenTypedContentHe` of the
  profile of the agent type, else `DEFAULT_SCREEN_TYPED_CONTENT`
  (`src/agents/shared/screenTypedContent.ts`).
- `questionnaire_schema_mapping` →
  `src/agents/declarationOfCapital/formIntakeCall.ts` (`FORM_INTAKE_PROMPT`).
  Only `declaration_of_capital` runs this stage: the annual report agent and
  the formless capital declaration agent have no form.
- `page_orientation` → `src/agents/declarationOfCapital/pageOrientation.ts`
  (`PAGE_ORIENTATION_PROMPT`). It runs only for a PDF that holds no font (a
  scan); the turn of the pages is code (`uprightFileCore.ts`, `uprightPdf.ts`).
- `file_splitting` → `src/agents/declarationOfCapital/splitFile.ts`
  (`FILE_SPLIT_PROMPT`).
- `file_classification` → `src/agents/declarationOfCapital/analyzeFile.ts`
  (`ANALYSIS_PROMPT`). Its tax year sentence differs per agent type: it is
  `yearContextHe` in the profile of the agent type
  (`src/agents/declarationOfCapital/profile.ts`,
  `src/agents/annualReport/profile.ts`; `capital_declaration_formless` uses
  the capital declaration's).
- `planner` → the section files of the agent type (see "Section links").
- `file_content_extraction` → the document type files (see "Document type
  links").

The Hebrew name of a stage, the line on what it does, when it runs and its
code check are in its entry in `src/llm/llmStages.ts` (`STAGES`). Where the
value of each `{{variable}}` of a stage's instructions comes from is in
`src/agents/shared/stageVariables.ts` (`STAGE_VARIABLES`).

## Function links

When the user pastes a function link
(`<site>/#/agents/<agentType>/functions/<functionName>`), it names one
function that builds the value of a variable of a stage's instructions, as
the functions tab of the agent type screen shows it. The function is one
file, and the file name is the function name. Read that file directly;
never fetch the link over HTTP (the site needs a login):

- `makeFenceToken` → `src/agents/shared/promptValues/makeFenceToken.ts`.
- any other `<functionName>` →
  `src/agents/declarationOfCapital/promptValues/<functionName>.ts` (the same
  file for both agent types: the annual report agent runs on the same
  engine).

Which stage and which variable use the function, and what it reads, are in
its entry in `src/agents/shared/stageVariables.ts`. A new function that
builds a variable value goes in its own file in a `promptValues` folder.

## Code check links

When the user pastes a code check link
(`<site>/#/agents/<agentType>/checks/<checkId>`), it names one code check of
a model answer, as the code checks tab of the agent type screen shows it. The
check is one function in one file, and the file name is the check id in
camelCase (`set_company_in_quote` → `setCompanyInQuote.ts`). Read that file
directly; never fetch the link over HTTP (the site needs a login):

- Find the entry with that id in the files of
  `src/agents/shared/codeCheckEntries/` (the list `CODE_CHECKS` of
  `src/agents/shared/codeChecks.ts` is built from them). The entry gives the
  stage, the `home`, the tools the check applies to and what happens when it
  fails.
- The file is `checks/<stageKey>/<checkId in camelCase>.ts` in the folder of
  the home: `engine` → `src/agents/declarationOfCapital/`, `annual` →
  `src/agents/annualReport/`, `shared` → `src/agents/shared/`.
- The annual report agent and the formless capital declaration agent run on
  the same engine, so most checks of every agent type are `engine` files. A
  check that lists `agentTypes` applies to those only; the checks of
  `capital_declaration_formless` are the capital declaration's, without the
  `questionnaire_schema_mapping` ones. A check of home `annual` belongs to the
  annual report agent only.
- When the id in the link is the key of a stage (for example
  `file_classification`), the link names every check of that stage.

The text a failed check writes is in its file. The code that runs the checks
in order (`decisionSchema.ts`, `verifyChecks.ts`, `analyzeFileRules.ts`, ...)
calls these files and writes no failure text of its own. A new check goes in
its own file in a `checks/<stageKey>/` folder, with an entry in
`codeCheckEntries/`; `tests/codeChecks.test.ts` fails until both exist. A
check of the `planner` stage returns its failure through
`failed('<its id>', text)` (`src/agents/shared/checkFailure.ts`): the step of
the refused call then names the check (`refusedBy`), and the step modal shows
its Hebrew line. The same test fails for a planner check file that does not.
The text of a planner check is read by the model: it names a tool only by the
name the caller passes in (`offeredName(shared, ctx.tools)`), a parameter by
its name in the tool definition, and says what to send next. It never uses a
field name of the old answer form (`resolved_documents`, `added_instances`,
`follow_up`, ...); the same test fails for a name the tool definitions do not
hold. A refused file attach returns a code; its sentence for the model is in
`TIE_REFUSAL_ADVICE` (`src/agents/declarationOfCapital/fileTies.ts`).

## Judge links

When the user pastes a judge link
(`<site>/#/agents/<agentType>/judge` or `.../judge/<judgmentKey>`), it names
the message judge of an agent type, or one of its judgments, as the judge tab
of the agent type screen shows it. The judge is a second model that reads a
message the planner wrote before the message is scheduled (stage
`message_judge`, gate `validate_message_judge`). Read its files directly;
never fetch the link over HTTP (the site needs a login):

- The judgment with that key → its entry in
  `src/agents/shared/messageJudgments.ts` (`MESSAGE_JUDGMENT_KEYS`). Its
  Hebrew texts and its exact question come from the check with the same key in
  `src/llm/answerChecks.ts` (`judgeQuestion`), so the model testing tab asks
  the same question.
- The instructions of the judge and its request →
  `src/agents/shared/messageJudge.ts` (`MESSAGE_JUDGE_PROMPT`,
  `buildMessageJudgeCall`, `judgeDraft`). The checks of its answer →
  `src/agents/shared/messageJudgeRules.ts` and the files of
  `src/agents/shared/checks/message_judge/`.
- The mode of an agent type (off, record only, blocking) is not in a file: it
  is the `app_settings` row `message_judge_mode:<agentType>`, read with
  `getMessageJudgeMode` (`src/llm/modelSettings.ts`). On production read it
  with `fetch('/api/admin/agent-types/<agentType>/judge', {credentials:'include'})`
  through the user's Chrome ("Production problems", route 3).

The list of judgments is the same for both agent types. The keys are stored in
the audit rows: do not rename a judgment unless the user asks.

## Tool links

When the user pastes a tool link
(`<site>/#/agents/<agentType>/tools/<toolName>`), it names one tool the planner
of an agent type offers to the model, as the tools tab of the agent type screen
shows it. Read its definition directly; never fetch the link over HTTP (the
site needs a login):

- `declaration_of_capital` → `src/agents/declarationOfCapital/toolNames.ts`
  gives the shared tool the name stands for (`decide_if_document_type_is_required`
  → `set_required`); its definition is the entry with that shared `name` in
  `src/agents/declarationOfCapital/decisionTools.ts` (all its tools are in this
  one file). The description the model receives is that text with every
  shared name replaced by its long name (`capitalTools.ts`). A link made
  before 2026-12-24 names the tool by its shared name.
- `capital_declaration_formless` → the tools of `declaration_of_capital`: read
  them by the rule above. Its list (`FORMLESS_TOOLS`,
  `src/agents/capitalDeclarationFormless/tools.ts`) is `CAPITAL_TOOLS`, where a
  tool named in `FORMLESS_OWN_DESCRIPTIONS` of that file carries the type's own
  description (today `state_vehicle`: the capital declaration's description
  without the questionnaire). A change of the capital declaration's description
  of such a tool is made in both files.
- `annual_report_assistant` → the tool with that `name` in the files of
  `src/agents/annualReport/tools/` (the list is `index.ts`; `names.ts` gives
  the shared tool each name stands for). The file name is not the tool name:
  grep the folder for the name.

The definition holds the description and the parameters the model receives,
and `doesHe`: the Hebrew line the card shows, which no request carries. The
code checks of a tool are the entries of `src/agents/shared/codeCheckEntries/`
whose `tools` name its shared tool (see "Code check links"). The same tool name
can exist in both agent types, with a different definition in each, so always
take the agent type from the link.
The tool names are stored in the audit rows: do not rename a tool unless the
user asks.

## Production problems

Production data IS readable from this machine. Never say "I cannot read
production" and never ask the user to paste anything before trying the
routes below. The shell is logged in to Azure (`az account show` →
"FiscalMind Production"), and the user's Chrome is logged in to
`https://agent.fiscalmind.app` as admin.

A client URL `.../#/as/<email>/agents/<instanceId>/clients/<clientId>` gives
the client id; grep for it everywhere.

1. **Logs** (no credential needed):
   `az webapp log download --name fiscalmind-il-worker --resource-group
   fiscalmind-israel --log-file <scratch>/worker.zip` (same for
   `fiscalmind-il-web`; sandbox apps are `sandbox-il-*`). Unzip, grep
   `LogFiles/*_default_docker.log` for the client id, read the ERROR line and
   its stack trace. Planner/queue work logs in the worker, manual UI actions
   (redraft, resume) in the web app. Timestamps are UTC (Israel = +3 summer,
   +2 winter).
2. **Deployed code**: production runs an older commit than master. Read the
   image tag with `az webapp config container show --name fiscalmind-il-worker
   --resource-group fiscalmind-israel` (the sha after `fiscalmind-agent:`)
   and read code at that commit with `git show <sha>:<path>`, not HEAD.
3. **Database rows (LLM calls, steps, conversation)** through the user's
   Chrome with the browser tools. Load them, then open a NEW tab directly on
   a JSON API URL, e.g.
   `https://agent.fiscalmind.app/api/admin/llm-calls?clientId=<clientId>&limit=40`.
   Read it with `get_page_text`, or run `fetch('/api/admin/llm-calls/<callId>',
   {credentials:'include'})` in the javascript tool and print only the slices
   you need (the tool output is cut at ~1.5 KB). Useful endpoints:
   `/api/admin/llm-calls/<callId>` (request = prompt + schema, response),
   `/api/admin/audit-events/<stepId>` (one code step),
   `/api/admin/clients/<clientId>/conversation` (messages, calls, steps).
   Never open the client workspace page itself first: its live streams freeze
   the tab for every later tool call. If a tab stops answering, create a new
   one instead of retrying.
4. Only if Chrome is unavailable: ask the user for the step or call modal's
   "copy details" text.

Not reachable: a direct connection to the production Postgres (firewall
allows Azure IPs only) and the app-setting secrets (blocked by the permission
filter). Do not try them.

## Status by hand

When the user names a client and a color for its dot (green, orange or red),
the request is: set the status of that client by hand, silently (openspec
`manual-conversation-status`, `docs/agents.md` "Status set by hand"). No
screen has a control for it. Do it through the user's Chrome ("Production
problems", route 3), one client per request, and only for a client the user
named in this conversation:

1. Read the client first: `/api/admin/clients/<clientId>/conversation`, and
   its document rows. Tell the user what the client's state is now.
2. Send the one request:
   `fetch('/api/admin/clients/<clientId>/status', {method:'POST',
   credentials:'include', headers:{'Content-Type':'application/json'},
   body: JSON.stringify({status:'<status>'})})`, where `<status>` is
   `complete` (green), `window_ended` (orange) or `refused` (red).
3. Read the answer and report it: `changed`, `from`, `to`, or the refusal
   code (`already_complete`, `list_not_settled` with `unsettledRows`,
   `client_not_found`, `invalid_status`).

The change sends nothing: no message to the client, no email to the
accountant, no monday write. Green is accepted only when every row of the
list is settled; for a client with open rows, say so and offer orange. Never
settle rows to make green pass: a change of a row is not silent. The route is
for full admins only and has no permission row; keep it that way, and keep
`src/agents/declarationOfCapital/manualStatus.ts` free of every sender
(`tests/manualStatusRules.test.ts` fails otherwise). A blue dot is not set by
hand: that is a resume, and a resume starts the agent again.

## Analysis data

The data pages for analysis (`/api/admin/analysis-data/...`, openspec
`analysis-data`, `docs/analysis-data.md`) give a person numbers with no
personal data. Keep them that way:

- A data page changes only in its definition file
  (`src/api/analysisData/pages/`), together with the approved column list of
  `tests/analysisDataDb.test.ts`, `docs/analysis-data.md`, and the plain
  Hebrew lines of its permission on the page of a person (`personUndrawn` in
  `web/src/i18n.tsx`), which say what the permission reveals.
- A column is an id, a code of a fixed list, a yes/no, a date, a number or a
  cost. It is never a free text (a name, a message, an error text, a file
  name) and never a whole JSON value. A text column with no `CHECK` list in
  the database is mapped to a code list with `other`.
- A data route is a GET behind its `data.*` key, written out in `router.ts`.
- A change of an address, a filter or a refusal code also changes
  `skills/fiscalmind-analysis-data/SKILL.md`.

## Dashboards

The dashboards of the admin panel (`#/dashboards`, openspec
`admin-dashboards`, `docs/dashboards.md`) are HTML files the admins push. A
file is data (table `dashboards`), never part of this repo.

When the user pastes a dashboards link (`<site>/#/dashboards` or
`<site>/#/dashboards/<id>`), or the request line the screen copies, the
request is: build a dashboard and push it, or change that one. Follow
`skills/fiscalmind-dashboards/SKILL.md`: the ticket comes from the user's
signed-in Chrome, the file goes to the push address with `curl`. Never fetch
the link over HTTP, and never write a dashboard file into this repo.

Keep the feature closed:

- The file of a dashboard runs only inside the sandboxed frame. Never serve it
  from another route, never loosen `DASHBOARD_PAGE_CSP` or
  `DASHBOARD_FRAME_CSP` (`src/api/dashboardsAdmin.ts`), and never add
  `allow-same-origin` to a frame of a dashboard. After a change there, run
  `npm run check:dashboard-isolation` (it needs the local stack running).
- The screen gives a dashboard two things only
  (`web/src/components/admin/dashboardBridge.ts`). The first: rows of a data
  page for analysis, with a GET, with the permissions of the person who is
  looking. It never gives it another address, and it reads each question once
  per opening: no timer.
- The second: a new tab on the client link of one client (see "Client
  links"). The request carries a client id and nothing else; the screen builds
  the address. It opens the tab only right after a press of the person inside
  the dashboard, at most one tab per press, and it returns no data, not even
  whether the client exists. Never give this request another target (an
  address, another screen), never open a tab without the press check
  (`mayOpenClientNow`), and never add a third request without a change of the
  spec `admin-dashboards`.
- A push ticket names a person and carries no permission. A push route reads
  the permissions again and starts with `requirePushTicket('<key>')`.
- A change of an address, a limit, a refusal code or a message of the screen
  also changes the skill; `tests/dashboardsSkill.test.ts` fails until it does.

## Multi-agent architecture

The app is a multi-agent platform (agent-type registries, per-instance
clients). It hosts three agent types on one engine
(`src/agents/declarationOfCapital/`): `declaration_of_capital`,
`annual_report_assistant` (`src/agents/annualReport/`) and
`capital_declaration_formless` (`src/agents/capitalDeclarationFormless/`, the
capital declaration for a client who filled no form) — **read `docs/agents.md` before
touching agent behavior, the workspace API, or the workspace UI**.
`docs/pipeline.md` maps every step and decision of the conversation to its
named function: every junction of a flow chart is one function, keep it that
way when adding a step (one named single-purpose function, listed there). Key
invariants:

- Agent types are code (`src/agents/<type>/` + `web/src/agents/<type>.tsx`,
  both registries); which accountant has which type enabled lives in the
  `agent_instances` table. Clients belong to one instance
  (`clients.agent_instance_id`).
- Agent types are in groups (openspec `agent-type-groups`, `docs/agents.md`
  "Groups and flavours"): the two capital declaration types are two flavours
  of one group. The accountant sees the name of the group only ("הצהרת הון"),
  never which flavour he has: a flavour name is shown on admin screens only
  (`web/src/components/admin/`, through `web/src/agents/groups.ts`), and no
  text an accountant reads explains how two flavours differ. An accountant has
  at most one turned-on flavour of a group; the server refuses a second one,
  and switching a flavour moves no client.
- Never DELETE an `agent_instances` row — clients cascade off it. Disable =
  `enabled=false` (admin panel or `/api/admin/accountants/:userId/agents`).
- After pulling a migration, run `npm run db:migrate` locally; production
  runs migrations during its deploy flow.
- Admin access is a set of separate permissions per person (`user_permissions`,
  `docs/agents.md` "Admin permissions"); only a full admin (`users.is_admin`)
  needs none. A person holds permissions only after a full admin made him an
  admin (`users.is_limited_admin`); the level comes from the two flags, never
  from the rows, so an admin can hold no permission yet. The list is `src/api/permissions/catalog.ts`; its keys are
  stored, so never rename one. Every `/admin` route starts with
  `wrap(requirePermission('<key>'))`, `wrap(requireAnyAdmin)` or
  `wrap(requireFullAdmin)` (`src/api/requireAdmin.ts`). A new admin action
  gets its own row in the catalog (and in the table of
  `openspec/specs/admin-permissions`), never the key of another action, and a
  route that changes data is never guarded by a `screen.*` or `see.*` key. A
  new workspace or account route gets a row in
  `src/api/permissions/viewAsMap.ts`: under "view as" a limited admin is
  refused every request the map does not know. A new reply that carries a
  credential (a token, a secret, a connect link, a webhook address) sends it
  only with the row that changes the thing. A new screen control, tab or list
  is shown, and its request is sent, only when `useViewer().can('<key>')` is
  true. `tests/adminRoutesGuarded.test.ts` and
  `tests/viewAsPermissions.test.ts` fail until the route has its guard or row.
- On the page of a person the admin chooses the thing a permission opens by a
  press on it, in a copy of the app with fictional data, and one switch above
  the copy gives or takes it; no press inside the copy changes a permission
  (`docs/agents.md` "The sample of the app"). So a new control that a
  permission shows is wrapped in
  `<Gate permission="<key>">` (`web/src/agents/Gate.tsx`), and a new tab names
  its key in its tab table. To draw a permission there, its screen gets
  fictional answers in `web/src/sample/fixtures/` and its key an entry in
  `web/src/sample/drawn/`; without them it is a card with a switch in the tab
  "other permissions" ("הרשאות אחרות"). Fictional data is invented: no real person, address or
  phone number. `tests/drawnPermissions.test.ts` and
  `npm run check:permission-sample` fail for a listed key the sample does not
  show.
