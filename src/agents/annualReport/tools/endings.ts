import { z } from 'zod';
import { judgeAskNext, judgeDecline, judgeGoalComplete, judgeMessage, judgeWait } from '../../declarationOfCapital/decisionJudge.js';
import { ENDS_ALONE, toAction, type StandaloneTool } from './types.js';

/**
 * The six tools that end the run. Each is accepted only as the only call of
 * its step (openspec `annual-report-planner-tools`, "A call that ends the run
 * stands alone in its step"): that rule is of the step, not of the call, so it
 * lives in standaloneStep.ts (`planStep`).
 */
const REASONING = { reasoning: z.string().describe('Short reasoning for how this run ends, in Hebrew.') };

const checkMessage: StandaloneTool['check'] = (call, view) => toAction(judgeMessage(call, view.ctx, view.state), (message) => ({ kind: 'message', message }));

export const sendFreeText: StandaloneTool = {
  name: 'send_free_text_whatsapp_message_to_client',
  doesHe: 'שולח מיד הודעת וואטסאפ אחת בטקסט חופשי ללקוח, ומסיים את הריצה. אפשרי רק כשחלון 24 השעות פתוח.',
  sharedName: 'send_whatsapp_text',
  endsRun: true,
  description: `Send the one free-form WhatsApp message of this run (only while the 24h window is open) and END the run. The system sends it at once. ${ENDS_ALONE}`,
  params: z.object({ text: z.string().describe('The message text, plain text.'), ...REASONING }).strict(),
  check: checkMessage,
};

export const sendApprovedTemplate: StandaloneTool = {
  name: 'send_approved_whatsapp_template_to_client',
  doesHe: 'שולח הודעת תבנית מאושרת אחת ללקוח, ומסיים את הריצה. המערכת בוחרת את שעת השליחה. זו הדרך היחידה לכתוב ללקוח מחוץ לחלון 24 השעות.',
  sharedName: 'send_whatsapp_template',
  endsRun: true,
  description: `Send the one approved WhatsApp template message of this run (the only option outside the 24h window) and END the run. The system picks the time: the next moment inside working hours. ${ENDS_ALONE}`,
  params: z
    .object({
      template_id: z.string().describe('The template id from the WHATSAPP TEMPLATES section.'),
      variables: z.array(z.string()).describe('The {{n}} variable values, exactly as many as the template needs.'),
      ...REASONING,
    })
    .strict(),
  check: checkMessage,
};

export const askNextQuestion: StandaloneTool = {
  name: 'ask_next_questionnaire_question',
  doesHe: 'שולח תשובה קצרה של הסוכן ואחריה את השאלה הבאה של השאלון, ומסיים את הריצה. המערכת בוחרת וכותבת את השאלה.',
  sharedName: 'ask_next_questionnaire_question',
  endsRun: true,
  description: `While the questionnaire is open: send your short reply and, in the same message, what the questionnaire sends next, and END the run. The system picks and writes the question with its buttons (the next open question, the same question again when it was not answered clearly, the question what to correct, or the summary). Never write or repeat the question yourself. First record every answer the client's message holds. ${ENDS_ALONE}`,
  params: z
    .object({
      reply_before_question: z.string().describe('At most 300 characters, in Hebrew: the answer to what the client asked, or what was not clear. Empty string when there is nothing to say — do not thank or confirm every answer.'),
      ...REASONING,
    })
    .strict(),
  check: (call, view) => toAction(judgeAskNext(call, view.ctx, view.state), ({ reply, reasoning }) => ({ kind: 'ask_question', reply, reasoning })),
};

export const finishCollection: StandaloneTool = {
  name: 'finish_collection_because_everything_is_settled',
  doesHe: 'מסיים את הריצה כשהאיסוף הושלם: כל השאלות נענו וכל המסמכים ברשימה סגורים. המערכת שולחת ללקוח את הודעת הסיום הקבועה.',
  sharedName: 'goal_complete',
  endsRun: true,
  description: `END the run with the collection complete: the client approved the summary, every question is answered and every line of the list is approved or not required. No confirmation from the client is needed and none is asked for. The system sends the fixed closing message; send no message of your own. ${ENDS_ALONE}`,
  params: z.object({ ...REASONING }).strict(),
  check: (call, view) => toAction(judgeGoalComplete(call, view.live, view.state, view.ctx.tools), ({ reasoning }) => ({ kind: 'finish', reasoning })),
};

export const stopBecauseDeclined: StandaloneTool = {
  name: 'stop_collection_because_client_declined',
  doesHe: 'מסיים את הריצה כשהלקוח סירב במילים לאיסוף בוואטסאפ. המערכת שולחת ללקוח הודעת אישור קבועה.',
  sharedName: 'client_declined',
  endsRun: true,
  description: `END the run: the client refused the WhatsApp collection in words. Only in a run that did nothing else — no file, no change of the list, no question to the office; the system sends the fixed acknowledgement. ${ENDS_ALONE}`,
  params: z.object({ ...REASONING }).strict(),
  check: (call, view) => toAction(judgeDecline(call, view.state), ({ reasoning }) => ({ kind: 'declined', reasoning })),
};

export const endWithoutMessage: StandaloneTool = {
  name: 'end_run_without_sending_a_message',
  doesHe: 'מסיים את הריצה בלי לשלוח הודעה, כשמה שהלקוח כתב לא צריך תשובה. התזכורות ממשיכות.',
  sharedName: 'wait',
  endsRun: true,
  description: `END the run with NO message: what the client wrote needs no answer (for example "ok" or "thanks"). It does not stop the reminders. Not in a run that asked the office, attached a file or changed the list: the client hears that first. Never when the client asked or sent something. ${ENDS_ALONE}`,
  params: z.object({ reason: z.string().describe('One short sentence in Hebrew: why no answer is needed. The accountant may see it.') }).strict(),
  check: (call, view) => toAction(judgeWait(call, view.state, view.trigger), ({ reason }) => ({ kind: 'no_message', reason })),
};
