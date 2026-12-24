import { failed } from '../../../shared/checkFailure.js';

/**
 * validate_message, `tool_calls`: a tool that changes the document list is
 * called only for a client that has a questionnaire, because the list is
 * built from its answers. Runs for a call of a checklist tool, before its
 * arguments are read. `called` is the name the model called the tool by.
 */
export function checklistToolsNeedQuestionnaire(called: string, hasQuestionnaire: boolean): string | null {
  if (hasQuestionnaire) return null;
  return failed('checklist_tools_need_questionnaire', `tool "${called}" does not apply: the checklist tools need the client's questionnaire, and this client has none`);
}
