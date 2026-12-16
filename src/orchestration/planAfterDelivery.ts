import type { PlanTrigger } from '../db/types.js';
import { logger } from '../util/logger.js';

/** What planAfterDelivery needs; the send worker binds it, tests pass fakes. */
export interface PlanAfterDeliveryDeps {
  /** Who writes the follow-ups of the client's agent type (`CollectorProfile.followUps`). */
  followUps: 'planner' | { everyDays: number };
  requestReplanAfterSend: (clientId: string) => Promise<void>;
  /** When the client's queued planner run is due; null when none is queued. */
  queuedReplanUntil: (clientId: string) => Promise<Date | null>;
  clearNextReminder: (clientId: string) => Promise<void>;
  /** Plans the next message at once (setFutureMessage with `agent_message_sent`). */
  planNow: (clientId: string) => Promise<void>;
}

/**
 * plan_after_delivery — what follows a delivered message (docs/pipeline.md).
 * A planner type waits the after-send delay and runs the planner (openspec
 * `after-send-plan-delay`). A type with fixed follow-ups schedules the weekly
 * reminder at once (openspec `weekly-reminder`), unless a turn of the client
 * already waits: that turn plans. A delivered reminder uses up the time the
 * agent set, so the default week applies again.
 */
export async function planAfterDelivery(clientId: string, sentTrigger: PlanTrigger | null, deps: PlanAfterDeliveryDeps): Promise<void> {
  if (deps.followUps === 'planner') {
    await deps.requestReplanAfterSend(clientId);
    return;
  }
  if (sentTrigger === 'weekly_reminder') await deps.clearNextReminder(clientId);
  if ((await deps.queuedReplanUntil(clientId)) !== null) {
    logger.info('a client turn is queued after the delivery, no reminder scheduled', { clientId });
    return;
  }
  try {
    await deps.planNow(clientId);
  } catch (err) {
    // The message went out: the send job is done. The client shows the failed state with a retry.
    logger.error('scheduling the weekly reminder after a delivery failed', err, { clientId });
  }
}
