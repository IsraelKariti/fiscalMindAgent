## Context

See proposal.md for the motivation. What exists today:

- Each agent type has one template file, `src/agents/<type>/prompt.md` (capital: 20 parts, annual report: 19 parts). `profile.ts` loads it with `loadPrompt` into `profile.promptTemplate`.
- `systemPromptBlocks` (`declarationOfCapital/prompt.ts`) returns four blocks: `template`, `scheduling_contract`, `input_safety`, `calendar`. The last three texts are written in TypeScript: `KEEPALIVE_CONTRACT`, `buildUntrustedDataDoctrine` (`shared/promptSafety.ts`) and `UPCOMING_DATES_RULE`.
- The screen cuts the template in the browser at every line that opens with a bold title (`web/src/components/admin/templateParts.ts`). Parts have no id, only an index.
- Admin addresses are parsed in `web/src/components/admin/routePaths.ts`: `#/agents/:agentType` and `#/agents/:agentType/models`.
- In both templates two parts are separated by one blank line, except one place in the capital template (before "עובדות שהוכחו סגורות") where there is only a line break. The capital `prompt.md` has CRLF line ends; `loadPrompt` already normalises them.

## Goals / Non-Goals

**Goals:**
- One file per section, a stable id per section, one address per section.
- The planner's text stays the same (one blank line aside), built from the same list the screen shows.

**Non-Goals:**
- Editing a section from the screen. The screen stays read-only.
- Sharing one file between the two agent types, even where the text is equal today (4 parts). Each type keeps its own files.
- Addresses for the input blocks or the tools. Only the system instructions get section addresses.
- A change to the cache marks or to the order of the blocks.

## Decisions

**1. Files and ids.** `src/agents/<type>/prompt/<id>.md` for template parts; `src/agents/shared/prompt/scheduling_contract.md`, `input_safety.md`, `calendar.md` for the single-section blocks. The id is the file name. Ids are English snake_case (for example `opening`, `hard_limits`, `goal`, `professional_background`, `document_list`, `online_questionnaire`, `intake_questions`, `unsent_drafts`, `household`, `action_1_clarify`, `proven_facts`, `action_1b_update_list`, `action_2_statuses`, `action_2b_ask_team`, `action_3_end_run`, `refused_call`, `scheduled_message`, `whatsapp_conduct`, `website_downloads`, `message_wording`, `send_at`). A part with the same role gets the same id in both types.
- Alternative: numbered file names (`03-goal.md`). Rejected: a reorder would rename files and break links.

**2. Order is an explicit list.** Each type has `prompt/index.ts` exporting an ordered `readonly string[]` of ids. `loadPromptSections(dirUrl, ids)` in `shared/promptFile.ts` reads each file once at module load (a missing file crashes at boot, as `loadPrompt` does today) and returns `{ id, text }[]`. `CollectorProfile` gains `promptSections`; `promptTemplate` stays and becomes `sections.map(text).join('\n\n')`, so every existing reader (`systemPromptBlocks`, `llmStages.ts`, evals) is untouched.
- Alternative: read the folder and sort. Rejected: order would hide in file names.

**3. Separator.** Parts are joined with one blank line (`\n\n`); each file is trimmed at its end on load. This reproduces both templates exactly, except the one place in the capital template, which gains a blank line. Accepted: a blank line between two titled parts does not change meaning, and it costs one cache write.
- Alternative: keep trailing whitespace in each file so the join is byte-exact. Rejected: editors strip it, and one odd file would carry an invisible rule.

**4. Single-section blocks.** `scheduling_contract.md` holds the whole contract text. `input_safety.md` holds the rule text with a `{{platform_sections_note}}` placeholder where the "יוצאים מן הכלל" sentence goes; `buildUntrustedDataDoctrine` renders it with `renderTemplate` (empty string when no platform sections), output unchanged. `calendar.md` holds the rule sentence; `buildUpcomingDatesBlock` appends the date lines as today. A test pins each rendered block against the text before the change.

**5. API shape.** `describeAgentType` adds `sections: { id, title, text }[]` to every system block. The template block gets one section per file; each other block gets one section with `id` = block key and the block's rendered text. `title` is computed on the server from the first line of the file (the bold-title rule of today's `TITLE_LINE`, moved to the backend); empty for `opening`. The block's `text` stays in the answer for the copy-whole-block control. `web/.../templateParts.ts` and its browser-side cut are removed.

**6. Address.** `routePaths.ts`: `#/agents/:agentType/prompt/:sectionId` parses to `{ screen: 'agentType', agentType, section }` (prompt tab). `AdminAgentType` reads `section`: opens the owning block card and, for the template, that part; scrolls it into view; adds a highlight class for about 2 seconds. Unknown id → an in-page note (no browser popup). The copy-link control builds `location.origin + location.pathname + hash` and sits on the row top with `stopPropagation`, next to the title.
- Alternative: update the address whenever a part is opened. Rejected: several parts can be open at once, and the address can name only one.

**7. A link names its file.** The link is used mainly as a reference pasted into a Claude session, and Claude cannot open the site. So the link itself must be enough: `<sectionId>` is the file name, and `<agentType>` picks the folder. `CLAUDE.md` gets a "Section links" rule next to "Step links": for `#/agents/<agentType>/prompt/<sectionId>` read `src/agents/<folder>/prompt/<sectionId>.md`, where the folder is `declarationOfCapital` for `declaration_of_capital` and `annualReport` for `annual_report_assistant`; the ids `scheduling_contract`, `input_safety` and `calendar` are in `src/agents/shared/prompt/` for every agent type. Never fetch the link over HTTP.
- Alternative: a separate page per section. Rejected: Claude cannot open it either, and the admin loses the context of the neighbouring sections.
- Alternative: an `npm run section` script like `npm run step`. Rejected: no database lookup is needed, the path follows from the link.

## Risks / Trade-offs

- [A part file edited to start without a bold title shows an empty title] → a test asserts every listed section except `opening` has a title.
- [A new `.md` added but not listed is silently unused] → a test compares each `prompt/` folder with its list.
- [The capital system instructions change by one blank line] → one cache write after the deploy; the planner evals are not re-run for a blank line (about $15 a run); the test pins the exact diff.
- [Links break if an id is renamed] → ids are documented as stable in `docs/agents.md`; rename only with intent.

## Migration Plan

One deploy, no database change. Rollback is a revert of the commit.
