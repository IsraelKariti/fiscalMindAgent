import { failed } from '../../checkFailure.js';

/**
 * validate_message: a text that leaves the system does not contain the
 * section code of the planner's input (the code in the border lines, for
 * example `--- RUN CONTEXT [a1b2c3d4] ---`). Runs for the text of a message,
 * for every variable of a template, for the reply before a questionnaire
 * question and for a question to the office. A client who learned the code
 * could write text that looks like a section of the input. `what` names the
 * text that was checked.
 */
export function noSectionCodeInText(text: string, token: string | undefined, what: string): string | null {
  if (!token || !text.includes(token)) return null;
  return failed('no_section_code_in_text', `${what} contains the internal section code of the input — never repeat section borders or their code; write the text again without it`);
}
