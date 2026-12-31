// The drawn permissions of one group of screens (openspec `visual-permissions`). See ../drawnPermissions.ts.
// The page of a client: its tabs and its conversation (tasks 5.2 and 5.3).
//
// A tab is a place: its button on the top line carries its permission, and the
// walk opens it first (`open`), also when the line has no room for it and it
// sits in the list behind the arrow. The conversation is the first tab, so its
// parts need no `open`.
//
// "See the evidence of a website download" (`see.fetch_evidence`) is not
// listed: it only decides a request inside the dialog of a code step.
import type { DrawnPermission } from './types.js';
import { ACCOUNT, CAPITAL_CLIENT } from './workspace.js';

/** The page of Maya, the client of the annual report agent: the only agent with an answers tab. */
const ANNUAL_CLIENT = `${ACCOUNT}/agents/00000000-0000-4000-8000-000000000102/clients/00000000-0000-4000-8000-000000001101`;

export const CLIENT_DRAWN: Record<string, DrawnPermission> = {
  // The conversation tab of Uri: a message waits for its time, so the three buttons of the conversation show.
  'see.conversation': { hash: CAPITAL_CLIENT },
  'ws.conversation.send': { hash: CAPITAL_CLIENT },
  'ws.conversation.redraft': { hash: CAPITAL_CLIENT },
  'ws.conversation.pause': { hash: CAPITAL_CLIENT },
  // The chip of a received file, inside the message it came with.
  'see.files': { hash: CAPITAL_CLIENT },
  // The two kinds of trace rows: the options of the view picker above the conversation.
  'see.llm_calls': { hash: CAPITAL_CLIENT },
  'see.code_steps': { hash: CAPITAL_CLIENT },
  'see.client_dashboard': { hash: CAPITAL_CLIENT, open: ['see.client_dashboard'] },
  'see.documents': { hash: CAPITAL_CLIENT, open: ['see.documents'] },
  'ws.documents.edit': { hash: CAPITAL_CLIENT, open: ['see.documents'] },
  'see.team_questions': { hash: CAPITAL_CLIENT, open: ['see.team_questions'] },
  'ws.team_question.answer': { hash: CAPITAL_CLIENT, open: ['see.team_questions'] },
  'see.client_details': { hash: CAPITAL_CLIENT, open: ['see.client_details'] },
  'ws.client.edit': { hash: CAPITAL_CLIENT, open: ['see.client_details'] },
  'ws.client.whatsapp': { hash: CAPITAL_CLIENT, open: ['see.client_details'] },
  'see.questionnaire_form': { hash: CAPITAL_CLIENT, open: ['see.questionnaire_form'] },
  // The cost tab and the cost graph tab (the walk opens the first), and the cost next to each client in the list at the side.
  'see.cost': { hash: CAPITAL_CLIENT, open: ['see.cost'] },
  'see.answers': { hash: ANNUAL_CLIENT, open: ['see.answers'] },
};
