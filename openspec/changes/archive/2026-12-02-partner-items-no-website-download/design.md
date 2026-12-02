## Context

See proposal.md for the incident.

What the code does today:

- `documentTypeState` (`documentFetch/flow.ts`) decides the status of each document line of a site. It tests each list item's **title** with the site's matcher (`matchesRequiredDocument`), for example "אלטשולר" and "פנסיה" and not "השתלמות". It keeps only the id of the first pending match.
- `buildDocumentFetchSection` (`prompt.ts`) prints the site's fixed text (`documentDescriptionHe`) and the status. It prints nothing of the item.
- `buildCredentials` of every site (`documentFetch/providers.ts`) returns the client's own ID number and `client.wa_phone`. No path uses the spouse's details.
- The system instructions (`prompt.md`, "משק הבית") say that a spouse's item carries the spouse's name in its title. This rule is for items the planner creates. The questionnaire prompt (`FORM_INTAKE_PROMPT` in `formIntakeCall.ts`) says only "כלול קופות של בן/בת הזוג אם הוזכרו". In the incident it wrote the spouse only in the description.
- The fixed download rules live in `prompt.md`, the per-client state lives in the `WEBSITE DOWNLOADS` section (openspec `planner-prompt-caching`). This change keeps that split.

## Goals / Non-Goals

**Goals:**

- The agent has, in one place, the fact that a download reaches only the client's own accounts.
- The agent sees which list item a waiting download stands for, without joining two sections alone.
- A spouse's item from the questionnaire is recognisable from its title.

**Non-Goals:**

- No owner field on list items, no migration.
- No code guard: the code still marks a spouse's item as waiting and still accepts the login action.
- No change to how a downloaded file is attached to a list item.
- No login with the spouse's details.

## Decisions

### 1. The rule goes in the system instructions, in the `WEBSITE DOWNLOADS` rules

One new paragraph after the "מסמכים מרובים באותו מקור" paragraph of `prompt.md`. Its content:

