import { failed } from '../../../shared/checkFailure.js';

/**
 * send_whatsapp_template: the chosen template is one of the approved templates
 * that are usable for this client. `template` = the usable template with the
 * chosen id; absent when there is none. `hidden` = a template of the agent
 * type with that id that is not usable for this client, with the reason; the
 * text then names it, otherwise the template is unknown.
 */
export function messageTemplateUsable(chosenId: string, template: object | undefined, hidden: { template: { name: string }; reason: string } | undefined): string | null {
  if (template) return null;
  if (hidden) {
    return failed('message_template_usable', `follow_up chose template ${hidden.template.name} (${chosenId}) which is not usable for this client: ${hidden.reason}`);
  }
  return failed('message_template_usable', `follow_up chose unknown whatsapp template ${chosenId}`);
}
