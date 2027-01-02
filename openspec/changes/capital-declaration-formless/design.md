## Context

See proposal.md for the motivation. What the code holds today, and what shapes the approach:

- Two collector agent types run on one engine (`src/agents/declarationOfCapital/`). What differs between them is a `CollectorProfile` (`shared/collectorProfileTypes.ts`): catalog, prompt sections, tools, step runner, `intake` (`'form'` or `'questions'`), who writes the follow-ups, features. `collectorAgentDefinition(profile)` builds the agent type from a profile.
- The capital declaration planner already interviews. A line the form did not decide stays "unresolved", and the prompt tells the planner to ask its clarification question (`discoveryQuestionHe` of the catalog type) and to decide the line with a quote. With no form answers every one of the 17 lines starts unresolved, and `preResolveFromForm` returns at once. So the engine needs no new mechanism to interview a client from zero.
- The engine has no code rule about the order of questions and document requests. A file is attached and checked while lines are unresolved; a line is decided while documents are missing. The only order rule is that the goal is not complete while a line is unresolved (`isListSettled`).
- What does assume a form, for the capital declaration type: the intro template text ("קיבלנו את השאלון שמילאת"), nine of the twenty prompt sections (they mention the questionnaire or tell the planner to ask "a small group of related questions"), the board mapping's form link column, the `SUBMITTED QUESTIONNAIRE` input section, the `questionnaire_schema_mapping` stage, the admin questionnaire tab and the questionnaire block of the test client form.
- `tests/capitalPins.test.ts` pins the capital declaration's system instructions and tool list character for character (the provider cache depends on them).
- A `wa_templates` row belongs to one agent type and `content_sid` is unique, so one Twilio template cannot be registered for two types.
- Several places name a type id instead of reading the profile: `documentFetch/deliver.ts` (the "only capital declaration files" filter), the `CAPITAL_ONLY` lists of `shared/codeCheckEntries/`, `CheckAgentType`, the per-type rows of `app_settings` seeded by migrations 097, 114 and 123, `DEFAULT_INSTANCE_NAMES`, the type union of the AI test cases.

## Goals / Non-Goals

**Goals:**

- The new type is a profile. No copy of the engine, the catalog, the tools, the document type modules or the checks.
- The capital declaration's request (tools, instructions, input) stays byte for byte the same.
- One place for every text both types send: a document rule is written once.
- The interview is the planner's own conduct, guided by instructions. Code adds no stage and no order rule.

**Non-Goals:**

