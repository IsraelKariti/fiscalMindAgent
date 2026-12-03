import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `accountant-anthropic-key`: an accountant with dedicated Anthropic
// keys is served by those keys only. The attempt loop walks main → backup
// when Anthropic refuses a key, holds the call when no key is left, and never
// sends on the generic key; a key rejection opens no provider hold, a server
// error on a dedicated key does. Everything here is driven through stubs —
// no provider, no database.

for (const [key, value] of Object.entries({
  DATABASE_URL: 'postgres://test',
  REDIS_URL: 'redis://test',
  GEMINI_API_KEY: 'test',
  ANTHROPIC_API_KEY: 'test',
  OPENAI_API_KEY: 'test',
  SECRET_ENC_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  RESEND_API_KEY: 'test',
})) {
  process.env[key] ??= value;
}

const Anthropic = (await import('@anthropic-ai/sdk')).default;
const { runAttempts } = await import('../src/gemini/keyAttempts.js');
const { dedicatedKeyRejectionOf, holdsAfterFailures, holdsForCaller, isKeyHeld, keyHoldReason, outageKindOf, routeUnderHold } = await import('../src/gemini/outageRules.js');
const { ProviderHeldError, isAccountantKeysHeld, isProviderHeld } = await import('../src/gemini/providerOutage.js');
const { keyRejectionReports, keyStateOf, looksLikeAnthropicKey } = await import('../src/gemini/anthropicKeys.js');
const { keyCheckFailureKind } = await import('../src/gemini/anthropicKeyCheck.js');
const { keySwitchStepOf } = await import('../src/gemini/wireRequest.js');
type AccountantKeyState = import('../src/gemini/outageRules.js').AccountantKeyState;
type DedicatedKey = import('../src/gemini/outageRules.js').DedicatedKey;
type AttemptDeps<T> = import('../src/gemini/keyAttempts.js').AttemptDeps<T>;

const apiError = (status: number, message: string) => new Anthropic.APIError(status, { type: 'error', error: { type: 'x', message } }, message, undefined);
const invalidKey = apiError(401, 'invalid x-api-key');
const creditTooLow = apiError(400, 'Your credit balance is too low to access the Anthropic API.');
const usageLimit = apiError(400, 'You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.');
const rateLimit = apiError(429, 'This request would exceed your organization rate limit');
const serverError = apiError(500, 'Internal server error');
const badRequest = apiError(400, 'messages: text content blocks must be non-empty');
const timeout = Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
const network = new Anthropic.APIConnectionError({ message: 'socket hang up' });

const MAIN: DedicatedKey = { slot: 'main', apiKey: 'sk-ant-main-secret-0000000000000000Ab3d', hint: 'Ab3d' };
const BACKUP: DedicatedKey = { slot: 'backup', apiKey: 'sk-ant-backup-secret-00000000000000Zx9q', hint: 'Zx9q' };
const both = (): AccountantKeyState => ({ dedicated: true, userId: 'acc-1', usable: [MAIN, BACKUP], rejected: [] });
const mainOnly = (): AccountantKeyState => ({ dedicated: true, userId: 'acc-1', usable: [MAIN], rejected: [] });

/** A loop run over a scripted provider: `answers` per key slot (or 'generic'), each an error to throw or a value to return. */
function run(keys: AccountantKeyState, answers: Record<string, unknown[]>, maxAttempts = 5) {
  const sentOn: string[] = [];
  const setAside: string[] = [];
  const changes: string[] = [];
  let backoffs = 0;
  const deps: AttemptDeps<string> = {
    keys,
    maxAttempts,
    send: async (key) => {
      const slot = key?.slot ?? 'generic';
      sentOn.push(slot);
      const next = (answers[slot] ?? []).shift();
      if (next === undefined) throw new Error(`no scripted answer for ${slot}`);
      if (next instanceof Error) throw next;
      return String(next);
    },
    isRetryable: (err) => err === rateLimit || err === serverError || err === timeout || err === network,
    rejectionOf: dedicatedKeyRejectionOf,
    setAside: async (key, kind) => {
      setAside.push(`${key.slot}:${kind}`);
    },
    onKeyChange: (from, to, kind) => changes.push(`${from.slot}->${to.slot}:${kind}`),
    backoff: async () => {
      backoffs += 1;
    },
    heldError: (kind, message) => new ProviderHeldError('anthropic', kind ?? 'auth', message, keys.dedicated ? keys.userId : null),
  };
  return runAttempts(deps).then((result) => ({ result, sentOn, setAside, changes, backoffs: () => backoffs }));
}

