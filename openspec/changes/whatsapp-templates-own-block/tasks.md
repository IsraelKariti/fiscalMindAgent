## 1. Split the block

- [x] 1.1 Add `PLATFORM_SECTIONS.whatsappTemplates` and `buildWhatsAppTemplatesSection`; `buildWhatsAppSection` keeps the status line and the window line and names the new section when the window is closed; verify with `tests/waOnlyChannel.test.ts` (same template text with an open and a closed window; empty when no channel)
- [x] 1.2 Add the block to `PLANNER_INPUT_LAYOUT` in the group `fixed`, directly after `DOCUMENT TYPE REQUIREMENTS`, and build it in `buildPrompt`; verify with `tests/plannerInputLayout.test.ts` (the sections of a full input are the layout entries, in order) and refresh the stored requests
- [x] 1.3 Name `WHATSAPP TEMPLATES` in `action_3_end_run.md` of both agent types and in the `send_whatsapp_template` tool description; refresh the stored system instructions and tool list; verify the diff holds only these texts and the new name in the input-safety block

## 2. Screens

- [x] 2.1 Add the item rule of `WHATSAPP TEMPLATES` to `web/src/components/querySections.ts` and keep the rule of `WHATSAPP CHANNEL` for stored calls; verify with `tests/querySectionItems.test.ts`
- [x] 2.2 In a headless browser on both agent types: the `WHATSAPP TEMPLATES` card is directly after `DOCUMENT TYPE REQUIREMENTS` and before `COLLECTION DEADLINE`, and `WHATSAPP CHANNEL` stays before `RUN CONTEXT`

## 3. Docs and verify

- [x] 3.1 Update the order of the input in `docs/agents.md`
- [x] 3.2 Run `npm run typecheck`, `npx tsc -p web --noEmit` and `npm test`; all pass
- [ ] 3.3 Run the planner evals (not run: the owner decided to skip them for now)
