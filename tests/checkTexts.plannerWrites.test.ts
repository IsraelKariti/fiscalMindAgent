import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ending } from '../src/agents/declarationOfCapital/checks/planner/ending.js';
import { listUnchangedSinceCheck } from '../src/agents/declarationOfCapital/checks/planner/listUnchangedSinceCheck.js';
import { questionnaireMessageIsDue } from '../src/agents/declarationOfCapital/checks/planner/questionnaireMessageIsDue.js';
import { reminderStopQuestionStillOpen } from '../src/agents/declarationOfCapital/checks/planner/reminderStopQuestionStillOpen.js';

// openspec `code-gates`, "Every code check is its own file": the texts of the
// four planner checks that plan.ts reaches only after a database write, so no
// test of plan.ts pins them. Each text is the one plan.ts wrote before the
// checks moved to their own files, character for character.

test('ending: an accepted terminal call passes; the turn cap and a run with no tool call each have their text', () => {
  assert.equal(ending('terminal', 3), null);
  assert.equal(ending('cap', 50), 'the run made 50 turns without an accepted terminal call (the turn cap)');
  assert.equal(ending('no_ending', 2), 'two turns without a tool call: the run has no ending (no message, no goal_complete, no client_declined, no wait)');
});

test('list_unchanged_since_check: a list that changed between the check and the write refuses the call by its name', () => {
  assert.equal(listUnchangedSinceCheck('remove_document_from_client_list', true), null);
  assert.equal(
    listUnchangedSinceCheck('remove_document_from_client_list', false),
    'the list changed in the meantime, so remove_document_from_client_list did nothing — nothing was lost; look at the line again before you repeat the call',
  );
});

test('reminder_stop_question_still_open: a question that was closed in the meantime refuses the stop', () => {
  assert.equal(reminderStopQuestionStillOpen(true), null);
  assert.equal(reminderStopQuestionStillOpen(false), 'stop_weekly_reminders: the question to the office was closed in the meantime — the weekly reminders go on');
});

test('questionnaire_message_is_due: a call with nothing left to send is refused by its name', () => {
  assert.equal(questionnaireMessageIsDue('ask_next_questionnaire_question', true), null);
  assert.equal(questionnaireMessageIsDue('ask_next_questionnaire_question', false), 'ask_next_questionnaire_question: nothing of the questionnaire is due any more');
});
