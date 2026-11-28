## Context

See proposal.md for the motivation.

`buildPrompt` (`prompt.ts`) returns two strings. `systemInstruction` is `prompt.md` rendered with the tax year, plus the keep-alive contract and the untrusted-data rule. `contents` is the list of fenced sections. The Anthropic adapter puts the cache mark on the system instructions, so tools and system instructions are cached and `contents` is not.

`buildDocumentFetchSection` writes, inside the DOCUMENT FETCH fence: the fixed text of `documentFetchPreamble()`, then one block per site, then one closing line about the `document_fetch` tool. Only the site blocks differ between clients.

The code comment above `buildDocumentFetchSection` says the text lives in `contents` "so custom system prompts still see the fetch capability". Custom system prompts no longer exist (the prompt editor was removed on 2026-09-11), so that reason is gone.

`prompt.md` already refers to input sections by name (REQUIRED DOCUMENTS, CLIENT IDENTITY, UNSENT DRAFTS, VERIFICATION RESULTS), so a block of rules about the DOCUMENT FETCH section follows an existing pattern.

## Goals / Non-Goals

**Goals:**
- The fixed fetch rules are covered by the prompt cache.
- The planner behaves the same as before.

**Non-Goals:**
- Rewording the rules. The text still names the old fields `document_fetch_provider` and `document_fetch_document_keys` and still mentions email as a conversation channel. Fixing that is a separate change, so a behavior difference in the evals can only come from the move.
- Moving other sections (WHATSAPP CHANNEL, REQUIRED DOCUMENTS). They hold per-client data.
- Moving the per-state notes of `documentFetchStateGuidance`. They are filled with the site name and code channel, and only one applies per site.
- Changing where the cache mark sits.

## Decisions

**1. The rules go into `prompt.md` as one titled block, text unchanged.**
One pointer changes, because the move makes it false: "each site is detailed separately below" becomes "each site is detailed separately in the DOCUMENT FETCH section of the input". The opening sentence also tells the model to ignore the rules when the section is absent; it does not forbid a fetch offer, because a row with an unknown company may still name fetchable sites (`item-company-clarification`).
The block gets a bold title in the file's existing style, e.g. `**משיכת מסמכים מאתרים (מקטע DOCUMENT FETCH):**`, and a first sentence saying the rules apply only when that section appears in the input. It is placed after the WhatsApp conduct block (`**התנהלות ב-WhatsApp:**`) and before the message wording block, because the rules refer to the WhatsApp window.
Alternative: append the text in `buildSystemPrompt` from a TypeScript constant. Rejected: the prompt text belongs in `prompt.md`, where the `#/llm-stages` page shows it.

**2. The closing line about the `document_fetch` tool stays in the input section.**
It is short, and it sits right after the allowed-actions lines it refers to.

**3. The rules are always in the instructions, also for clients with no fetch site.**
The instructions must be byte-identical for all clients (`planner-prompt-caching`). The cost is about 2,000 cached tokens per call at the cache-read price, which is far less than the saving on calls that have the section.
Alternative: two instruction variants (with and without the rules). Rejected: it splits the cache in two and breaks the identical-instructions requirement.

**4. The `document_fetch` tool is still offered only when a site applies.**
A client with no site sees the rules but has no tool and no section, so it cannot act on them. The opening sentence of the block makes that explicit.

## Risks / Trade-offs

- [The model weighs rules differently when they are in the instructions instead of beside the site blocks] → Run the planner evals before and after, and compare the fetch cases.
- [The model offers a fetch to a client with no fetch site, because it now always reads the rules] → The block opens with the condition; the tool is absent, so no fetch can start. Add or reuse an eval case with no DOCUMENT FETCH section and check the message offers no fetch.
- [Only one planner eval case contains a DOCUMENT FETCH section today] → Add a second case for the agreed-and-start step if the existing one does not cover it.
- [First call after deploy pays a cache write for the larger instructions] → One-time, per cache lifetime.

## Migration Plan

Deploy as usual. Rollback is a revert of the commit. No database change.
