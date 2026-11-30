## 1. Goal completion rule

- [x] 1.1 `decisionJudge.ts`: `judgeGoalComplete` takes `{ hasDocuments, allSettled }` and refuses only on a pending row, naming it; remove `attestationRequested` from `JudgeState` and from the one-message summary text. Verify with `tests/decisionJudge.test.ts`: accepted on a settled list with no confirmation, refused with the pending row's name otherwise.
- [x] 1.2 `plan.ts`: `completeGoal` calls the new judge; the step reason reads "goal completed (every row settled)". Verify with `tests/intakeDecision.test.ts`: a settled client with no attestation fields ends `goal_complete`, the closing message step is recorded.
- [x] 1.3 `router.ts` `onDocumentsChanged`: complete on a settled list alone, drop `clearAttestation` and the attestation checks, keep the reopen branch. Verify with a test: marking the last item approved completes the goal for a client with no `attestation_confirmed_at`; reopening an item returns it to pending.

## 2. Remove the attestation from the planner

- [x] 2.1 `decisionTools.ts`: delete the `attestation` tool, `ATTESTATION_ACTIONS`, its place in the execution order and in `CHECKLIST_TOOLS`, the "at most once" check and the two assembled fields; reword the `goal_complete` description and the closing instruction line. Verify with `tests/decisionTools.test.ts` and `tests/anthropicSchema.test.ts`: the offered tool list has no `attestation`, and a call named `attestation` fails the `tool_calls` check.
- [x] 2.2 `decisionSchema.ts`: remove `attestation` and `attestation_evidence` from the decision shape and from `normalizeDecision`. Verify with `npm run typecheck`.
- [x] 2.3 `plan.ts`: remove `pendingAttestationRequest`, `attestationConfirmed`, `applyAttestationRequest`, `applyAttestationConfirmed`, the attestation part of `settleChecklistChanges` and of `buildIntakeState`. Verify with `npm run typecheck` and `npm test`.
- [x] 2.4 `toolStepDetails.ts`: delete `attestationDetail`; reword the `conclude` reason for `goal_complete`. Verify with `tests/toolStepDetails.test.ts`.
- [x] 2.5 `src/db/queries/clients.ts`: delete `setAttestationRequest`, `setAttestationConfirmed`, `clearAttestation`. Verify that `grep -rn "Attestation" src` finds only the audit action names.
- [x] 2.6 `src/gemini/llmStages.ts` and `IntakeDecisionState`: remove the two attestation fields. Verify with `tests/llmStages.test.ts`.

## 3. Prompt

- [x] 3.1 `prompt.md`: delete action 3 (the summary and the confirmation), rewrite the `goal_complete` rule to "every row is approved, stated or not_required", remove the summary from the WhatsApp formatting note, and add the rule that an open question about an unlisted file comes before `goal_complete`. Verify by reading the rendered prompt in `#/llm-stages`: no mention of a summary or a confirmation.
- [x] 3.2 `prompt.ts`: the INTAKE STATUS line has two states only (documents still open; all settled → end with `goal_complete`). Verify with the prompt fixture tests (`tests/plannerMessageCaching.test.ts`, `tests/documentsSection.test.ts`) and update fixtures.

## 4. Web and old rows

- [ ] 4.1 Keep the labels, glyph and summary line of `attestation`, `apply_attestation`, `client.attestation_requested` and `client.attestation_confirmed` in `web/src/i18n.tsx`, `stepGlyph.ts`, `stepSummary.ts` and `src/audit/audit.ts`, each with a comment "old rows only". Verify by opening a local client whose trail has an old `attestation` step: it still shows its label and detail.
- [x] 4.2 `web/src/api.ts`: remove the three attestation fields if nothing reads them; fix the comment in `web/src/agents/declarationOfCapital.tsx`. Verify with `npm run build:gui`.

## 5. Evals and tests

- [x] 5.1 `evals/stages.ts`: remove the `attestation` case input, the expected field and its check. Verify with `npm run typecheck`.
- [x] 5.2 `evals/cases/planner.json`: change "all settled → attestation request" and "client confirms → goal complete" into "all settled → `goal_complete`, no message"; add "all settled + unasked unlisted file → a question, no `goal_complete`". Update `evals/README.md`. Verify with the `run-evals` skill on the `planner` stage: the new cases pass and no other case changes its result.
- [x] 5.3 Update `tests/companyClarification.test.ts`, `tests/toolTransport.test.ts`, `tests/helpers/decisionCalls.ts` and `scripts/verifyIntakeE2e.ts` for the removed tool. Verify with `npm test` and `npm run test:db`.

## 6. Docs

- [x] 6.1 `docs/agents.md` and `docs/pipeline.md`: remove the attestation rows and sections, describe completion on a settled list, drop `applyAttestationRequest` / `applyAttestationConfirmed` from the function map. Verify that `grep -n "attestation" docs` finds only notes about old trace rows.
- [x] 6.2 Notion: find the page that describes the closing summary (Features area), read `STYLE.md` first, and rewrite it to the new rule. Verify by opening the page.
- [x] 6.3 At archive time, edit the Purpose of `openspec/specs/declaration-completion/spec.md` so it no longer names the confirmation. Verify by reading the synced spec.

## 7. End-to-end check

- [ ] 7.1 With the dev stack running, follow the `verify` skill: a local client whose last document gets approved ends with `goal.completed` and `send_closing` in the trail, no summary message, and a green dot in the sidebar and the overview list.
- [ ] 7.2 After the production deploy, the owner resumes the paused client that triggered this change and checks that the agent closes the open study-fund question and the dot turns green.