describe('dedicatedKeyRejectionOf', () => {
  it('sets a key aside at once for a refusal of the key or its workspace', () => {
    assert.deepEqual(dedicatedKeyRejectionOf(invalidKey), { when: 'now', kind: 'auth' });
    assert.deepEqual(dedicatedKeyRejectionOf(creditTooLow), { when: 'now', kind: 'billing' });
    assert.deepEqual(dedicatedKeyRejectionOf(usageLimit), { when: 'now', kind: 'quota' });
  });

  it('sets a key aside for a rate limit only after the retries', () => {
    assert.deepEqual(dedicatedKeyRejectionOf(rateLimit), { when: 'after_retries', kind: 'rate_limit' });
  });

  it('says nothing about the key for a server error, a timeout, a network failure or a plain bad request', () => {
    for (const err of [serverError, timeout, network, badRequest]) assert.equal(dedicatedKeyRejectionOf(err), null);
  });

  it('reads the Anthropic usage-limit 400 as quota', () => {
    assert.equal(outageKindOf(usageLimit), 'quota');
  });
});

describe('the attempt loop of an accountant with dedicated keys', () => {
  it('sends on the main key', async () => {
    const { result, sentOn } = await run(both(), { main: ['answer'] });
    assert.deepEqual(result, { ok: true, value: 'answer', attempts: 1, key: MAIN });
    assert.deepEqual(sentOn, ['main']);
  });

  it('a refused main key is set aside and the backup key answers the same call, without a back-off', async () => {
    const { result, sentOn, setAside, changes, backoffs } = await run(both(), { main: [invalidKey], backup: ['answer'] });
    assert.equal(result.ok, true);
    assert.equal(result.key, BACKUP);
    assert.equal(result.attempts, 2);
    assert.deepEqual(sentOn, ['main', 'backup']);
    assert.deepEqual(setAside, ['main:auth']);
    assert.deepEqual(changes, ['main->backup:auth']);
    assert.equal(backoffs(), 0);
  });

  it('both keys refused: the call is held for this accountant and nothing goes on the generic key', async () => {
    const { result, sentOn, setAside } = await run(both(), { main: [invalidKey], backup: [creditTooLow], generic: ['never'] });
    assert.equal(result.ok, false);
    assert.ok(!result.ok && isAccountantKeysHeld(result.error));
    assert.ok(!result.ok && (result.error as InstanceType<typeof ProviderHeldError>).kind === 'billing');
    assert.deepEqual(sentOn, ['main', 'backup']);
    assert.deepEqual(setAside, ['main:auth', 'backup:billing']);
  });

  it('a refused main key with no backup key holds the call', async () => {
    const { result, sentOn } = await run(mainOnly(), { main: [usageLimit], generic: ['never'] });
    assert.ok(!result.ok && isAccountantKeysHeld(result.error));
    assert.deepEqual(sentOn, ['main']);
  });

  it('no usable key: refused before any request', async () => {
    const keys: AccountantKeyState = { dedicated: true, userId: 'acc-1', usable: [], rejected: [{ slot: 'main', hint: 'Ab3d', kind: 'auth', error: 'invalid x-api-key', at: new Date() }] };
    const { result, sentOn } = await run(keys, { generic: ['never'] });
    assert.deepEqual(sentOn, []);
    assert.ok(!result.ok && result.attempts === 0 && isAccountantKeysHeld(result.error));
  });

  it('a rate limit that passes keeps the main key', async () => {
    const { result, sentOn, setAside, backoffs } = await run(both(), { main: [rateLimit, 'answer'] });
    assert.equal(result.ok && result.key, MAIN);
    assert.deepEqual(sentOn, ['main', 'main']);
    assert.deepEqual(setAside, []);
    assert.equal(backoffs(), 1);
  });

  it('a rate limit that outlives the retries sets the main key aside and moves to the backup key with a fresh count', async () => {
    const { result, sentOn, setAside } = await run(both(), { main: [rateLimit, rateLimit], backup: [rateLimit, 'answer'] }, 2);
    assert.equal(result.ok && result.key, BACKUP);
    assert.deepEqual(sentOn, ['main', 'main', 'backup', 'backup']);
    assert.deepEqual(setAside, ['main:rate_limit']);
  });

  it('a server error retries on the same key and leaves as a normal provider error', async () => {
    const { result, sentOn, setAside } = await run(both(), { main: [serverError, serverError] }, 2);
    assert.ok(!result.ok && result.error === serverError);
    assert.deepEqual(sentOn, ['main', 'main']);
    assert.deepEqual(setAside, []);
    // …and that error opens the provider hold like one on the generic key; a key rejection never does.
    assert.equal(holdsAfterFailures([{ model: 'claude-opus-5', err: serverError }])[0]?.kind, 'server');
  });

  it('a plain bad request fails the call on the key in use and sets nothing aside', async () => {
    const { result, sentOn, setAside } = await run(both(), { main: [badRequest] });
    assert.ok(!result.ok && result.error === badRequest);
    assert.deepEqual(sentOn, ['main']);
    assert.deepEqual(setAside, []);
  });

  it('an accountant without dedicated keys uses the generic key with the usual retries', async () => {
    const { result, sentOn, setAside } = await run({ dedicated: false }, { generic: [invalidKey] });
    assert.ok(!result.ok && result.error === invalidKey && result.key === null);
    assert.deepEqual(sentOn, ['generic']);
    assert.deepEqual(setAside, []);
  });
});

