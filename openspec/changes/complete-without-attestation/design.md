## Context

See proposal.md for the motivation.

Today the attestation runs through the whole planner:

- The tool `attestation(action, evidence_message_id, evidence_quote)` in `decisionTools.ts`, with `request` and `confirmed`.
- `plan.ts` keeps `pendingAttestationRequest` and `attestationConfirmed` on the run, stamps the request on the run's draft (`applyAttestationRequest`), stores the confirmation (`applyAttestationConfirmed`) and clears both when the checklist changes (`settleChecklistChanges`).
- `buildIntakeState` reads `attestation_request_email_id` / `attestation_confirmed_at` from `clients.agent_fields` and feeds the INTAKE STATUS line of the prompt (`prompt.ts`).
- `judgeGoalComplete` in `decisionJudge.ts` accepts `goal_complete` only with `allSettled && attestationConfirmed`.
- `onDocumentsChanged` in `router.ts` (the accountant's manual change) completes the goal only with a stored confirmation, and clears the attestation when the list reopens.
- `prompt.md` has "action 3" (the summary and the confirmation) and the `goal_complete` rule that names it.

The dot is green on `goal_status = 'complete'` (`web/src/format.ts` `clientDotState`). That rule is correct and stays.

## Goals / Non-Goals

**Goals:**

- A settled list completes the goal, in the planner path and in the manual path.
- The attestation is removed as a concept from the planner: tool, state, gate, prompt text, evals.
- Old trace rows and old client rows keep working without a migration.

**Non-Goals:**

- No change to the status dot rule, the closing message text, the accountant email or the monday status sync.
- No change to how an unlisted file is handled (`unlisted-files` spec).
- No job that completes paused or silent clients in bulk.
- No change to the pause rules. A paused client gets no planner run and stays as it is until resumed.

## Decisions

### 1. The planner still ends the run with `goal_complete`; code only stops checking the confirmation

`judgeGoalComplete` takes `{ hasDocuments, allSettled }`. The INTAKE STATUS line of the prompt says, when the list is settled, that the run ends with `goal_complete` unless a question about an unlisted file is still open.

Alternative considered: code completes the goal by itself the moment the last row settles, with no planner call. Rejected. The moment the last row settles is often the moment an unlisted file is still in question, and only the planner knows that. A planner run already follows every event that can settle the last row (an inbound message, the re-run after verification), so no extra trigger is needed.

### 2. An open unlisted-file question comes first, by prompt rule and not by a code gate

The prompt tells the model to ask about an unmatched file before `goal_complete`. Code does not refuse `goal_complete` for it.

Alternative considered: a code gate "no unmatched received file may exist". Rejected for now. A client may send a file that is truly not needed (a duplicate, a wrong paper), and a hard gate would bring back the same stuck state this change removes. If evals show the model completing over an unasked file, a gate can be added later without a spec change to this requirement.

### 3. The manual path completes on a settled list alone

`onDocumentsChanged` computes `allCollected = settled`. The reopen branch (a document reopened on a complete client) stays. The call to `clearAttestation` is removed.

### 4. Remove the attestation fully instead of leaving it unused

The tool, `ATTESTATION_ACTIONS`, the decision fields `attestation` / `attestation_evidence`, the run state, `applyAttestationRequest`, `applyAttestationConfirmed`, `attestationDetail`, the three `clients.ts` helpers, the `IntakeDecisionState` fields and the eval fields are deleted.

Alternative considered: keep the tool and make it optional. Rejected. An offered tool gets called; the model would keep sending summaries.

### 5. Old data stays, read-only

- `agent_fields` keys `attestation_request_email_id`, `attestation_confirmed_at`, `attestation_evidence`: not read, not written, not deleted. No migration.
- Audit actions `client.attestation_requested`, `client.attestation_confirmed`, the step names `attestation` and `apply_attestation`, and their labels and glyphs in the web app stay, so old trails render.
- `web/src/api.ts` attestation fields are removed only if nothing reads them.

### 6. No backfill

Existing clients with a settled list complete at their next planner run (the judge no longer asks for the confirmation) or the accountant's next manual change. A paused client completes after the accountant resumes it.

Alternative considered: a one-time script that flips every settled pending client to complete. Rejected. It would send closing messages and accountant emails in bulk for old conversations, and it would complete clients that have an unanswered unlisted-file question.

### 7. Evals follow the new behavior

The planner cases "all settled → attestation request" and "client confirms → goal complete" become "all settled → `goal_complete`" and "all settled with an unasked unlisted file → a question, no `goal_complete`". The `attestation` field leaves the case shape and the checks.

## Risks / Trade-offs

- [The client is never asked "do you have other assets"] → Accepted by the owner. The questionnaire already covers the catalog; the accountant reviews the file.
- [The model completes while the client's last message still needs an answer] → The closing message is fixed text and would not answer it. Accepted: the spec has one exception only (an unlisted file). The closing message says the accountant will contact the client if anything else is needed, which answers the common "do you need anything else?".
- [The model keeps sending a summary out of habit from examples in the prompt] → Remove every summary example from `prompt.md`; the eval case "all settled" fails on any message.
- [A paused client stays blue] → Expected. The trigger case is paused in production and has an unanswered question; it turns green only after it is resumed and that question is closed.
- [Old eval result files mention `attestation`] → They are history; only the cases and the checks change.

## Migration Plan

1. Deploy. No database migration.
2. Rollback is a plain revert: the old code reads the same `agent_fields` keys, which were never deleted.
3. After deploy, the owner resumes the paused production client that triggered this change.
