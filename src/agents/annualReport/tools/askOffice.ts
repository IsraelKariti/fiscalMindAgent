import { z } from 'zod';
import { judgeAskTeam } from '../../declarationOfCapital/decisionJudge.js';
import { toAction, type StandaloneTool } from './types.js';

/** One question to the client's team member at the office (openspec `team-questions`). */
export const askOffice: StandaloneTool = {
  name: 'ask_office_team_a_question',
  doesHe: 'שואל את איש הצוות של הלקוח במשרד שאלה אחת שהסוכן לא יכול להכריע בה בעצמו.',
  sharedName: 'ask_team',
  endsRun: false,
  description:
    "Ask the client's team member at the office one question you cannot settle yourself (office practice, an unusual document, a tax judgement). After it, this run's message tells the client that you check with the office. One question per run, and never while a question is still open (see QUESTIONS TO THE TEAM).",
  params: z
    .object({
      question: z.string().describe('The question for the team member, in Hebrew, self-contained.'),
      why: z.string().describe("Why you cannot answer it yourself, in one or two sentences; '' when obvious."),
      evidence_message_id: z.string().describe("Id of the client's inbound message that raised it; '' when none."),
    })
    .strict(),
  check: (call, view) => toAction(judgeAskTeam(call, view.ctx, view.state), (question) => ({ kind: 'ask_office', question })),
};
