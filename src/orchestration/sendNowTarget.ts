/**
 * The message a "send now" click means, pure. The click is about the message
 * that was scheduled when it arrived. The request then waits for the client
 * lock, and the send worker may hold it: by the time the lock is free that
 * message may be sent and another one (the weekly reminder, a week ahead)
 * scheduled in its place. The click must never send that other message.
 *
 * `seenJobId` = the scheduled job when the click arrived, `currentJobId` = the
 * one found under the lock; null = nothing scheduled.
 */
export type SendNowTarget = 'same' | 'left' | 'none';

export function sendNowTarget(seenJobId: string | null, currentJobId: string | null): SendNowTarget {
  if (seenJobId === null) return 'none';
  return seenJobId === currentJobId ? 'same' : 'left';
}
