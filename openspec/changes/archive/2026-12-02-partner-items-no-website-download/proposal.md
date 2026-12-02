## Why

A client wrote in the questionnaire that the Altshuler Shaham pension belongs to their partner. The agent still offered to download it and started the login. The login always uses the client's own ID number and WhatsApp number, so it can never open the partner's account.

The agent could not see the problem. The `WEBSITE DOWNLOADS` section of the planner query said only "דוח שנתי ואישורי מס — פנסיה — ממתין למשיכה". The words "קרן פנסיה של בן הזוג" were only in the item's description in `REQUIRED DOCUMENTS`. No rule in the system instructions connects a download to the owner of the item.

## What Changes

This is a prompt-level fix. No owner field is added to list items (owner's decision, 2026-12-02).

- A new rule in the system instructions, in the rules of `WEBSITE DOWNLOADS`: the login uses the client's own ID and phone, so a download brings only the client's own documents. An item that belongs to the partner is never offered for download and never gets a download action. The agent asks the client to send that file instead.
- The `WEBSITE DOWNLOADS` section shows, under each document line that waits for download, the list items from `REQUIRED DOCUMENTS` that the line stands for (id, title, description). The partner text is then visible next to the status.
- The note of the "no download running" state in `WEBSITE DOWNLOADS` says that the login details on file are the client's own only.
- The questionnaire step (`questionnaire_schema_mapping`) writes the partner into the title of a partner's item, as the planner's own rule already requires for items the planner creates. Today it can put the partner only in the description.
- New test cases in the evals harness: one planner case with this client's situation, one questionnaire case with this client's answer.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-fetch`: a download is offered and started only for the client's own items; the `WEBSITE DOWNLOADS` section names the list items behind each waiting document.
- `spouse-identity`: a list item created from the questionnaire for the spouse names the spouse in its title.

## Impact

- `src/agents/declarationOfCapital/prompt.md` — new rule in the `WEBSITE DOWNLOADS` rules.
- `src/agents/declarationOfCapital/prompt.ts` — `WEBSITE DOWNLOADS` section: item lines, wording of the `none` state note.
- `src/agents/declarationOfCapital/documentFetch/flow.ts` — the per-document state carries every pending matching item, not only the first id.
- `src/agents/declarationOfCapital/formIntakeCall.ts` — one sentence in the questionnaire prompt.
- `evals/stages.ts`, `evals/cases/planner.json`, `evals/cases/questionnaire_schema_mapping.json` — the harness builds the same section; two new cases.
- `tests/` — section tests and prompt fixtures.
- `docs/pipeline.md`, `docs/agents.md` — only if they describe the section's lines.
- No database change, no API change, no web change.
- The system instructions change once, so the provider's prompt cache is rebuilt once after deploy.