describe('a key rejection and the provider hold', () => {
  it('the held error of an accountant opens no provider hold', () => {
    const held = new ProviderHeldError('anthropic', 'auth', 'invalid x-api-key', 'acc-1');
    assert.ok(isProviderHeld(held) && isAccountantKeysHeld(held));
    assert.deepEqual(holdsAfterFailures([{ model: 'claude-opus-5', err: held }]), []);
  });

  it('a provider hold is not an accountant hold', () => {
    assert.equal(isAccountantKeysHeld(new ProviderHeldError('anthropic', 'billing', 'credit')), false);
  });
});

describe('holdsForCaller', () => {
  const rejected = [
    { slot: 'backup' as const, hint: 'Zx9q', kind: 'billing' as const, error: 'credit too low', at: new Date('2026-12-04T10:05:00Z') },
    { slot: 'main' as const, hint: 'Ab3d', kind: 'auth' as const, error: 'invalid x-api-key', at: new Date('2026-12-04T10:00:00Z') },
  ];
  const keyHeld: AccountantKeyState = { dedicated: true, userId: 'acc-1', usable: [], rejected };

  it('adds an Anthropic hold for this call when the accountant has no usable key, naming the main key`s reason', () => {
    const holds = holdsForCaller({}, keyHeld);
    assert.equal(holds.anthropic?.kind, 'auth');
    assert.equal(holds.anthropic?.message, 'invalid x-api-key');
    assert.equal(holds.anthropic?.since, '2026-12-04T10:05:00.000Z');
    assert.deepEqual(keyHoldReason(keyHeld), { kind: 'auth', message: 'invalid x-api-key' });
  });

  it('routes such a call to a backup model on another provider, or refuses it', () => {
    assert.deepEqual(routeUnderHold(holdsForCaller({}, keyHeld), 'anthropic', 'gemini'), { route: 'backup' });
    assert.equal(routeUnderHold(holdsForCaller({}, keyHeld), 'anthropic', null).route, 'held');
    // Anthropic as the backup model: the Gemini primary still serves.
    assert.deepEqual(routeUnderHold(holdsForCaller({}, keyHeld), 'gemini', 'anthropic'), { route: 'primary' });
  });

  it('changes nothing for an accountant with a usable key or without dedicated keys', () => {
    assert.deepEqual(holdsForCaller({}, both()), {});
    assert.deepEqual(holdsForCaller({}, { dedicated: false }), {});
    assert.equal(isKeyHeld(both()), false);
    assert.equal(isKeyHeld({ dedicated: false }), false);
  });

  it('never removes a provider hold: while Anthropic is held, a working dedicated key waits too', () => {
    const providerHold = { anthropic: { since: '2026-12-04T09:00:00.000Z', kind: 'billing' as const, message: 'credit', model: 'claude-opus-5', lastProbeAt: null, lastError: null } };
    assert.equal(holdsForCaller(providerHold, both()), providerHold);
    assert.equal(routeUnderHold(holdsForCaller(providerHold, both()), 'anthropic', null).route, 'held');
    assert.equal(holdsForCaller(providerHold, keyHeld), providerHold);
  });
});

describe('keyStateOf', () => {
  const row = (slot: 'main' | 'backup', over: Record<string, unknown> = {}) => ({
    userId: 'acc-1',
    slot,
    apiKey: slot === 'main' ? MAIN.apiKey : BACKUP.apiKey,
    hint: slot === 'main' ? 'Ab3d' : 'Zx9q',
    rejectedAt: null,
    rejectedKind: null,
    rejectedError: null,
    ...over,
  });

  it('no row: the generic key serves', () => {
    assert.deepEqual(keyStateOf('acc-1', []), { dedicated: false });
  });

  it('orders the usable keys main first, whatever order the rows come in', () => {
    const state = keyStateOf('acc-1', [row('backup'), row('main')] as never);
    assert.ok(state.dedicated);
    assert.deepEqual(state.dedicated && state.usable.map((k) => k.slot), ['main', 'backup']);
  });

  it('a set-aside key and an unreadable key are not usable, and the accountant stays dedicated', () => {
    const state = keyStateOf('acc-1', [row('main', { rejectedAt: new Date(), rejectedKind: 'auth', rejectedError: 'invalid x-api-key' }), row('backup', { apiKey: null })] as never);
    assert.ok(state.dedicated && state.usable.length === 0);
    assert.deepEqual(state.dedicated && state.rejected.map((r) => `${r.slot}:${r.kind}`), ['main:auth', 'backup:unreadable']);
    assert.equal(isKeyHeld(state), true);
  });
});