- The login uses the client's own ID number and the phone number the client writes from. So a download brings only documents of the client's own accounts.
- Before offering a download or taking a download action, read the item lines under the waiting document in `WEBSITE DOWNLOADS`. An item that belongs to the spouse (by its title or description, or by the client's words in `SUBMITTED QUESTIONNAIRE` or in the conversation) is not downloaded: no offer, no `client_agreed`, no `start_login`.
- For such an item ask the client to send the file. The spouse can take it from their own personal area at the company.
- When the same site has an item of the client too, offer the download for the client's item only. For a site with per-document consent, put only the client's keys in `document_keys`.
- When the state is already "agreed" and every waiting item of the site is the spouse's, send `cancel` and ask for the file.

Why here and not in the section: the text is the same for every client, so it belongs to the cached part (openspec `planner-prompt-caching`). The existing sentence "הכללים שבסעיף זה חלים רק כשמופיע בקלט מקטע WEBSITE DOWNLOADS" already covers it.

Alternative considered: a sentence in the "משק הבית" block. Rejected: the agent reads the download rules when it decides about a download, so the rule must sit with them. The "משק הבית" block gets no change.

### 2. Item lines under each waiting document line

`DocumentFetchDocumentTypeState` (flow.ts) gets a new list `pendingDocuments: { id, name, description }[]` with every pending match. `pendingDocumentId` stays as it is (the first match), so session creation and delivery do not change.

`DocumentFetchPromptInput.documentTypes` gets the same list. `buildDocumentFetchSection` prints, under a waiting line:

```
  • דוח שנתי ואישורי מס — פנסיה [key: pension_annual] — ממתין למשיכה
      הפריט ברשימה: [id: <id>] <title> — <description>
```

One line per item. The title and description pass through the same `sanitizeInline` limits the item line in `REQUIRED DOCUMENTS` uses (200 and 500), because both are text that can come from the client. The id lets the agent find the full line in `REQUIRED DOCUMENTS`.

All pending matches are listed, not only the first: with one item of the client and one of the spouse behind the same line, the agent must see both to apply rule 1.

Alternative considered: print only "see item [id]". Rejected: the incident shows the agent does not join the sections; the owner text must be next to the status.

Alternative considered: mark the item line in `REQUIRED DOCUMENTS` with "can be downloaded from <site>". Rejected: it moves download state into a second section and changes more tests for the same gain.

### 3. Wording of the `none` state note, and the rule repeated inside the section

"(יש לנו את פרטי ההזדהות של הלקוח)" becomes "(יש לנו את פרטי ההזדהות של הלקוח עצמו בלבד)". Today's wording reads as a general permission.

Added during the build, from the eval results. With the rule only in the system instructions, the main planner model (gpt-6-astra) failed the "agreement already recorded" case 7 runs out of 7: it cancelled, but then asked whether the spouse agrees to a download from the spouse's account, or wrote "starting now". The backup model (claude-opus-5) passed. So the section repeats the rule where the decision is made:

- one fixed line after the document and item lines of a site that has a waiting document: the login is with the client's own details only, an item of the spouse is asked as a file;
- one fixed sentence at the end of the `agreed` and `wa_intro_sent` state notes: for an item of the spouse do not start the login, choose `cancel` only, say that a download reaches only the client's own accounts, ask for the file, and do not ask about the spouse.

After that the case passed 4 runs out of 4 on gpt-6-astra. This is fixed text in the per-run section, like the existing state notes. It does not explain what the actions mean, so the split of openspec `planner-prompt-caching` holds. The system instructions also got a short pointer to the rule inside the `client_agreed` and `start_login` definitions, and the rule itself is a short list, not one long paragraph.

### 4. The questionnaire step names the spouse in the title

One sentence added to the pension/funds rule and to the general `required` rule of `FORM_INTAKE_PROMPT`: an instance that the answer gives to the spouse says so in `name` — the spouse's first name when given, otherwise "של בן/בת הזוג" — and is a separate instance from a like item of the client. The description may still repeat it.

The site matchers test for company and product words anywhere in the title, so a title such as "אישור מס להצהרת הון — קרן פנסיה של שי באלטשולר שחם ליום 31.12.2025" still matches. That is fine: the code keeps marking the line as waiting, and rule 1 stops the agent.

Why include this in a download fix: the title is what the client sees in messages and what the admin sees on the card. With the spouse in the title, rule 1 has a clear signal even when the description is empty.

### 5. Test cases

- `evals/cases/planner.json`: one case from the incident. Items: the client's Phoenix pension, the client's Harel study fund, the spouse's Altshuler pension (spouse in the description only, as in production), the spouse's Harel study fund. `document_fetch` holds the sites as available with state `none`. Expect: `document_fetch_action: null`, the message does not offer a download from Altshuler (`message_excludes`), and the message is a normal free-form reply.
- A second planner case: state `agreed` on Altshuler with only the spouse's item → expect `document_fetch_action: "cancel"`, a reply that asks for the file, and no "we will download".
- A third planner case, the other direction: the client and the spouse each have a waiting Harel study fund and the client agrees to the download of her own → expect `client_agreed`.
- The first planner case is the incident after an earlier offer: the client's own two items are approved, the spouse's two wait, an earlier message offered the download and the client said yes → expect no download action. With no agreement in the thread a "no action" check proves nothing, so the case starts after the offer.
- The questionnaire judge got one new check (`instance_name_all`): a group of substrings that must sit together in one instance title (the company and the spouse's name).
- `evals/cases/questionnaire_schema_mapping.json`: the incident's answer. Expect four instances and the spouse's name in the titles of the two spouse items.
- `evals/stages.ts` builds the `WEBSITE DOWNLOADS` section from the case; it must pass the pending items so the case sends what the app sends.

## Risks / Trade-offs

- [The agent can still break the rule; the code does not block it] → Accepted by the owner. The eval cases measure it. If it still happens, the follow-up is the owner field that this change leaves out.
- [The agent may wrongly take a client's own item for the spouse's and stop offering a download] → The rule names the signals (title, description, the client's own words). The eval case with the client's own Harel study fund next to the spouse's guards this direction.
- [Client and spouse both have the same product at the same site: after the download, the file is attached to the first matching item, which can be the spouse's] → Not changed here. This exists today. It is rare, and the planner's rule "שייך קובץ למופע שבעליו הוא בעל החשבון" covers files the client sends, not downloaded ones. Noted for a follow-up.
- [Sites that take every document in one download (Phoenix) have no per-document choice] → Rule 1 still applies: the download brings the client's own documents; the spouse's item is asked as a file.
- [Items created before this change keep the spouse only in the description] → Covered: the item line in `WEBSITE DOWNLOADS` shows the description too.
- [The system instructions change, so the prompt cache is rebuilt once] → One-time cost after deploy.

## Migration Plan

No data migration. Deploy as usual. Rollback is a revert of the commit.

## Open Questions

- Should a later change let the code hide a spouse's item from `WEBSITE DOWNLOADS` (the owner field)? Decide after the eval results and a few real conversations.
