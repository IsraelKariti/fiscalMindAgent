/**
 * Builds the value of {{judgments}}: one line per judgment of the message
 * judge, with the key the judge must answer under and the exact question.
 * The list is the one of messageJudgments.ts, in its order.
 */
export function judgmentQuestionLines(judgments: readonly { key: string; question: string }[]): string {
  return judgments.map((judgment) => `- ${judgment.key}: ${judgment.question}`).join('\n');
}