describe('keyRejectionReports', () => {
  const base = { userId: 'acc-1', accountant: 'Cohen & Co', slot: 'main' as const, hint: 'Ab3d', kind: 'billing' as const, message: 'Your credit balance is too low' };

  it('a set-aside key with the other key working: one audit row and one warning alert, throttled per key', () => {
    const { audit, alerts } = keyRejectionReports({ ...base, usableLeft: 1 });
    assert.equal(audit.action, 'llm.dedicated_key_rejected');
    assert.equal(audit.severity, 'warning');
    assert.deepEqual(alerts.map((a) => `${a.rule}|${a.scopeKey}|${a.severity}|${a.throttleMinutes}`), ['llm.dedicated_key_rejected|acc-1:main|warning|60']);
    assert.ok(alerts[0]!.title.includes('Cohen & Co'));
  });

  it('no usable key left: a critical alert for the accountant too', () => {
    const { alerts } = keyRejectionReports({ ...base, slot: 'backup', hint: 'Zx9q', usableLeft: 0 });
    assert.deepEqual(alerts.map((a) => `${a.rule}|${a.scopeKey}|${a.severity}`), ['llm.dedicated_key_rejected|acc-1:backup|warning', 'llm.accountant_keys_unusable|acc-1|critical']);
  });

  it('names the key by its slot and last 4 characters, and caps the error text', () => {
    const reports = keyRejectionReports({ ...base, message: 'x'.repeat(2000), usableLeft: 0 });
    assert.equal((reports.audit.detail as Record<string, unknown>).keyHint, 'Ab3d');
    assert.equal(String((reports.audit.detail as Record<string, unknown>).error).length, 600);
    assert.ok(!JSON.stringify(reports).includes('sk-ant'));
  });
});

describe('looksLikeAnthropicKey', () => {
  it('accepts an API key and refuses plain text and an admin key', () => {
    assert.equal(looksLikeAnthropicKey('sk-ant-api03-abcdefghijklmnopqrstuvwxyz_0123456789-AA'), 'ok');
    assert.equal(looksLikeAnthropicKey('hello'), 'not_a_key');
    assert.equal(looksLikeAnthropicKey('sk-ant-short'), 'not_a_key');
    assert.equal(looksLikeAnthropicKey(' sk-ant-api03-abcdefghijklmnopqrstuvwxyz'), 'not_a_key');
    assert.equal(looksLikeAnthropicKey('sk-ant-admin01-abcdefghijklmnopqrstuvwxyz'), 'admin_key');
  });
});

describe('keyCheckFailureKind', () => {
  it('names the kind of a refusal, and nothing when Anthropic did not answer', () => {
    assert.equal(keyCheckFailureKind(invalidKey), 'auth');
    assert.equal(keyCheckFailureKind(creditTooLow), 'billing');
    assert.equal(keyCheckFailureKind(usageLimit), 'quota');
    assert.equal(keyCheckFailureKind(rateLimit), 'rate_limit');
    assert.equal(keyCheckFailureKind(apiError(404, 'model not found')), 'auth');
    assert.equal(keyCheckFailureKind(serverError), null);
    assert.equal(keyCheckFailureKind(network), null);
    assert.equal(keyCheckFailureKind(timeout), null);
  });
});

describe('keySwitchStepOf', () => {
  it('names the two keys by slot and last 4 characters only', () => {
    const step = keySwitchStepOf('planner', 'claude-opus-5', MAIN, BACKUP, 'auth', 'invalid x-api-key');
    assert.equal(step.action, 'api_key_switch');
    assert.deepEqual(step.detail, {
      purpose: 'planner',
      model: 'claude-opus-5',
      from_key: 'main ····Ab3d',
      to_key: 'backup ····Zx9q',
      failure_reason: 'auth',
      failure_error: 'invalid x-api-key',
    });
    const text = JSON.stringify(step);
    assert.ok(!text.includes(MAIN.apiKey) && !text.includes(BACKUP.apiKey));
  });
});
