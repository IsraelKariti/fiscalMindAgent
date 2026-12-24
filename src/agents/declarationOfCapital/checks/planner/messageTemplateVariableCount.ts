import { failed } from '../../../shared/checkFailure.js';

/**
 * send_whatsapp_template: the call gives exactly as many variable values as
 * the chosen template has variable slots. Runs after the template was found.
 */
export function messageTemplateVariableCount(tool: string, template: { content_sid: string; variable_count: number }, variables: readonly string[]): string | null {
  return variables.length !== template.variable_count ? failed('message_template_variable_count', `${tool}: template ${template.content_sid} expects ${template.variable_count} variables, got ${variables.length}`) : null;
}
