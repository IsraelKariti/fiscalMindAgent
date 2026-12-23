import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pausedLine, resumeTiming } from '../web/src/components/pausedView.js';
import { resolveTurnActivity } from '../web/src/components/turnActivity.js';

const NOW = Date.parse('2026-12-23T10:00:00Z');
const ago = (s: number): string => new Date(NOW - s * 1000).toISOString();
const ahead = (s: number): string => new Date(NOW + s * 1000).toISOString();

type LineInput = Parameters<typeof pausedLine>[0];

function line(over: Partial<LineInput> = {}): LineInput {
  return { paused: true, goalStatus: 'pending', activity: null, overdueStopped: false, declined: false, ...over };
}

/** The activity the page passes for a paused client, from the same rule the page uses. */
function activityOf(over: { hasScheduled?: boolean; drafting_since?: string | null; draft_failed_at?: string | null }) {
  return resolveTurnActivity({
    client: {
      goal_status: 'pending',
      paused: true,
      handedOff: false,
      deletedAt: null,
      drafting_since: over.drafting_since ?? null,
      processing_since: null,
      draft_failed_at: over.draft_failed_at ?? null,
      outage_held_at: null,
    },
    hasScheduled: over.hasScheduled ?? false,
    planWaitUntil: null,
    lastActivityAt: ago(30),
    now: NOW,
  });
}

describe('pausedLine (openspec `conversation-pause`)', () => {
  it('says "paused" for a paused client with a preserved message', () => {
    assert.equal(pausedLine(line({ activity: activityOf({ hasScheduled: true }) })), 'paused');
  });

  it('says the same for a paused client with nothing preserved', () => {
    assert.equal(pausedLine(line({ activity: activityOf({ hasScheduled: false }) })), 'paused');
  });

  it('keeps the stop explanation of a declined client and of a passed due date', () => {
    assert.equal(pausedLine(line({ declined: true })), 'declined');
    assert.equal(pausedLine(line({ overdueStopped: true })), 'overdue');
    // A decline is the newer and more specific reason when both are marked.
    assert.equal(pausedLine(line({ declined: true, overdueStopped: true })), 'declined');
  });

  it('shows no line while the held first message is being drafted', () => {
    const activity = activityOf({ drafting_since: ago(20) });
    assert.equal(activity, 'drafting');
    assert.equal(pausedLine(line({ activity })), null);
  });

  it('shows no line while the failed-draft notice of the held first message is shown', () => {
    const activity = activityOf({ draft_failed_at: ago(20) });
    assert.equal(activity, 'failed');
    assert.equal(pausedLine(line({ activity })), null);
  });

  it('shows no line for a client that is not paused', () => {
    assert.equal(pausedLine(line({ paused: false })), null);
    assert.equal(pausedLine(line({ paused: false, overdueStopped: true })), null);
  });

  it('shows no line once the goal is complete', () => {
    assert.equal(pausedLine(line({ goalStatus: 'complete' })), null);
  });
});

describe('resumeTiming (openspec `conversation-pause`)', () => {
  it('is scheduled while the planned time is ahead', () => {
    assert.equal(resumeTiming({ scheduledFor: ahead(3600), reviewPending: false, now: NOW }), 'scheduled');
    assert.equal(resumeTiming({ scheduledFor: ahead(1), reviewPending: false, now: NOW }), 'scheduled');
  });

  it('is send_now once the planned time has passed', () => {
    assert.equal(resumeTiming({ scheduledFor: ago(2 * 24 * 3600), reviewPending: false, now: NOW }), 'send_now');
  });

  it('is send_now at the planned time itself, as the server sends when the time is not ahead', () => {
    assert.equal(resumeTiming({ scheduledFor: new Date(NOW).toISOString(), reviewPending: false, now: NOW }), 'send_now');
  });

  it('is awaiting_approval for a message in admin review, whatever the clock says', () => {
    assert.equal(resumeTiming({ scheduledFor: ahead(3600), reviewPending: true, now: NOW }), 'awaiting_approval');
    assert.equal(resumeTiming({ scheduledFor: ago(3600), reviewPending: true, now: NOW }), 'awaiting_approval');
  });

  it('moves from scheduled to send_now as the clock passes the planned time', () => {
    const scheduledFor = ahead(60);
    assert.equal(resumeTiming({ scheduledFor, reviewPending: false, now: NOW }), 'scheduled');
    assert.equal(resumeTiming({ scheduledFor, reviewPending: false, now: NOW + 61_000 }), 'send_now');
  });
});
