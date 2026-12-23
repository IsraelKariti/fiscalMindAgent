import type { CodeCheckEntry } from '../codeCheckTypes.js';

/** The rules of decisionJudge.ts: what a tool call may do at this point of the run. In the order the code runs them. */
export const PLANNER_JUDGE_CHECKS: readonly CodeCheckEntry[] = [];
