## Why

The `WHATSAPP CHANNEL` block of the planner's input holds two things that change at very different rates. The state of the 24-hour window changes on most runs (it shows the time the window closes). The list of approved templates is the same for every client of the agent type and changes for a client only once, after the first contact. Because both are in one volatile block, the template list is written to the cache again on every run and is never read from it.

## What Changes

- The template list moves to a block of its own, `WHATSAPP TEMPLATES`: the usable templates, and the templates not usable for this client with the reason. Its lines are the same as today.
- `WHATSAPP TEMPLATES` is sent directly after `DOCUMENT TYPE REQUIREMENTS`, before `COLLECTION DEADLINE` and the earlier messages. There it is inside the part of the request that the cache mark of the earlier messages covers, so a change in the client's record does not write it to the cache again. (As a stable block after the earlier messages it would be written again each time any stable block changes.)
- `WHATSAPP CHANNEL` keeps only the status line and the 24-hour window line, and stays a volatile block. **Changed**: when the window is closed, its sentence now says "only the approved templates of the WHATSAPP TEMPLATES section may be sent" instead of "the approved templates below".
- The texts that tell the agent where the template id is now name `WHATSAPP TEMPLATES`: the "end the run" section of both agent types' instructions and the description of the `send_whatsapp_template` tool. The input-safety block names the new block among the platform's own blocks.
- The trace and the agent type screen show the new block; a stored call of before this change still shows its templates as cards.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `whatsapp-templates`: new requirement — the planner reads the templates in a section of their own; the channel section lists no template.
- `planner-prompt-caching`: "The planner's input is ordered by how often each part changes" — the WhatsApp templates are a part of their own after the document type requirements; "The old conversation is byte-identical between runs" and "Each section of the planner's input is its own block" — the templates are part of the start of the input, and a block of their own.
- `admin-agent-type-page`: "The screen marks where the cache marks sit" — the place of the block on the screen.
- `conversation-trace`: "An open query section shows its items as cards" — the template cards are in `WHATSAPP TEMPLATES`.

## Impact

- `src/agents/declarationOfCapital/prompt.ts`: `PLATFORM_SECTIONS.whatsappTemplates`, `buildWhatsAppSection`, new `buildWhatsAppTemplatesSection`, `PLANNER_INPUT_LAYOUT`, `buildPrompt`.
- `src/agents/declarationOfCapital/decisionTools.ts`; `action_3_end_run.md` of both agent types.
- `web/src/components/querySections.ts`.
- Tests and stored requests in `tests/fixtures/`; `docs/agents.md`.
- Both agent types. No migration.
- The system instructions and one sentence of the input change, so the planner evals should be run. They were not run in this change, by the owner's decision.
