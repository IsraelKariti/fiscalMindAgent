import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sendNowTarget } from '../src/orchestration/sendNowTarget.js';

// A "send now" click means the message that was scheduled when it arrived. Found 2026-12-20: the click
// waited for the client lock while the intro was being sent (13 seconds), and then sent the weekly
// reminder that had just been scheduled for a week later.
describe('sendNowTarget: the message a "send now" click means', () => {
  const intro = 'send_email:client-1:intro';
  const reminder = 'send_email:client-1:reminder';

  it('the same message is still scheduled: it is sent now', () => {
    assert.equal(sendNowTarget(intro, intro), 'same');
  });

  it('another message took its place while the click waited: nothing is sent now', () => {
    assert.equal(sendNowTarget(intro, reminder), 'left');
  });

  it('the message left and nothing is scheduled: nothing is sent now', () => {
    assert.equal(sendNowTarget(intro, null), 'left');
  });

  it('nothing was scheduled at the click: a message scheduled later is not sent', () => {
    assert.equal(sendNowTarget(null, null), 'none');
    assert.equal(sendNowTarget(null, reminder), 'none');
  });
});