- Fixed question texts sent by code, buttons, lists or WhatsApp forms for the questions (the annual report's questionnaire machinery: `questions`, `client_answers`, `record_answer`, summary, approval).
- An answers tab or an answers PDF. The decision of each line with its quote is the stored answer.
- A new judgment of the message judge for "one subject per message". The AI test cases check it; a judgment can follow in its own change when production shows the need.
- Long tool names of their own, or the standalone step runner. The type keeps the capital declaration's tools and grouped runner.
- Moving clients between the two capital declaration types.

## Decisions

### 1. A third profile in its own folder

`src/agents/capitalDeclarationFormless/`: `agentType.ts` (`CAPITAL_DECLARATION_FORMLESS = 'capital_declaration_formless'`), `profile.ts`, `index.ts` (`collectorAgentDefinition(profile)`), `prompt/`. Registered in `registry.ts`, `collectorTypes.ts` and the `PROFILES` map of `shared/collectorProfile.ts`.

The profile: `catalog: CAPITAL_DOCUMENT_CATALOG`, `tools: CAPITAL_TOOLS` (the same objects, so `ALL_DOCUMENT_CATALOGS` and the tool name maps do not change), `stepRunner: 'grouped'`, `maxSteps: MAX_TOOL_TURNS`, `intake: 'conversation'`, `followUps: 'planner'`, `questions: []`, the capital declaration's `forWorkHe`, `yearContextHe`, `dateRuleHe`, all three features on, `fetchTypeKey` identity.

Alternative: a flag on the existing capital declaration type ("no form" per instance). Rejected: the owner asked for a third type, the two need different instructions and a different intro template, and the capital declaration's pinned request would have to branch per instance.

### 2. A third intake value: `'conversation'`

`CollectorProfile.intake` becomes `'form' | 'questions' | 'conversation'`. `'conversation'` means: no form, no fixed question list, the planner settles every line by asking.

Every place that reads the field today tests `=== 'form'` (kickoff, the `SUBMITTED QUESTIONNAIRE` section, the test client, `workspace.ts`, the AI test helper), so the new value already takes the "no form" side there. One place tests `=== 'questions'`: `llmStagesOfAgentType` drops the questionnaire mapping stage only for a questions type. It changes to "every type whose intake is not `'form'`".

Alternative: reuse `'questions'` with an empty list. Rejected: `'questions'` means the fixed questionnaire in four specs and in the admin screen's description of a type; an empty list under that name would read as a fault.

### 3. The prompt: shared sections by reference, own sections by file

The section list of the new type is built from two folders. `capitalDeclarationFormless/prompt/index.ts` names the sections in order; each is either a file of its own folder or the section object of `CAPITAL_PROMPT_SECTIONS` with that id.

| Section | Source |
| --- | --- |
| `opening`, `hard_limits`, `goal`, `professional_background` | capital declaration |
| `document_list` | own (no "unless a questionnaire answer touches the line") |
| `interview` | own, new, in the place of `online_questionnaire`: the interview rules, then the paragraph that explains the input (thread, files, message ids) without the questionnaire |
| `message_thread` | capital declaration |
| `household` | own (the id number comes from documents only) |
| `action_1_clarify` | own (one subject per message instead of a small group; no questionnaire as a non-evidence source) |
| `proven_facts`, `action_1b_update_list` | own (two and one mentions of the questionnaire removed) |
| `action_2_statuses`, `action_2b_ask_team`, `action_3_end_run`, `refused_call` | capital declaration |
| `scheduled_message` | own (the first message after the intro opens the interview) |
| `whatsapp_conduct` | capital declaration |
| `website_downloads` | own (one sentence named the `SUBMITTED QUESTIONNAIRE` section as a place where the client wrote whose item it is; found while building) |
| `message_wording` | own (the interview style; no "the questionnaire covered everything" case) |
| `send_at` | capital declaration |

Eight own copies of existing ids plus `interview`; eleven sections shared. A test fails when any section of the type holds the word "שאלון", so a shared section that gains it later must get an own copy. A section keeps its id in both types ("a section with the same role keeps the same id"). `interview` is a new id because its role is new; `online_questionnaire` does not exist for the type.

Two guards in tests: the template of the new type holds no "שאלון" (so a later capital declaration edit that adds the word to a shared section fails the test and forces an own copy), and the new folder holds exactly the files its list names as own.

The link of a section of the new type (`#/agents/capital_declaration_formless/prompt/<id>`) names the file in the new folder when it exists there, else the capital declaration's file. CLAUDE.md "Section links" gets that rule.

Alternative: a full own folder of twenty files, as the annual report has. Rejected: about 80 KB of rules (real estate, vehicles, statuses, downloads) would exist twice and drift. Alternative: placeholders inside the capital declaration's files. Rejected: it moves risk into the pinned prompt.

### 4. The interview lives in the instructions

The `interview` section and the own `action_1_clarify` / `message_wording` tell the planner:

- One subject that is not yet clarified per message. A follow-up about the same subject (how many, which bank) is the same subject.
- Take the subjects in list order; follow the client when the client raises another subject; decide everything one message answers.
- After recording a decision, choose: ask for that subject's documents now (the client can send at once, or offered), go on and only name the document (it takes time to obtain), or both in one short message. Say now and then what is still open so requests do not pile up silently.
- A file, a question of the client or a verification result is handled first; then the open question is asked again.
- A reminder the planner writes as a free text repeats the one open question. After the 24-hour window closed the reminder is the later-contact template, which holds no question; the first free message after the client answers it repeats that question.

Code stays as it is: the existing evidence checks (`decide_if_document_type_is_required` with a real quote, the decision and its items in one turn) record each answer, and `isListSettled` keeps the goal open while a line is unresolved. There is no new tool, no new check and no new table.

Alternative: the annual report's model (code sends fixed questions, planner records answers). Rejected by the request itself: the owner wants the conversation to flow and the agent to choose.

### 5. Templates: one own intro, two shared

New optional profile field `templatesFrom?: { agentType: string; purposes: readonly ('reopen' | 'handoff')[] }`. The new profile sets `{ agentType: DECLARATION_OF_CAPITAL, purposes: ['reopen', 'handoff'] }`. One function returns the templates of a profile: the rows of its own type (and the unscoped ones, as today), plus the rows of `templatesFrom.agentType` whose purpose is listed. The three readers use it: the planner's template load (`plan.ts`), the handoff notice (`handoffNoticeSend.ts`) and the fixed-message sender (`weeklyReminderSend.ts`, unchanged in effect).

The intro is a new Twilio template, `capital_declaration_formless_intro`, 3 variables, two quick-reply buttons (`start`, `decline`). The decline button keeps the text "העברה ישירות למשרד", so `isDeclineButton` matches by id and by text with no change. Draft text for the owner:

> שלום {{1}},
> כאן העוזר הדיגיטלי של משרד רואה החשבון {{2}}.
> אנחנו מתחילים להכין את הצהרת ההון שלך ליום 31.12.{{3}}.
> כדי לחסוך לך זמן, נוכל לעבור יחד כאן בוואטסאפ על כמה שאלות קצרות על הנכסים וההתחייבויות שלך ולרכז את המסמכים הנדרשים, צעד אחר צעד ובקצב שלך.
> מעדיף/ה להעביר את המסמכים ישירות לצוות המשרד? אין בעיה, אנחנו לשירותך בכל דרך שנוחה לך.

A seed migration is written only after the owner gives the Content SID (the pattern of migrations 072 and 108). Until then the type fails loudly on the first message with the existing "no intro template" reason and a retry.

Alternative: three own templates. Rejected: two more Twilio templates and Meta approvals for texts that would be word for word the capital declaration's. Alternative: drop the uniqueness of `content_sid` and register one SID twice. Rejected: a table change, and the admin template screen keys on the SID.

### 6. What a type collects for, as a profile field

New profile field `work: 'capital_declaration' | 'annual_report'`. `documentFetch/deliver.ts` tests `profile.work === 'capital_declaration'` instead of the type id, so the new type keeps only capital declaration files from a site that holds others too.

The code check lists name type ids on purpose (the checks tab is per type): `CheckAgentType` gains the new id, the three `CAPITAL_ONLY` lists (`plannerJudge.ts`, `plannerSchema.ts`, `plannerTurn.ts`) become the two capital declaration ids, and the entries of `questionnaireSchemaMapping.ts` stay on `declaration_of_capital` alone.

### 7. Settings of the type: one migration, copies of the capital declaration's

Migration 124 inserts, with `ON CONFLICT DO NOTHING`: for every `llm_model:declaration_of_capital:<stage>` and `llm_backup_model:declaration_of_capital:<stage>` row except the questionnaire mapping stage, the same value under the new type; `anthropic_cache_ttl:capital_declaration_formless` from the capital declaration's; `message_judge_mode:capital_declaration_formless` = `record_only`. It runs at deploy, so the values are the capital declaration's of that moment. No table changes.

`DEFAULT_INSTANCE_NAMES` gets "הצהרת הון ללא שאלון" and `DEFAULT_COLLECTION_WINDOW_DAYS` gets 14 for the new id.

### 8. Web: the capital declaration's workspace without the questionnaire

`web/src/agents/capitalDeclarationFormless.tsx`: the capital declaration's `clientTabs` without the `questionnaire` tab, `ClientImportSettings` with `withFormLink={false}`, `TestClientForm` with `withQuestionnaire={false}`, its own icon, name and description keys in the three locales. Registered in `web/src/agents/registry.ts`. The agent type screen reads everything from the backend description (`agentTypeDescription.ts`); its intake line gets a third Hebrew text for `'conversation'`.

No new permission key, no new route, no new control: every tab and control of the type exists today with its key, so the view-as map and the permission sample do not change.

### 9. AI tests

Planner cases of the new type in `evals/cases/planner.json` with `agent_type: 'capital_declaration_formless'`, run by `evals/capitalRun.ts` (the grouped runner): the first question after the start button, a "no" recorded with its quote, a "yes" that lacks a count, two subjects volunteered in one message, a document asked for at once, a file sent in the middle of the questions, a reminder that repeats the open question, and no finish while a subject is open. The type unions in `evals/stages.ts` gain the id. The run costs money: it starts only after the owner says yes.

## Risks / Trade-offs

- [The eight own section copies drift from the capital declaration's] → Only the sections that must differ are copied; `docs/agents.md` states the rule "a change of a capital declaration section that has a formless copy is made in both"; the shared eleven cannot drift.
- [Seventeen subjects, one per message, make a long conversation and the client may stop answering] → The agent decides everything a message volunteers, may ask for a document in the same message as the next question, and a reminder repeats the open question. The admin can set a longer collection window per instance.
- [The model asks about two subjects in one message anyway, or holds all requests to the end] → AI test cases for both; if production shows it, a judgment of the message judge in a follow-up change.
- [The type cannot send until Meta approves the intro] → The deploy switches nothing on; the first message fails loudly with the reason and a retry; the owner enables the type after the template is seeded.
- [A change or removal of the capital declaration's `reopen` or `handoff` template reaches the new type] → Intended, and written in the `whatsapp-templates` spec.
- [Two types with nearly the same name confuse the admin] → The names differ by "ללא שאלון", and the agent type screen states the intake of each type.

## Migration Plan

1. Deploy the code and migration 124. Nothing changes for existing agents; no instance of the new type exists.
2. The owner creates `capital_declaration_formless_intro` in Twilio. After Meta's approval, the seed migration with its Content SID is added and deployed.
3. An admin enables the type for an accountant, buys or assigns a WhatsApp number, and maps a board (no form link).
4. Live check with an admin test client, then a real board row.

Rollback: disable the instances of the type (never delete an `agent_instances` row) and revert the code. The settings rows and the template row are harmless when left.

## Open Questions

- The default collection window is 14 days, as for the capital declaration. If the interview proves to need more time, the default of the type changes in one line; an admin can change it per instance today.
- The exact wording of the intro and of its start button is the owner's, in Twilio; the spec fixes only what the text says and the two button ids.
