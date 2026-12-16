import { z } from 'zod';
import { judgeRecordAnswer } from '../../declarationOfCapital/decisionJudge.js';
import { toAction, type StandaloneTool } from './types.js';

/** Stores the client's answer to one intake question (openspec `intake-questions`). */
export const recordAnswer: StandaloneTool = {
  name: 'record_client_answer_to_intake_question',
  sharedName: 'record_answer',
  endsRun: false,
  description:
    "Record the client's answer to one question of the INTAKE QUESTIONS AND ANSWERS section, on the client's own words. Works alone. One call per question; a later call for the same question replaces the stored answer (a correction). It does not change the list: settle the document types the question decides with add_required_document_to_client_list and mark_document_type_as_not_required. The result names the lines that are still open.",
  params: z
    .object({
      question_key: z.string().describe('The key of the question, from the INTAKE QUESTIONS AND ANSWERS section.'),
      answer: z.string().describe("A short summary of the client's answer, in Hebrew."),
      quote: z.string().describe("Verbatim quote of the client's words, from one of the client's messages."),
    })
    .strict(),
  check: (call, view) => toAction(judgeRecordAnswer(call, view.ctx, view.state), (answer) => ({ kind: 'record_answer', answer })),
};
