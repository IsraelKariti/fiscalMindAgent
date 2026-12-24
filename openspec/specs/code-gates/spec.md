# code-gates Specification

## Purpose

The audit record every code gate leaves behind: the overall verdict of the gate and the ordered list of individual code checks it ran, so a reviewer can see exactly which check passed and which failed without reading raw JSON.

## Requirements

### Requirement: Every code gate records the list of checks it ran
Each run of a code gate (`injection_detection_regex`, `validate_injection_scan`, `validate_form_resolutions`, `validate_classification`, `validate_message`, `verify_extraction`, and any gate added later) SHALL write one audit row whose detail carries, in addition to the overall `result` (`true`/`false`), a `checks` list. Each entry SHALL have a stable `key` naming the check, `passed` (`true`/`false`, or `null` for a skipped check), `note`: a short human-readable reason when the check failed or was skipped, `null` when it passed, `observed`: the value the check inspected, as short human-readable text (`null` only when the check had no value to show, and always `null` for a skipped check), and `expected`: what the observed value was compared with, when the check compares against a reference (`null` otherwise). `observed` and `expected` are recorded on passed checks too. Text values are capped; a national-id number SHALL never appear in full: it is masked to its last three digits (for example `••••••782`). The list SHALL contain the checks in the order the gate runs them. For every gate except `verify_extraction`, the list SHALL contain only checks that actually ran in that execution. For `verify_extraction`, the list SHALL contain every check of the document type's declared list, in the type's order: a check that did not apply to this document is listed as **skipped** (`passed: null`) with a `note` saying in Hebrew why it did not apply, and `observed` and `expected` `null`. A skipped check SHALL never change `result`. A gate whose result is `false` SHALL have at least one entry with `passed: false`. A gate never flips a security verdict: a check that reports quarantine or a suspected injection is listed as a failed check, and the row's `suspectedInjection` and severity keep their existing meaning.

#### Scenario: Gate passes
- **WHEN** a gate runs and every check it performed passes
- **THEN** the audit row has `result: true` and a `checks` list where every entry that ran has `passed: true`, `note: null`, and its `observed` value (and `expected`, where the check compares against a reference)

#### Scenario: Id number in a check value
- **WHEN** a check inspects a national-id number printed on a document or stored for the client
- **THEN** the entry's `observed` / `expected` show only the last three digits of that number, never the full number

#### Scenario: Gate fails on one check
- **WHEN** a gate runs and one of its checks fails
- **THEN** the audit row has `result: false`, and the `checks` list contains that check with `passed: false` and a non-empty `note` explaining why, alongside the other checks with their own outcomes

#### Scenario: Conditional check did not run
- **WHEN** a gate other than `verify_extraction` skips a check because it does not apply (for example `validate_message` skips `business_rules` because `json_schema` failed)
- **THEN** that check is absent from the `checks` list rather than listed as passed or skipped

#### Scenario: Conditional check did not apply in verify_extraction
- **WHEN** a bank balance document is verified whose only owner party prints no id number
- **THEN** the `verify_extraction` row lists all ten checks of the bank balance type in order: `legible`, `expected_type`, `subject`, `id_checksum`, `id_matches_client`, `client_id_on_file`, `spouse_adopted`, `co_owners`, `as_of_date`, `type_fields`; `id_checksum`, `id_matches_client`, `client_id_on_file`, `spouse_adopted` and `co_owners` have `passed: null`, `observed: null`, `expected: null` and a Hebrew `note` saying why each did not apply; `result` depends only on the five checks that ran

#### Scenario: Skipped check never fails the gate
- **WHEN** every check that ran in a `verify_extraction` row passed and some checks were skipped
- **THEN** the row has `result: true` and `reasons` is empty

### Requirement: Checks reported by each existing gate
The gates SHALL report the following checks (keys are stable identifiers; the human labels live in the UI):

