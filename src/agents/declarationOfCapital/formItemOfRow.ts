import { clientFillsForm } from '../shared/collectorProfile.js';

/**
 * form_item_of_row: which questionnaire item does the kickoff read for a board
 * row? The first item the form link column of the row points to, and only for
 * an agent type whose clients fill a form before the conversation. A type that
 * asks in the chat (the annual report, the formless capital declaration) reads
 * no form item, also when the stored board mapping still names a form link
 * column and the row links an item (openspec `capital-declaration-formless`).
 *
 * `missingLink` is true only when a form was expected and the row links none:
 * the one case the kickoff warns about.
 */
export function formItemOfRow(agentType: string, linkedItemIds: readonly string[] | undefined): { formItemId: string | undefined; missingLink: boolean } {
  if (!clientFillsForm(agentType)) return { formItemId: undefined, missingLink: false };
  const formItemId = linkedItemIds?.[0];
  return { formItemId, missingLink: !formItemId };
}
