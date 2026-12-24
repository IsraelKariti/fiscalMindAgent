import { JUDGE_MODES, MAX_JUDGE_REFUSALS_PER_RUN, type JudgeMode } from './messageJudgeMode.js';
import { MESSAGE_JUDGMENTS } from './messageJudgments.js';

/**
 * The judge tab of the agent type screen (openspec `admin-agent-type-page`,
 * "The screen has a judge tab"): the mode of the message judge of this agent
 * type, the model the judge runs on, and one card per judgment. Built from the
 * list the judge call is built from (messageJudgments.ts), so the tab cannot
 * drift from the request.
 */

/** One judgment as its card shows it. */
export interface AgentTypeJudgment {
  /** The stable key: the key of the card, of its address and of the judge's answer. */
  key: string;
  /** Hebrew: the short name. */
  name: string;
  /** Hebrew: one line on what must hold. */
  checks: string;
  /** The exact question the judge is asked, in English. */
  question: string;
}

export interface AgentTypeJudge {
  agentType: string;
  mode: JudgeMode;
  /** The modes an admin can choose, in the order the picker shows them. */
  modes: readonly JudgeMode[];
  /** The model the `message_judge` stage of this agent type runs on now. */
  model: string;
  /** The backup model of the stage; null when it has none. */
  backupModel: string | null;
  /** The most messages the judge refuses in one planner run. */
  maxRefusalsPerRun: number;
  /** The judgments, in the order the judge answers them. The same list for every agent type. */
  judgments: AgentTypeJudgment[];
}

/** The tab of one agent type, from its saved mode and the models its judge stage resolves to. */
export function describeAgentTypeJudge(agentType: string, mode: JudgeMode, models: { model: string; backupModel: string | null }): AgentTypeJudge {
  return {
    agentType,
    mode,
    modes: JUDGE_MODES,
    model: models.model,
    backupModel: models.backupModel,
    maxRefusalsPerRun: MAX_JUDGE_REFUSALS_PER_RUN,
    judgments: MESSAGE_JUDGMENTS.map((j) => ({ key: j.key, name: j.nameHe, checks: j.checksHe, question: j.question })),
  };
}
