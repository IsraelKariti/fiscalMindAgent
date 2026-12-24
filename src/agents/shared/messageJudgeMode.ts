/**
 * The mode of the message judge of one agent type (openspec `message-judge`,
 * "Each agent type has a judge mode"). Pure: the reader and the writer of the
 * setting are in llm/modelSettings.ts.
 *
 *   off          the judge does not run;
 *   record_only  the judge runs and its results are recorded, no message is refused;
 *   blocking     a failed judgment refuses the message.
 */
export const JUDGE_MODES = ['off', 'record_only', 'blocking'] as const;
export type JudgeMode = (typeof JUDGE_MODES)[number];

/** The mode of an agent type that has no saved mode. */
export const DEFAULT_JUDGE_MODE: JudgeMode = 'record_only';

export function isJudgeMode(value: unknown): value is JudgeMode {
  return typeof value === 'string' && (JUDGE_MODES as readonly string[]).includes(value);
}

/** The mode a stored value stands for: a missing or an unknown value is the default. */
export function judgeModeOf(value: string | null | undefined): JudgeMode {
  return isJudgeMode(value) ? value : DEFAULT_JUDGE_MODE;
}

/** The most messages the judge refuses in one planner run ("The judge refuses at most two messages in one run"). */
export const MAX_JUDGE_REFUSALS_PER_RUN = 2;
