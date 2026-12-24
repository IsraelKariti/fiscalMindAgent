import { failed } from '../../../shared/checkFailure.js';

/**
 * The reminder tools (openspec `weekly-reminder`): they work only for an agent
 * type whose reminders are sent by code. `hasFixedReminders` says that the
 * client's agent type is such a type. Runs after the ending rule and before
 * the rule of the tool that was called.
 */
export function reminderAgentHasFixedReminders(tool: string, hasFixedReminders: boolean): string | null {
  return hasFixedReminders ? null : failed('reminder_agent_has_fixed_reminders', `${tool}: this agent has no fixed reminders`);
}
