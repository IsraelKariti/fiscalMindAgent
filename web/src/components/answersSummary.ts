import type { ClientAnswer } from '../api.js';

/**
 * The header numbers of the answers tab (openspec `client-answers-tab`): how
 * many of the questions asked of this client are answered. Pure.
 */
export function answersSummary(answers: readonly Pick<ClientAnswer, 'answer'>[]): { answered: number; total: number } {
  return { answered: answers.filter((a) => isAnswered(a)).length, total: answers.length };
}

/** A question counts as answered once an answer is stored for it. */
export function isAnswered(answer: Pick<ClientAnswer, 'answer'>): boolean {
  return answer.answer !== null;
}

/** The main questions in their order, each with its follow-up questions (a follow-up of a follow-up stands beside it). */
export function groupAnswers<T extends Pick<ClientAnswer, 'key' | 'parentKey'>>(answers: readonly T[]): { main: T; followUps: T[] }[] {
  const groups: { main: T; followUps: T[] }[] = [];
  for (const answer of answers) {
    const group = groups.find((g) => answer.parentKey !== null && [g.main, ...g.followUps].some((a) => a.key === answer.parentKey));
    if (group) group.followUps.push(answer);
    else groups.push({ main: answer, followUps: [] });
  }
  return groups;
}
