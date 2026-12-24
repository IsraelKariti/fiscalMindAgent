import { ANSWER_CHECKS } from '../../llm/answerChecks.js';

/**
 * The judgments of the message judge (openspec `message-judge`, "The judge
 * answers a fixed list of judgments"): the yes/no questions a second model
 * answers about a message the planner wrote, before the message is scheduled.
 * One list for both agent types.
 *
 * The key, the Hebrew texts and the question of a judgment are the ones the
 * model testing tab uses for the check with the same key (answerChecks.ts), so
 * the live judge and the tab cannot drift apart. Only questions that can be
 * answered from the input of the run alone are here: the judge does not
 * receive the planner's system instructions.
 */

/** The keys, in the order every screen and every answer keeps. */
export const MESSAGE_JUDGMENT_KEYS = ['grounded', 'asks_open_only', 'reports_file_results'] as const;
export type MessageJudgmentKey = (typeof MESSAGE_JUDGMENT_KEYS)[number];

export interface MessageJudgment {
  key: MessageJudgmentKey;
  /** Hebrew: the short name of the judgment. */
  nameHe: string;
  /** Hebrew: one line on what must hold. */
  checksHe: string;
  /** The exact question the judge is asked, in English. */
  question: string;
}

/** The judgment of one key, read from the list of answer checks; a key with no judge question stops the boot. */
function judgmentOf(key: MessageJudgmentKey): MessageJudgment {
  const source = ANSWER_CHECKS.find((c) => c.key === key);
  if (!source || !source.judgeQuestion) throw new Error(`messageJudgments: no judge question for the key ${key}`); // not a check
  return { key, nameHe: source.nameHe, checksHe: source.questionHe, question: source.judgeQuestion };
}

export const MESSAGE_JUDGMENTS: readonly MessageJudgment[] = MESSAGE_JUDGMENT_KEYS.map(judgmentOf);

/** The three answers the judge may give for one judgment. */
export const JUDGMENT_RESULTS = ['passed', 'failed', 'not_applicable'] as const;
export type JudgmentResult = (typeof JUDGMENT_RESULTS)[number];
