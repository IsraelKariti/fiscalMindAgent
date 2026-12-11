## Why

The admin cannot point at one section of an agent type's prompt: the agent type screen has one address for the whole prompt tab, and in the code the whole template of a type is one long file (`prompt.md`), with the scheduling contract, the input-safety rule and the calendar rule written inside TypeScript code. The admin wants to reference a single section by a link, and wants each section to be its own file in the backend.

## What Changes

- Every section of the system instructions gets its own file in the backend:
  - Each part of an agent type's template becomes one file, `src/agents/<type>/prompt/<sectionId>.md`. The single `prompt.md` of each type is removed. An ordered list per type says which files make the template and in which order.
  - The three blocks that hold one section each (scheduling contract, input-safety rule, calendar) each get one file under `src/agents/shared/prompt/`. Their fixed text moves out of the TypeScript code; the code still fills in the values that change (the platform block names, the dates of the calendar).
- Every section has a stable id (the file name without `.md`, English, for example `goal`, `whatsapp_conduct`, `scheduling_contract`).
- Every section has its own address on the agent type screen: `#/agents/<agentType>/prompt/<sectionId>`. Opening the address opens the prompt tab with that section open, scrolled into view and highlighted.
- Every section shows a "copy link" control that copies its address.
- A section link pasted into a Claude session points Claude to the file: `CLAUDE.md` gains a "Section links" rule that maps `#/agents/<agentType>/prompt/<sectionId>` to the file of that section. Claude never opens the link over HTTP (the site needs a login).
- The screen takes the template parts from the server (one part per file) instead of cutting the template text in the browser at bold title lines.
- The text the planner sends stays the same, with one exception: in the capital declaration template one blank line is added between the part "פעולה 1: בירור" and the part "עובדות שהוכחו סגורות" (today it is the only place where two parts are not separated by a blank line).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`: the template parts come from one file per part and have ids; every section of the system instructions (template parts and the three single-section blocks) has its own address and a copy-link control.

## Impact

- Backend prompt files: `src/agents/declarationOfCapital/prompt.md` and `src/agents/annualReport/prompt.md` are replaced by a `prompt/` folder each (20 and 19 files); new `src/agents/shared/prompt/` with 3 files.
- Backend code: `src/agents/shared/promptFile.ts` (load an ordered list of section files), both `profile.ts` files, `src/agents/declarationOfCapital/prompt.ts` (contract and calendar rule read from files), `src/agents/shared/promptSafety.ts` (rule text read from a file), `src/agents/shared/agentTypeDescription.ts` (sections with ids in the API answer), `src/agents/shared/collectorProfileTypes.ts`.
- API: `GET /api/admin/agent-types/:agentType` — each system block gains its list of sections (`id`, `title`, `text`). No new endpoint.
- Web: `web/src/components/admin/routePaths.ts` (new address), `AdminAgentType.tsx`, `web/src/api.ts`, `web/src/i18n.tsx`; `web/src/components/admin/templateParts.ts` is removed.
- Tests: `tests/templateParts.test.ts` is replaced; `tests/agentTypeDescription.test.ts` and `tests/adminRoute.test.ts` grow.
- Build: `scripts/copyPromptAssets.mjs` already copies every `.md` under `src/`, so the new folders reach `dist/` with no change.
- Docs: `docs/agents.md` mentions of `prompt.md`; `CLAUDE.md` gains the "Section links" rule.
- Prompt cache: the capital declaration system instructions change by one blank line, so their cache is written once more after the deploy. No database change.
