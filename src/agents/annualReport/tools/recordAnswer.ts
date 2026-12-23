import { z } from 'zod';
import { judgeRecordAnswer } from '../../declarationOfCapital/decisionJudge.js';
import { toAction, type StandaloneTool } from './types.js';

/** Stores the client's answer to one intake question (openspec `intake-questions`). */
export const recordAnswer: StandaloneTool = {
  name: 'record_client_answer_to_intake_question',
  doesHe: 'שומר את התשובה של הלקוח לשאלה אחת של השאלון, לפי המילים של הלקוח.',
  sharedName: 'record_answer',
  endsRun: false,
  description:
    "Record the client's answer to one question of the INTAKE QUESTIONS AND ANSWERS section, read from the client's own words. Works alone. One call per question, also for questions that were not asked yet when the client's message answers them; a later call for the same question replaces the stored answer (a correction). Never guess: when the words do not answer clearly, record nothing. An answer the client tapped is already stored by the system. The reply to the summary is recorded under the key summary: all_correct when the client approves it in words, needs_fix when something is wrong and the client did not say what. It does not change the document list.",
  params: z
    .object({
      question_key: z.string().describe('The key of the question, from the INTAKE QUESTIONS AND ANSWERS section, or summary.'),
      option_ids: z.array(z.string()).describe('The ids of the options the client means, from the same line of the section. Exactly one for a question of kind one, one or more for a question of kind several, [] for a question of kind text.'),
      answer: z.string().describe("In Hebrew: the answer to a question of kind text, or what the client added beyond the options (an employer, a bank, a number). Empty string when nothing was added: words that only repeat the chosen options are not an addition. Short and in the client's own words, never a sentence about the client."),
      quote: z.string().describe("Verbatim quote of the client's words, from one of the client's messages."),
    })
    .strict(),
  check: (call, view) => toAction(judgeRecordAnswer(call, view.ctx, view.state), (answer) => ({ kind: 'record_answer', answer })),
};
