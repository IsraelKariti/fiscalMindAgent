import type { CodeCheckEntry } from '../codeCheckTypes.js';
import { PLANNER_ANNUAL_CHECKS } from './plannerAnnual.js';
import { PLANNER_JUDGE_CHECKS } from './plannerJudge.js';
import { PLANNER_SCHEMA_CHECKS } from './plannerSchema.js';
import { PLANNER_TURN_CHECKS } from './plannerTurn.js';

/**
 * The checks of validate_message: the rules that refuse a tool call of the
 * planner. Four parts, by where the rule is run from: the whole turn and the
 * file ties, the point of the run (decisionJudge.ts), the content of the call
 * (decisionSchema.ts), and the tools only the annual report agent has. The
 * code checks tab orders the cards tool by tool (agentTypeChecks.ts).
 */
export const PLANNER_CHECKS: readonly CodeCheckEntry[] = [...PLANNER_TURN_CHECKS, ...PLANNER_JUDGE_CHECKS, ...PLANNER_SCHEMA_CHECKS, ...PLANNER_ANNUAL_CHECKS];
