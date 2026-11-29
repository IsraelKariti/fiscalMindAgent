import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getProviderSpec } from '../src/agents/declarationOfCapital/documentFetch/providers.js';

// Harel worker-side spec (openspec `harel-otp-by-sms`): the one-time code goes
// out by SMS, and no client-facing code text points at the inbox.
describe('harel provider spec', () => {
  const spec = getProviderSpec('harel');

  it('is an SMS login that takes every document', () => {
    assert.equal(spec.siteNameHe, 'הראל');
    assert.equal(spec.otpChannel, 'sms');
    assert.equal(spec.takesAllDocuments, true);
  });

  it('code texts name SMS and never the email', () => {
    for (const text of [spec.messages.otpSent, spec.messages.otpRejected]) {
      assert.match(text, /הראל/);
      assert.match(text, /SMS/);
      assert.doesNotMatch(text, /מייל/);
    }
  });
});
