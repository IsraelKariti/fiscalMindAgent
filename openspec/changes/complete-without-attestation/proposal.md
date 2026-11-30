## Why

A capital-declaration client is marked finished only after two things: every item of the list is settled, and the client answers "yes" to a closing summary. A production client had every listed document collected on 19 October, the conversation stopped before the summary, and five weeks later the client still shows the blue "in progress" dot. The owner decided the confirmation is not needed: when every document is retrieved, the client is done.

## What Changes

- **BREAKING** The goal completes as soon as every item of the list is settled (approved, stated, not required or retired). No confirmation from the client.
- **BREAKING** The closing summary message ("thank you, these are the items you do not have, please confirm the list is complete") is removed. The agent never asks the client to confirm the list.
- **BREAKING** The planner tool `attestation` is removed. `goal_complete` is accepted on a settled list alone.
- The accountant's manual change that settles the last item completes the goal at once (today it also needs a stored confirmation).
- An open question about a received file that matches no item of the list still comes first: the goal does not complete in a run that still has to ask it.
- The fixed closing WhatsApp message, the accountant email and the monday status update after completion stay as they are.
- Clients settled before this change complete at their next planner run or the next manual change. No backfill job.
- Old trace rows of the attestation stay readable. Stored confirmation fields of old clients are left in place and ignored.
- The status dot rule does not change: green is still "goal complete". It turns green earlier because the goal completes earlier.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `declaration-completion`: the summary and the confirmation requirements are removed; the goal completes on a settled list; the closing-message scenarios no longer name a confirmation.
- `planner-answer-tools`: no `attestation` tool; `goal_complete` needs a settled list only; the tool set, the execution order and the refusal scenarios change with it.
- `conversation-trace`: `attestation` leaves the list of tool steps and the execution order; old rows stay readable.
- `planner-thread-context`: the unsent-drafts rule no longer names the attestation request.
- `chat-stated-cost`: a stated item counts for goal completion; the attestation summary is no longer named.
- `vehicle-declaration`: the same wording change for a stated vehicle declaration.
- `verification-reply`: only the document-fetch action rides on the run's message.
- `client-lifecycle`: the list of work that must stop for a deleted client no longer names the attestation.
- `injection-defense`: the list of code checks on the planner's answer no longer names the attestation gate.

## Impact

- Planner: `src/agents/declarationOfCapital/` — `plan.ts`, `decisionJudge.ts`, `decisionTools.ts`, `decisionSchema.ts`, `toolStepDetails.ts`, `prompt.ts`, `prompt.md`, `router.ts`, `index.ts`.
- Data access: `src/db/queries/clients.ts` (three attestation helpers removed). No migration; `agent_fields` keeps old keys.
- Audit names in `src/audit/audit.ts` and their labels in `web/src/i18n.tsx`, `web/src/components/stepGlyph.ts`, `stepSummary.ts` stay, for old rows.
- Web types: `web/src/api.ts` attestation fields.
- LLM stage registry and evals: `src/gemini/llmStages.ts`, `evals/stages.ts`, `evals/cases/planner.json`, `evals/README.md`, `scripts/verifyIntakeE2e.ts`.
- Tests: `decisionJudge`, `decisionTools`, `intakeDecision`, `anthropicSchema`, `companyClarification`, `toolStepDetails`, `toolTransport`, `tests/helpers/decisionCalls.ts`.
- Docs: `docs/agents.md`, `docs/pipeline.md`, and the Notion page that describes the closing summary.
- The tool list sent to the model changes, so the cached planner prefix is rebuilt once after deploy.
