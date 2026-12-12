import { withClientLock } from '../db/withClientLock.js';
import { setFutureMessage } from '../orchestration/setFutureMessage.js';
import { logger } from '../util/logger.js';

// Retry delays for the fire-and-forget first-message draft. Without a scheduled message the
// agent never reaches out and the UI shows "drafting…" forever. Each attempt already
// retries transient Gemini errors internally with short backoff (see decide.ts), so this
// outer exponential schedule covers longer outages: ~1.5h of trying before giving up to the logs.
const FIRST_EMAIL_RETRY_DELAYS_MS = [30_000, 120_000, 480_000, 1_800_000, 3_600_000];

/** Fire-and-forget: has the agent draft and schedule the new client's first message. */
export function draftFirstMessage(clientId: string, attempt = 0): void {
  withClientLock(clientId, () => setFutureMessage(clientId, 'kickoff')).catch((err) => {
    logger.error('first message drafting failed', err, { clientId, attempt });
    const delay = FIRST_EMAIL_RETRY_DELAYS_MS[attempt];
    if (delay !== undefined) setTimeout(() => draftFirstMessage(clientId, attempt + 1), delay);
  });
}