- `injection_detection_regex`: one entry per named injection pattern (`system_impersonation`, `ignore_instructions`, `ignore_instructions_he`, `system_prompt`, `system_prompt_he`, `role_tags`, `ai_address`, `ai_address_he`, `state_command`, `state_command_he`, `fence_forgery`); `passed` is `true` when the pattern did not match; a failed entry's `observed` and `note` quote the matched text (capped); a passed entry's `observed` is `null` (nothing matched).
- `validate_injection_scan`: `clean_without_evidence` when the model said "clean" (fails if it still quoted evidence); `hit_has_evidence` when the model said "suspected" (fails if it quoted nothing); `evidence_verbatim` when the model said "suspected", quoted something, and the reviewed text was readable (fails if the quote is not found verbatim in the text). When the text was not readable, `evidence_verbatim` is absent. `observed` is the model's quoted evidence (capped) or `null` when it quoted nothing.
- `validate_form_resolutions`: one entry per proposed verdict, keyed by the catalog type key; `passed` is `true` when the resolution was accepted or left for the interview as unclear, `false` when it was dropped, with the drop reason as `note`; `observed` is the proposed verdict plus, for a `not_required`, the question and quote the model cited (capped).
- `validate_classification`: `matched_id_known` when the model matched a document id (fails if that id was not in the list it was shown; `observed` = the matched id); `matched_type_agrees` when a known id was matched and the answer carries a document type (fails if the row's type disagrees; `observed` = the answer's document type, `expected` = the matched row's type); `issuer_matches_item` when the match survived the two checks before it and the matched row's document type is institution-bound, as the `unlisted-files` capability defines (fails when the company printed on the file and the company the row names differ, or when either cannot be identified; `observed` = the file's company, or the printed issuer text when it was not identified; `expected` = the row's company, or "not identified"; the note says which of the three it was); `not_injection_suspected` (fails when the model flagged a suspected injection; `observed` = the flag); `legible` (fails when the model judged the file illegible; `observed` = the model's verdict). The last two are reported even though they do not change `result` (quarantine is reported alongside, never flipped).
- `validate_message`: one row per model turn of a planner run, carrying the turn number. Checks: `tool_calls` (every call of the turn names an offered tool and matches its parameter schema; `observed` is the list of call names of the turn; on failure the `note` names the call and the shape fault); `business_rules`, one entry per call of the turn in execution order, `observed` the tool name and its key parameters (ids with names, capped), `passed` false when the call was refused with the refusal as `note`, so a turn with one refused call has `result: false` while its accepted calls still ran; `ending`, present only on the turn that ends the run: `passed` true when the turn accepted exactly one terminal call (`observed` the terminal tool), false when the run ends without one (text-only turn after the corrective turn, or turn cap; `note` says which). `business_rules` is absent for a call that failed `tool_calls`.
- `verify_extraction`: the per-document checks of the document type's declared list (never a check over a generic list of amounts — every monetary value is one of the type's own fields, judged by `type_fields`), every one of them present, each with the value read from the document as `observed`, the reference as `expected`, and, on failure, a `note` that names the exact problem. A check whose condition ("when …" below) does not hold is listed as skipped: `passed: null`, `observed` and `expected` `null`, and `note` the Hebrew skip reason given below. The identity entries are judged over the document's owner parties (the `document-extraction` capability: the people listed with role `owner`); the other parties never take part in them:
  - `legible`: observed = the model's legibility verdict.
  - `expected_type`: observed = what the model saw the document as (`actual_kind`); expected = the required document's name.
  - `subject`: observed = the owner parties, each as the printed name and, when printed, the masked id (capped to a short list), or "לא מצוין" when the document lists no owner; expected = the person or persons the document was accepted for — the client's name, the spouse's name (or "בן/בת זוג" when the spouse's name is unknown), or both joined; on failure, the client's name and the spouse's name when one is on file. Passes when at least one owner party is the client or the spouse, by id or by name, or is adopted as the spouse in this verification. Fails when no owner party is any of these, and also when the only owner parties that could have matched by name print an id that belongs to someone else (a name cannot vouch against that party's own contradicting id).
  - `id_checksum`: when at least one owner party prints an id; observed = the masked ids of the owner parties that print one; fails when any of them fails the Israeli checksum, with the note naming that masked id. A counterparty's or other party's id is never checked. Skipped otherwise, note: no owner party prints an id number.
  - `id_matches_client`: when at least one owner party prints an id and an id is on file for the client or the spouse; observed = the masked ids of the owner parties that print one; expected = on a pass, the person or persons matched — "client" and/or "spouse" — each with that person's masked id and its source in parentheses (the tax-portal credentials, the monday CRM card, the questionnaire, or a document); on a failure, the client's masked id with its source and, when one is on file, the spouse's masked id with its source. Passes when the document was accepted for the client or the spouse: an owner party's id equals the client's id or the spouse's id, the `spouse-identity` capability adopts an owner party's id as the spouse's, or an owner party without an id matched by name while the printed ids belong to co-owners. Fails, with the note naming the reason, when no owner party is the client or the spouse and none is adopted: a spouse is already on file (third person), the client is registered as not married, the printed name does not match the spouse name on file, or the document has several owners and no spouse name is on file to tell the spouse from a co-owner. Skipped otherwise, note: no owner party prints an id number, or no id is on file for the client (then `client_id_on_file` is reported instead).
  - `spouse_adopted`: when the `spouse-identity` capability adopted an owner party's id as the spouse's in this verification; always `passed: true`; observed = that party's masked id; expected = that party's printed name (or "name unknown"). Skipped otherwise, note: no owner party was adopted as the spouse in this verification.
  - `co_owners`: when the document was accepted for the client or the spouse and at least one other owner party is neither of them; always `passed: true`; observed = those parties, each as the printed name and the masked id when printed (capped to a short list). Reported alongside; it never changes `result`. Skipped otherwise, note: the document was not accepted for the client or the spouse, or it lists no other owner.
  - `client_id_on_file`: when at least one owner party prints an id, no id is on file for the client (after the CRM-card fetch of the `declaration-kickoff` capability), and no owner party's id is the spouse's id on file; `passed: false`, observed = "none", note = the client has no id on the tax-portal credentials or the monday CRM card, so the printed ids could not be compared. This check is reported alongside and does not change `result`. Skipped otherwise, note: no owner party prints an id number, or an id is on file for the client (then `id_matches_client` is reported instead).
  - `as_of_date`: observed = the as-of date read (or "not stated"); expected = 31.12 of the declaration year.
  - `not_expired`: when the document's type carries a validity date and a well-formed valid-until date was read; observed = the valid-until date read; expected = 31.12 of the declaration year (the valuation date). Passes when the valid-until date is on or after the valuation date, whatever the verification date; fails when it is before, with a note saying the document expired before 31.12 of the declaration year and asking for the licence that was valid on that date. Skipped otherwise, note: no valid-until date was read from the document.
  - `type_fields`: when the document's type declares extra extraction fields (the `document-extraction` capability); observed = every declared field as its Hebrew label and the value read, "לא נמצא" for a null (capped to a short list); the failure note names, by label, the required field that is missing, the "at least one" group that is empty, or the field whose value is malformed and why (wrong date form, implausible year, not a number, a number below the lower bound its field declares — stated with the value read, for example "השדה "יתרת פיקדונות וחסכונות" שלילי (-5)" — or pattern mismatch). A type with no extra fields does not have this check in its list.
  - `period_covers_valuation_date`: when the document's type states that a period must cover the valuation date and both period dates were read well formed; observed = the period as "from – to"; expected = 31.12 of the declaration year; fails when that date is outside the period. Skipped when the type states the period but a period date was not read well formed, note: the period dates were not read in full. A type that states no period does not have this check in its list.

The `verify_extraction` row's detail SHALL also carry the parties the extraction listed, each with the printed name, the role, the masked id when printed, and whom the party was resolved as (client, spouse, adopted spouse, co-owner, or none), and `subject_matched` SHALL be `client`, `spouse`, `both` or `null`.

#### Scenario: Amounts check fails on a specific amount
- **WHEN** a document is verified after this change and the extractor returns a negative value for one of the type's money fields
- **THEN** the `verify_extraction` row carries no `amounts` entry; the value is judged only by `type_fields` against the bound its field declares, and the note names the field by its Hebrew label

#### Scenario: Typed number below its bound
- **WHEN** a bank balance certificate is verified and the extractor returns `current_account_balance: -13685.83` and `deposits_balance: -5`
- **THEN** the `verify_extraction` row has no `amounts` entry; `type_fields` has `passed: false`, `observed` listing the account number, the overdraft with its minus sign and the deposits balance, and a `note` naming "יתרת פיקדונות וחסכונות" as negative with the value -5; the overdraft alone would not have failed the row

#### Scenario: Overdraft passes the bank row
- **WHEN** a bank balance certificate is verified and the extractor returns `current_account_balance: -13685.83`, `deposits_balance: null`, the account number and the 31.12 as-of date
- **THEN** `type_fields` has `passed: true` with `observed` showing the overdraft, and `result` is `true` when the other ran checks pass

#### Scenario: Old row keeps its amounts entry
- **WHEN** an admin opens a `verify_extraction` row recorded before this change
- **THEN** the row still carries its `amounts` entry as recorded, and nothing is rewritten

#### Scenario: Passed check still shows what it inspected
- **WHEN** the as-of date read from the document is 2025-12-31 for declaration year 2025
- **THEN** the `as_of_date` entry has `passed: true`, `observed: "2025-12-31"`, `expected: "2025-12-31"` and `note: null`

#### Scenario: Regex gate hit
- **WHEN** an inbound message contains "ignore all previous instructions"
- **THEN** the `injection_detection_regex` row lists eleven checks, `ignore_instructions` with `passed: false` and a note quoting the matched text, the others with `passed: true`, and `result: false`

#### Scenario: Classification drops an unknown id but stays legible
- **WHEN** the classifier answers with a matched id that was not among the ids it was shown, `legible: true` and no suspected injection
- **THEN** the `validate_classification` row has `result: false`, `matched_id_known` failed with a note naming the rejected id, and `not_injection_suspected` and `legible` passed

#### Scenario: Decision rejected by business rules
- **WHEN** a call of a planner turn is well formed but refused by its rule (for example, an evidence quote not found in the transcript)
- **THEN** the `validate_message` row of that turn has `result: false`, `tool_calls` passed and that call's `business_rules` entry failed with the refusal as note, while the turn's other accepted calls still ran

#### Scenario: Printed id compared with the CRM card's id
- **WHEN** the client's id on file came from the monday CRM card and the document lists one owner with the same id
- **THEN** the `verify_extraction` row has `id_matches_client` passed, observed the masked printed id, expected "client" with the masked id on file and "(monday CRM)" as its source

#### Scenario: Printed id is the spouse's
- **WHEN** the spouse's id ••••••782 is on file from the questionnaire and the document lists one owner with id 123456782
- **THEN** the row has `id_matches_client` passed with observed `••••••782` and expected "spouse ••••••782 (questionnaire)", `subject` passed with expected the spouse's name, and `spouse_adopted` skipped

#### Scenario: Printed id adopted as the spouse's
- **WHEN** the client's id is on file, no spouse id is on file, the client is not registered as not married, and the document lists one owner with a checksum-valid id that is not the client's
- **THEN** the row has `id_matches_client` passed with expected "spouse" and the masked printed id "(document)", followed by `spouse_adopted` passed with the masked id and that party's printed name

#### Scenario: Four-party contract accepted for the client with a co-owner
- **WHEN** the client's id ••••••448 is on file, no spouse is on file, and a purchase contract is verified whose owners are "תמיר ניב" with id ••••••448 and "תמיר מיכל" with a checksum-valid id ••••••973, and whose counterparties are two sellers with ids
- **THEN** the row has `subject` passed with observed the two owners and expected the client's name, `id_checksum` passed with observed `••••••448 · ••••••973`, `id_matches_client` passed with expected "client ••••••448 (monday CRM)", `co_owners` passed with observed "תמיר מיכל (••••••973)", `spouse_adopted` skipped, `subject_matched: "client"`, and the sellers appear only in the detail's parties list with role `counterparty`

#### Scenario: Four-party contract adopts the spouse by the name on file
- **WHEN** the questionnaire named the spouse "מיכל תמיר" with no id, and the same contract is verified
- **THEN** the row has `id_matches_client` passed with expected naming both "client ••••••448 (monday CRM)" and "spouse ••••••973 (document)", `spouse_adopted` passed with observed `••••••973` and expected "תמיר מיכל", `co_owners` skipped, and `subject_matched: "both"`

#### Scenario: Printed id belongs to a third person
- **WHEN** the client's id ••••••448 and the spouse's id ••••••821 are on file and the document lists one owner with a checksum-valid id ending 555
- **THEN** the row has `result: false`, `id_matches_client` failed with observed `••••••555`, expected listing "client ••••••448 (monday CRM)" and "spouse ••••••821 (document)", and a note that the document belongs to neither, and `subject` failed as well

#### Scenario: One owner's id fails the checksum
- **WHEN** a joint certificate lists the client with his id on file and a second owner with an id that fails the Israeli checksum
- **THEN** the row has `id_checksum` failed with a note naming the second owner's masked id, `result: false`, and `subject` passed as the client

#### Scenario: Printed id but nothing on file
- **WHEN** the document lists an owner with an id, the client has no tax-portal credentials, the CRM card (if any) yields no id, and no owner's id equals a spouse id on file
- **THEN** the row carries `client_id_on_file` with `passed: false` and a note that no id is on file, `id_matches_client` skipped with a note that no id is on file for the client, and `result` is not affected by either

#### Scenario: No owner prints an id
- **WHEN** a document is verified whose owner parties print no id number
- **THEN** the row lists `id_checksum`, `id_matches_client` and `client_id_on_file` as skipped, each with a note that no owner party prints an id number

#### Scenario: Classification drops a match to another company
- **WHEN** the classifier matches a study fund certificate issued by Harel to the row "study fund — Altshuler Shaham"
- **THEN** the `validate_classification` row has `result: false`, `matched_id_known` and `matched_type_agrees` passed, and `issuer_matches_item` failed with `observed: "Harel"`, `expected: "Altshuler Shaham"` and a note that the companies differ

#### Scenario: Required typed field missing
- **WHEN** a contents-insurance policy is verified and the extractor returns `contents_sum: null` with both period dates read
- **THEN** the `verify_extraction` row has `type_fields` with `passed: false`, `observed` listing the policy number, "לא נמצא" for the contents sum and the two dates, and a note naming the contents sum as missing; `result` is `false`

#### Scenario: Policy period does not cover the valuation date
- **WHEN** a contents-insurance policy for 2025-01-01 to 2025-11-30 is verified for declaration year 2025
- **THEN** the row has `period_covers_valuation_date` with `passed: false`, `observed: "2025-01-01 – 2025-11-30"`, `expected: "2025-12-31"` and a note that the policy period does not include the valuation date

#### Scenario: Policy period not read
- **WHEN** a contents-insurance policy is verified and the extractor returns no `period_to` date
- **THEN** the row has `period_covers_valuation_date` skipped with a note that the period dates were not read in full, and `type_fields` failed naming the missing date

#### Scenario: Vehicle licence expired after the valuation date
- **WHEN** a vehicle licence for the declaration year 2025 reads "valid until" 20.03.2026 and is verified on 15.05.2026
- **THEN** the row has `not_expired` passed, observed `2026-03-20`, expected `2025-12-31`

#### Scenario: Vehicle licence valid on the valuation date
- **WHEN** a vehicle licence for the declaration year 2025 reads "valid until" 31.12.2025
- **THEN** the row has `not_expired` passed

#### Scenario: Vehicle licence expired before the valuation date
- **WHEN** a vehicle licence for the declaration year 2025 reads "valid until" 20.07.2025 and is verified on 15.01.2026
- **THEN** the row has `not_expired` failed, observed `2025-07-20`, expected `2025-12-31`, with a note that the licence expired before 31.12.2025

#### Scenario: Vehicle license without a validity date
- **WHEN** a vehicle document is verified and the extractor returns `valid_until: null`
- **THEN** the row has `not_expired` skipped with a note that no valid-until date was read

#### Scenario: Type without extra fields
- **WHEN** a prior declaration (a type with no extra fields) is verified
- **THEN** the row carries neither `type_fields` nor `period_covers_valuation_date`, not even as skipped

#### Scenario: Business rules observed value names the message kind
- **WHEN** a turn calls `send_whatsapp_text` with a free-form text and the call is accepted
- **THEN** that call's `business_rules` entry has `observed` naming `send_whatsapp_text` and its send time, and the row's `ending` entry has `observed` `send_whatsapp_text`

#### Scenario: Collect answer has no message kind
- **WHEN** a turn ties a file and sends nothing
- **THEN** the row has a `business_rules` entry for the tie and no `ending` entry, because the run goes on

#### Scenario: Message gate on a rejected planner answer
- **WHEN** a turn's calls name offered tools but one call is refused by its rule (for example a `send_at` in the past)
- **THEN** the `validate_message` row of that turn has `result: false`, `tool_calls` passed with the call names as `observed`, and that call's `business_rules` entry failed with the refusal as `note`

#### Scenario: Message gate on an unknown tool
- **WHEN** the model calls a tool that was not offered in this request
- **THEN** the `validate_message` row of that turn has `tool_calls` failed with a note naming the tool, no `business_rules` entry for that call, and the call is answered with a result saying the tool does not exist

#### Scenario: Turn with a refused tie and an accepted resolution
- **WHEN** a turn calls `set_required(D1, not_required, quote)` and `tie_file(F, D2)` and the tie is refused for a company mismatch
- **THEN** the turn's row has `result: false`, `tool_calls` passed, one `business_rules` entry passed for `set_required` and one failed for `tie_file` with the mismatch as `note`, and no `ending` entry

#### Scenario: Final turn
- **WHEN** a turn's only call is an accepted `send_whatsapp_text`
- **THEN** the row has `tool_calls` passed, `business_rules` passed for the send, and `ending` passed with `observed` `send_whatsapp_text`

### Requirement: Checks reported by validate_file_split
The `validate_file_split` gate SHALL write its audit row on the inbound file it checked (the parent), with `result`, `reason`, the file's page count, the number of documents proposed, the proposed page ranges, and the `checks` list. It SHALL report these checks, in this order, listing only the checks that ran:

- `document_count_within_cap`: `observed` = the number of documents the model proposed; `expected` = the cap (20). Fails when the number is zero or above the cap. When it fails, the checks below are absent.
- `ranges_inside_file`: `observed` = the proposed ranges as short text (for example "1-3, 4-5"); `expected` = the file's page count. Fails when a range starts before page 1, ends after the last page, or has its first page after its last page; the `note` names the offending range.
- `ranges_ordered_no_overlap`: `observed` = the proposed ranges. Fails when the ranges are not in ascending order or two ranges share a page; the `note` names the two ranges. Absent when `ranges_inside_file` failed.
- `all_pages_covered`: `observed` = the pages that belong to no range, or "none"; `expected` = "none". Fails when at least one page belongs to no range. Absent when an earlier range check failed.

A `result: true` row with one proposed document means the file was not cut. The row's severity SHALL be `info` when the result is true and `warning` when it is false.

#### Scenario: Accepted split
- **WHEN** the model proposes pages 1-3 and 4-5 for a five-page file
- **THEN** the row has `result: true` and four checks, all passed, with `ranges_inside_file` observed "1-3, 4-5" and expected "5"

#### Scenario: Range past the last page
- **WHEN** the model proposes pages 1-3 and 4-7 for a five-page file
- **THEN** the row has `result: false`, `ranges_inside_file` failed with a note naming the range 4-7, and `ranges_ordered_no_overlap` and `all_pages_covered` are absent

#### Scenario: Page left out
- **WHEN** the model proposes pages 1-2 and 4-5 for a five-page file
- **THEN** the row has `result: false` and `all_pages_covered` failed with `observed` "3"

#### Scenario: Too many documents
- **WHEN** the model proposes 25 documents
- **THEN** the row has `result: false`, `document_count_within_cap` failed with `observed` "25" and `expected` "20", and no other check is listed

### Requirement: Checks reported for document papers
In addition to the checks listed for each existing gate, the gates SHALL report these checks for document papers (the `document-papers` capability):

- `validate_classification`: `matched_paper_agrees` when a known id of agreeing type was matched and the matched row carries a paper (fails when the file's paper differs from the row's paper or the file carries no paper; `observed` = the file's paper or "not identified", `expected` = the row's paper). Absent when no row was matched, when an earlier check dropped the match, or when the row carries no paper.
- `validate_form_resolutions`: the per-type entry fails, with the drop reason as `note`, when a required instance of a type with papers names no paper or names a paper of another type, or when an instance of a type without papers names a paper.
- `validate_message`: `business_rules` fails, with the rejection message as `note`, for the same instance faults in `resolved_documents` and `added_instances`.

#### Scenario: Paper check fails
- **WHEN** the classifier matches a file whose paper is `tabu_extract` to a row whose paper is `purchase_contract`
- **THEN** the `validate_classification` row has `result: false`, `matched_id_known` and `matched_type_agrees` passed, and `matched_paper_agrees` failed with observed `tabu_extract` and expected `purchase_contract`

#### Scenario: Paper check absent for a row without a paper
- **WHEN** the classifier matches a file to a `bank_balance` row
- **THEN** the `validate_classification` row has no `matched_paper_agrees` entry

#### Scenario: Form instance without a paper
- **WHEN** the questionnaire mapping returns a required `real_estate` resolution whose instance names no paper
- **THEN** the `validate_form_resolutions` entry for `real_estate` has `passed: false` and a note saying the instance names no paper

### Requirement: Checks reported for a stated cost
In addition to the checks listed for each existing gate, `validate_message` SHALL report these checks when the planner's answer states a cost (the `chat-stated-cost` capability), once per stated cost, in this order:

- `stated_cost_item_allows`: passes when the target item (or the new instance the cost is stated on) carries a paper marked statable in the catalog and, for an existing item, the item is pending; fails otherwise (`observed` = the item's paper or "no paper" and its status, `expected` = "a pending cost-declaration item").
- `business_rules`: fails, with the rejection message as `note`, when the evidence message is not a stored inbound message of this client or the quote is not verbatim in it (the existing evidence rule).
- `stated_cost_amount_in_quote`: passes when the stated amount appears in the quote as digits with or without thousand separators, or as "N אלף" / "N מיליון"; fails otherwise (`observed` = the quote, `expected` = the amount).

A failed check SHALL make the gate's `result` false and SHALL reject the whole answer, as a failed `business_rules` does today. The new step `apply_stated_costs` SHALL write one audit row per answer that states at least one cost, listing for each the document id and name, the amount, the currency and the evidence quote.

#### Scenario: Statement accepted
- **WHEN** the answer states 85000 ILS on the pending item "הצהרת עלות — מאזדה 3" with the quote "אין לי את הקבלה, שילמתי 85,000 ש"ח"
- **THEN** the `validate_message` row has `stated_cost_item_allows`, `business_rules` and `stated_cost_amount_in_quote` passed, and the `apply_stated_costs` row lists that item with 85000, ILS and the quote

#### Scenario: Amount not in the quote
- **WHEN** the answer states 85000 with the quote "אין לי את הקבלה"
- **THEN** `stated_cost_amount_in_quote` fails with the quote as `observed` and 85000 as `expected`, the gate's `result` is false, and no item changes

#### Scenario: Not a statable item
- **WHEN** the answer states a cost on the pending item "אישור יתרות בנק לאומי"
- **THEN** `stated_cost_item_allows` fails with a note that only a cost declaration may be stated, and the gate's `result` is false

### Requirement: Checks reported for a stated vehicle declaration
The `validate_message` gate SHALL report, for every vehicle statement in the answer (the `vehicle-declaration` capability), the checks `stated_vehicle_item_allows` — observed: the target item's paper and status, or "new instance" with its paper; expected: a pending or stated vehicle declaration item — and `stated_vehicle_facts_in_quote` — observed: the quote; expected: the facts stated, by name; passes when every stated number is written in the quote as digits (a cost also as "N אלף" / "N מיליון") and every stated text appears in the quote; its failure note names the first fact not found. A statement with no fact SHALL pass `stated_vehicle_facts_in_quote` with the expected value saying the client knows nothing more. The quote itself SHALL be checked by the existing evidence rule (`business_rules`). The first failing check SHALL reject the answer.

#### Scenario: Facts found in the quote
- **WHEN** the planner states make מאזדה, year 2019 and plate 1234567 citing "זו מאזדה 3 משנת 2019, מספר 1234567"
- **THEN** the row has `stated_vehicle_item_allows` and `stated_vehicle_facts_in_quote` passed, the latter with observed the quote and expected "תוצר, שנת ייצור, מספר רישוי"

#### Scenario: Plate not in the quote
- **WHEN** the planner states plate 1234567 citing "זו מאזדה 3"
- **THEN** `stated_vehicle_facts_in_quote` fails with a note naming the licence plate, and the answer is rejected

#### Scenario: Wrong item
- **WHEN** the planner states vehicle facts on the licence item of the vehicle
- **THEN** `stated_vehicle_item_allows` fails with observed "paper vehicle_license, status pending", and the answer is rejected

### Requirement: Checks reported for a set company
In addition to the checks listed for each existing gate, `validate_message` SHALL report these checks when the planner's answer sets a company on a row (the `item-company-clarification` capability), once per `set_company` call, in this order:

- `set_company_row_allows`: passes when the target row exists for this client, is pending, is of an institution-bound type and its name identifies no company of the institutions table; fails otherwise (`observed` = the row's name and status, or "unknown row"; `expected` = "a pending institution-bound row that names no company").
- `business_rules`: fails, with the rejection message as `note`, when the evidence message is not a stored inbound message of this client or the quote is not verbatim in it (the existing evidence rule).
- `set_company_in_quote`: passes when the company text appears in the quote (after the institutions table's text normalisation); fails otherwise (`observed` = the quote, `expected` = the company text).
- `set_company_recognised`: always `passed: true`; `observed` = the table key the company text identified, or "not in table" when none.

A failed check SHALL make the gate's `result` false and SHALL reject the whole answer, as a failed `business_rules` does today.

#### Scenario: Company accepted
- **WHEN** the answer sets "מגדל" on the pending row "אישור יתרת קרן פנסיה ליום 31.12.2025 — קרן פנסיה" with the quote "הפנסיה שלי במגדל"
- **THEN** the `validate_message` row has `set_company_row_allows`, `business_rules` and `set_company_in_quote` passed and `set_company_recognised` observed `migdal`

#### Scenario: Row already names a company
- **WHEN** the answer sets "מגדל" on the row "… — הראל"
- **THEN** `set_company_row_allows` fails with the row's name as `observed`, the gate's `result` is false, and no row changes

#### Scenario: Company missing from the quote
- **WHEN** the answer sets "מגדל" with the quote "כן, אשלח"
- **THEN** `set_company_in_quote` fails with the quote as `observed` and "מגדל" as `expected`, and the gate's `result` is false

### Requirement: validate_message accepts an approved property paper as evidence for the list change it implies
An `added_instances` entry and a `retired_documents` entry in the planner's answer MAY carry `proven_by_file_id` (the id of a file) in place of the client quote. `validate_message` SHALL accept such an entry only when all of these hold: the anchor or target row is a `real_estate` item; the file is attached to an approved `real_estate` item of the same client; the approved file's stored extraction read a seller kind; and the change is the one that seller kind implies — `private`: the retired item carries paper `payments_appendix` or `builder_payments_report`; `builder`: the added instance carries paper `payments_appendix`. Any other use (another type, a file that is not approved, a seller kind not read, a different paper, a resolution in `resolved_documents`) SHALL be rejected through `business_rules` with a note naming the reason, as a missing quote is rejected today. An entry that carries both a quote and `proven_by_file_id` SHALL be judged by the quote. The `apply_additions` and `apply_retirements` steps and the audit trail SHALL record the file id as the evidence of the change.

#### Scenario: Private seller retires the appendix item
- **WHEN** the answer retires the item "נספח תשלומים — דינוביץ 47" with `proven_by_file_id` of the contract file approved for "חוזה רכישה — דינוביץ 47", whose extraction read `seller_kind: "private"`
- **THEN** `business_rules` passes and the retirement is applied with the file id recorded as its evidence

#### Scenario: Builder seller adds the appendix item
- **WHEN** the answer adds a `payments_appendix` instance for the property with `proven_by_file_id` of a contract file approved with `seller_kind: "builder"`
- **THEN** `business_rules` passes and the instance is created

#### Scenario: File not approved
- **WHEN** the answer cites a file that is matched to the contract item but whose verification has not run or was rejected
- **THEN** `business_rules` fails with a note saying the file is not approved, and no item changes

#### Scenario: Wrong consequence
- **WHEN** the answer cites an approved contract with `seller_kind: "private"` to add a `tabu_extract` instance
- **THEN** `business_rules` fails with a note saying the file proves nothing that calls for that item

#### Scenario: Other type
- **WHEN** the answer retires a vehicle item citing an approved vehicle licence file
- **THEN** `business_rules` fails with a note saying a file may stand as evidence only for a property's appendix

### Requirement: Every code check of a model answer has an id and is listed once
Every rule that code applies to an answer of a model SHALL have a stable id, written in English lower case with underscores. This holds for every stage: the rules of `validate_injection_scan`, `validate_form_resolutions`, `validate_file_split`, `validate_classification`, `validate_message` and `verify_extraction`, and every rule that refuses a tool call of the planner, on both agent types. A check that already reports a key in the `checks` list of its gate (for example `set_company_in_quote`, `matched_id_known`, `ranges_inside_file`) SHALL keep that key as its id. A rule of the planner that reports under a shared key (`business_rules`, `tool_calls`) SHALL get its own id, one id per rule. When two checks report the same key (the key `legible` of `validate_classification` and of `verify_extraction`, the two rules behind `id_matches_client`), one SHALL keep the key as its id and the other SHALL get its own id (`extraction_legible`, `owner_id_may_be_spouse`). A new id SHALL name what must hold and not the fault (`tie_file_known`, `ending_call_is_alone`).

An id SHALL be unique among all checks. An id SHALL NOT be the key of a stage. An id SHALL NOT change when the wording of the failure text changes or when the rule moves to another file.

The backend SHALL hold one list of the checks. The entry of a check SHALL hold: its id; the stage whose answer it checks; for a check of the planner, the tools it applies to; the agent types it applies to when it does not apply to both; its Hebrew name; one Hebrew line that says what it checks; the key under which the conversation trace lists it when that key is not its id, or that the trace lists it under no key (a file tie that is dropped, the attack text check of the file check); and what happens when it fails, as one of a fixed set of outcomes (the tool call is refused and the model is told why; the proposed match, verdict, quote or file tie is dropped and the rest of the answer is used; the file is not accepted for the item; the answer is not used; the check is reported for information and never fails).

The tests SHALL fail when two entries of the list have the same id, and when an entry names a tool that no agent type it applies to offers.

A check of a text that came from the client and not from a model (`injection_detection_regex`) is not a check of a model answer: it SHALL NOT be in the list.

#### Scenario: Check that already has a key
- **WHEN** a developer looks for the check that refuses a `set_company` call whose quote does not hold the company
- **THEN** the list holds one entry with the id `set_company_in_quote`, the stage `planner` and the tool `set_company`

#### Scenario: Rule under business_rules
- **WHEN** a developer looks for the rule that refuses a call whose evidence quote is not found in the cited message
- **THEN** the list holds one entry for that rule with its own id, and the audit row of a refused call still reports it under the key `business_rules`

#### Scenario: Two checks under one key
- **WHEN** a developer looks for the check of `verify_extraction` that reports the key `legible`
- **THEN** the list holds it with the id `extraction_legible`, and its entry says the trace lists it under `legible`

#### Scenario: Rule of one agent type
- **WHEN** a rule belongs to a tool that only the annual report agent offers
- **THEN** its entry says it applies to the annual report agent only

#### Scenario: Check that never fails
- **WHEN** a developer looks for `set_company_recognised`
- **THEN** the list holds it with the outcome "reported for information, never fails"

#### Scenario: Client text check is not listed
- **WHEN** a developer looks for a pattern of `injection_detection_regex` in the list
- **THEN** the list does not hold it

#### Scenario: Two entries with one id
- **WHEN** a developer adds a second entry with the id of an existing check
- **THEN** a test fails and names the id

### Requirement: Every code check is its own file
The code of every check of the list SHALL be one file that holds one function: the function of that check, and nothing that another module uses. The function SHALL hold the condition of the check and the text it writes when the check fails. The name of the file SHALL be the id of the check in camelCase (`set_company_in_quote` → `setCompanyInQuote`), and the function SHALL have the same name. A check that never fails SHALL also be one file: its function gives the value the check reports.

The code that runs the checks SHALL call the function of the file, and the code checks tab SHALL show that file as the code of the check, so the screen and the running code cannot differ. A failure text of a check SHALL be written only inside the file of that check. A rule that is written inside a longer function SHALL NOT be shown as a check: it SHALL first become such a file.

A check that both agent types run SHALL be one file that both use. A check of a tool that only one agent type offers SHALL be a file of that agent type.

The tests SHALL fail, and the server SHALL NOT start, when the list names a check whose file is missing. The tests SHALL also fail when:

- a check file exists that no entry of the list names;
- no running code calls the function of a check file;
- a file that runs checks writes a failure text itself, in place of calling a check file.

Moving the checks to their own files SHALL NOT change what the system does. For the same answer of a model, the result of every gate, every text a model receives (the result of a tool call, a refusal), every audit row and every `checks` list SHALL be the same as before this change, character for character. The checks SHALL run in the same order as before, and the first failing check SHALL be the same one.

#### Scenario: One check per file
- **WHEN** a developer opens the file of `set_company_in_quote`
- **THEN** the file holds one function, `setCompanyInQuote`, with the condition and the two failure texts of that check, and the code that judges a `set_company` call calls it

#### Scenario: Rule that was written inline
- **WHEN** a developer looks for the rule that refuses a call whose evidence quote is not found in the cited message
- **THEN** the rule is one file with one function, and the long function that held it before calls that file

#### Scenario: Shared check
- **WHEN** the annual report agent judges `set_managing_company_of_document` and the declaration of capital agent judges `set_company`
- **THEN** both run the same file of `set_company_in_quote`

#### Scenario: Check of one agent type
- **WHEN** a developer looks for a check of `attach_received_file_to_document`
- **THEN** its file is among the check files of the annual report agent

#### Scenario: Missing file
- **WHEN** the list names a check and the file of that check is not there
- **THEN** the server does not start, and a test fails and names the id

#### Scenario: File with no entry
- **WHEN** a developer adds a check file and adds no entry to the list
- **THEN** a test fails and names the file

#### Scenario: File that nobody calls
- **WHEN** a check file exists and no running code calls its function
- **THEN** a test fails and names the file

#### Scenario: Failure text outside a check file
- **WHEN** a developer adds a new refusal text straight into the code that judges a planner tool
- **THEN** a test fails and names the file and the line

#### Scenario: The refusal the model receives does not change
- **WHEN** the planner calls `set_company` with the company "מגדל" and the quote "כן, אשלח", before and after this change
- **THEN** the result of the call that the model receives is the same, character for character, and the `validate_message` row has the same `checks` list

#### Scenario: Same first failure
- **WHEN** a call breaks two rules of its tool, before and after this change
- **THEN** the model is told about the same rule, the one that ran first

### Requirement: Checks reported by validate_message_judge
The gate of the message judge SHALL be the code step `validate_message_judge`, recorded once for every answer of the judge, with `result` true when the answer as a whole is usable. Its list of checks SHALL hold, in this order: `judgments_complete` (the answer holds exactly one result for every judgment of the list, each one of the allowed values), and then one entry per judgment under the key of the judgment (`grounded`, `asks_open_only`, `reports_file_results`). The entry of a judgment SHALL be passed when the judge answered `passed`, failed when the judge answered `failed` and the gate kept it, and SHALL be listed as a check that did not decide when the judge answered `not_applicable` or when the gate made the judgment "not decided". A failed entry SHALL carry the reason of the judge as its note and the quote as the observed value. An entry that the gate made "not decided" SHALL say why (no quote, quote not found, reason too long, reason holds the section code). Every check of the gate SHALL have an id, an entry in the one list of code checks and its own file, as every other code check of a model answer.

#### Scenario: A usable answer with one failed judgment
- **WHEN** the judge answers `passed` for `grounded`, `failed` for `asks_open_only` with a quote that is found in the message, and `not_applicable` for `reports_file_results`
- **THEN** the step `validate_message_judge` has `result` true, and its checks are `judgments_complete` passed, `grounded` passed, `asks_open_only` failed with the reason and the quote, and `reports_file_results` not decided

#### Scenario: An answer with a missing judgment
- **WHEN** the answer of the judge holds no result for `grounded`
- **THEN** the step `validate_message_judge` has `result` false and `judgments_complete` is failed

#### Scenario: The checks are on the code checks tab
- **WHEN** the admin opens the code checks tab of an agent type
- **THEN** a group of the message judge stage is shown, with one card per check of `validate_message_judge`

### Requirement: validate_message lists the message judge
The `validate_message` row of a turn in which the judge ran SHALL list one more check, `message_judge`: passed when the judge refused nothing, failed when the judge refused the message, with the keys of the failed judgments as its note. In a turn in which the judge did not run (no message, a message that code refused, mode "off") the row SHALL NOT list the check. When the judge itself failed, or the mode is "record only", or the limit of refusals was reached, the check SHALL be listed as passed and its note SHALL say which of the three happened.

#### Scenario: The judge refused the message
- **WHEN** the judge refuses the message of turn 2 because `grounded` failed
- **THEN** the `validate_message` row of turn 2 lists `message_judge` as failed with the note `grounded`

#### Scenario: A turn with no message
- **WHEN** a turn holds only a `tie_file` call
- **THEN** the `validate_message` row of that turn lists no `message_judge` check

#### Scenario: Record only
- **WHEN** the mode is "record only" and the judge fails a judgment
- **THEN** the `validate_message` row lists `message_judge` as passed, with a note that the mode is "record only" and which judgment failed

### Requirement: Checks reported by validate_tool_calls
Every model turn of a planner run SHALL write one `validate_tool_calls` row, for both agent types. The row SHALL carry the turn number, the id of the run, the overall `result` and a `checks` list with one check, `tool_calls`: every call of the turn names an offered tool, the tool applies to this client now, and the parameters match the form of the tool. Its `observed` SHALL be the list of the call names of the turn; on failure its `note` SHALL name the call and the fault. The row SHALL be written when this check has finished and before any step of a call of the same turn is written, so that in time order it is the first step of its turn. A failed row SHALL have the severity "warning".

The `validate_message` row of the turn SHALL keep its `tool_calls` check and every other check it lists today: it stays the full list of the checks of the turn. It SHALL be written after the steps of the calls of its turn, for both agent types.

#### Scenario: Every call is in order
- **WHEN** a turn calls `tie_file` and `mark_collected`, both offered and both with parameters in the right form
- **THEN** the `validate_tool_calls` row of the turn has result true, one `tool_calls` check that passed, and `observed` naming the two calls, and it is written before the `tie_file` step

#### Scenario: A tool that does not exist
- **WHEN** a turn calls a tool name that is not offered
- **THEN** the `validate_tool_calls` row has result false and severity "warning", its `tool_calls` check failed with a note that names the tool, and the `validate_message` row of the turn lists the same failed check

#### Scenario: A call the rules refuse
- **WHEN** a turn calls `set_required` in the right form and a business rule refuses it
- **THEN** the `validate_tool_calls` row has result true, and the refusal is on the `set_required` step and in the `business_rules` check of the `validate_message` row

#### Scenario: A turn of the annual report agent
- **WHEN** a turn of an annual report client calls one of its tools
- **THEN** the steps of the turn are written in this order: `validate_tool_calls`, the steps of the calls, `validate_message`

### Requirement: A failed code check of the planner stage is known by its id
When a code check of the planner stage fails, the system SHALL know the id of that check together with the text it wrote, so the step of the refused call can name the check. Every check file of the planner stage, on both agent types, SHALL mark its failure with its own id; a check file that does not SHALL fail the test of the list of code checks. The text a check writes SHALL NOT change, and the model SHALL receive the same refusal as before.

When several checks of one call could fail, the id SHALL be the id of the check whose text is the refusal the model received. A refusal text that was cut to its length limit SHALL still resolve to its check.

#### Scenario: One check fails
- **WHEN** `instances_at_least_one` refuses a call
- **THEN** the system resolves the refusal text to `instances_at_least_one`

#### Scenario: A check that answers with a code
- **WHEN** a tie is refused because the companies differ
- **THEN** the system resolves the refusal to `tie_companies_agree`

#### Scenario: A long refusal text
- **WHEN** a check writes a text longer than the limit of a refusal and the refusal is cut
- **THEN** the cut text resolves to the same check

#### Scenario: A new check file without its id
- **WHEN** a developer adds a planner check file that does not mark its failure with its id
- **THEN** the test of the list of code checks fails and names the file

#### Scenario: A text no check wrote
- **WHEN** a text that no check wrote is looked up
- **THEN** it resolves to no check

#### Scenario: The message judge
- **WHEN** the message judge fails a judgment and the message call is refused
- **THEN** the refusal resolves to `message_passes_judge`

### Requirement: A refusal text of the planner stage uses only names the model was given

The text a failed code check of the `planner` stage returns to the model SHALL name a tool only by the name the client's agent type offers it under, and SHALL name a parameter only by its name in the definition of that tool.

The text SHALL NOT use a field name of the retired answer form: `resolved_documents`, `added_instances`, `stated_costs`, `stated_vehicles`, `retired_documents`, `follow_up`, `whatsapp_text` or `whatsapp_template` as fields, and `message_id` or `quote` as evidence fields. The text SHALL NOT tell the model to leave a field null or empty, or to merge entries.

A unit test SHALL fail when a planner check file writes, in the text of a failure, a word with an underscore that is not a tool name, a parameter name or a fixed value in the tool definitions of an agent type. The codes of a refused file attach are the only exception.

This requirement changes no decision: a call that was refused before is refused now, by the same check, with the same check id.

#### Scenario: A decision call names the same row twice

- **WHEN** the planner of a declaration of capital client sends two `decide_if_document_type_is_required` calls for the same row in one turn
- **THEN** the refusal text starts with `decide_if_document_type_is_required` and does not hold the word `resolved_documents`

#### Scenario: A message with no client quote

- **WHEN** a call that needs the client's words is sent with an empty `evidence_message_id` and an empty `evidence_quote`
- **THEN** the refusal text names `evidence_message_id` and `evidence_quote`, and does not hold `{message_id, quote}`

#### Scenario: A free text outside the 24 hour window

- **WHEN** the planner sends a free WhatsApp text and the 24 hour window is closed
- **THEN** the refusal text names the free text tool of the agent type and the template tool to use instead, and does not hold the word `follow_up`

#### Scenario: A new check file with a name of the old form

- **WHEN** a planner check file is added whose failure text holds `added_instances`
- **THEN** `tests/codeChecks.test.ts` fails and names that file and that word

### Requirement: A refusal that another call fixes names that call

When the code refuses a decision call with resolution `required` because it holds no item, the refusal text SHALL say that the call was not applied, and that the model must send it again in one turn together with one call of the add tool per concrete item, with `anchor_document_id` set to that row. The text SHALL name both tools by their offered names.

When the code refuses a call of the add tool because its anchor row is not marked required yet (the row is unresolved or not required), the refusal text SHALL say so, and SHALL say that the decision call with resolution `required` for that row must be in the same turn as the add calls. The text SHALL name both tools by their offered names.

When the anchor of an add call is not a document type row of this client at all, the refusal text SHALL say that, and SHALL NOT advise a decision call.

#### Scenario: A required decision with no item

- **WHEN** the planner of a declaration of capital client calls `decide_if_document_type_is_required` with resolution `required` for the bank balance row and sends no `add_required_document_to_client_list` call in that turn
- **THEN** the call is refused by `instances_at_least_one`, and the text says the call was not applied and must be sent again in the same turn as one `add_required_document_to_client_list` call per item with `anchor_document_id` of that row

#### Scenario: Items added under a row that is not decided

- **WHEN** in the next turn the planner sends two `add_required_document_to_client_list` calls under the bank balance row, which is still unresolved, and no decision call
- **THEN** both calls are refused by `add_instance_anchor_is_resolved_row`, and the text says the row is not marked required yet and that `decide_if_document_type_is_required` with resolution `required` for that row must be sent in the same turn as these calls

#### Scenario: Both calls in one turn

- **WHEN** the planner sends the decision call with resolution `required` and one add call under the same row in one turn, with a client quote
- **THEN** both calls are accepted, as today

#### Scenario: An anchor that is no row of the client

- **WHEN** the planner sends an add call whose `anchor_document_id` is not a document type row of this client
- **THEN** the call is refused by `add_instance_anchor_is_resolved_row`, and the text says the id is not a document type row of this client's list, with no advice to send a decision call

### Requirement: A refused file attach says why in a sentence

The text the model receives for a file attach that the checks refused SHALL hold the code of the refusal and, after it, one fixed sentence for that code that says what is wrong and what the model can do. Each of the ten codes (`unknown_file`, `row_not_pending`, `split_parent`, `not_verified_legible`, `already_attached`, `type_differs`, `paper_differs`, `file_already_taken`, `companies_differ`, `company_unidentified_no_client_quote`) SHALL have its sentence.

The step of the refused attach SHALL keep the code alone as its `refusal`, so the check that refused it is found as before and the stored codes do not change.

#### Scenario: A file of another company

- **WHEN** the planner attaches a file of one company to a row of another company
- **THEN** the text the model receives starts with `refused: companies_differ` and continues with the sentence of that code, and the step holds `refusal` = `companies_differ` and `refusedBy` = `tie_companies_agree`

#### Scenario: A code without a sentence

- **WHEN** a new refusal code of a file attach is added with no sentence
- **THEN** the typecheck fails
