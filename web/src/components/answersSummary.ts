import type { ClientAnswer } from '../api.js';

/**
 * The header numbers of the answers tab (openspec `client-answers-tab`): how
 * many of the agent's intake questions the client has answered. Pure.
 */
export function answersSummary(answers: readonly Pick<ClientAnswer, 'answer'>[]): { answered: number; total: number } {
  return { answered: answers.filter((a) => isAnswered(a)).length, total: answers.length };
}

/** A question counts as answered once an answer is stored for it. */
export function isAnswered(answer: Pick<ClientAnswer, 'answer'>): boolean {
  return answer.answer !== null;
}
