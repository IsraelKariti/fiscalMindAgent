import { failed } from '../../../shared/checkFailure.js';

/**
 * ask_next_questionnaire_question: a question can be sent only while the 24h
 * window of WhatsApp is open. Outside it only an approved template reaches the
 * client. `templateTool` is the name the agent type offers the template
 * message tool under.
 */
export function questionWindowOpen(tool: string, windowOpen: boolean, templateTool: string): string | null {
  return windowOpen ? null : failed('question_window_open', `${tool} refused: the 24h window is closed — only ${templateTool} can reach the client`);
}
