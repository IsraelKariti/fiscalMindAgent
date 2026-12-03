import { strict as assert } from 'node:assert';
import { test } from 'node:test';

// The runner env is read at import time: set the variables first.
process.env['DOCUMENT_FETCH_PROXY_PHOENIX'] = 'http://brd-customer-x-zone-phoenix_il:s3cret-pw@brd.superproxy.io:44445';
process.env['DOCUMENT_FETCH_PROXY_BROKEN'] = 'not a url at all';

const { hasOwnProxy, parseProxySetting, proxyFor, proxyVarName, runnerEnv } = await import('../src/browserRunner/env.js');

// Explicit sources, so the tests never depend on what the developer's .env holds.
const PHOENIX = 'http://brd-customer-x-zone-phoenix_il:s3cret-pw@brd.superproxy.io:44445';
const SHARED = 'http://brd-customer-x-zone-shared:sh4red-pw@brd.superproxy.io:33335';
const OWN_ONLY = { proxies: { phoenix: PHOENIX, broken: 'not a url at all' } };
const WITH_SHARED = { ...OWN_ONLY, sharedProxy: SHARED };

test('proxy variables are collected per provider id, lower-cased, without parsing', () => {
  assert.equal(runnerEnv.proxies['phoenix'], 'http://brd-customer-x-zone-phoenix_il:s3cret-pw@brd.superproxy.io:44445');
  assert.equal(runnerEnv.proxies['broken'], 'not a url at all');
  assert.equal(runnerEnv.proxies['harel'], undefined);
});

test('proxyFor parses the configured proxy into server, credentials and host', () => {
  const p = proxyFor('phoenix');
  assert.ok(p);
  assert.equal(p.server, 'http://brd.superproxy.io:44445');
  assert.equal(p.username, 'brd-customer-x-zone-phoenix_il');
  assert.equal(p.password, 's3cret-pw');
  assert.equal(p.host, 'brd.superproxy.io:44445');
});

test('a provider without a variable is direct (null), whatever the case of the id', () => {
  assert.equal(proxyFor('harel', OWN_ONLY), null);
  assert.equal(proxyFor('HAREL', OWN_ONLY), null);
  assert.equal(parseProxySetting('harel', undefined), null);
  assert.equal(parseProxySetting('harel', ''), null);
});

test('a malformed value throws an error that names the variable and never quotes the value', () => {
  assert.equal(proxyVarName('phoenix'), 'DOCUMENT_FETCH_PROXY_PHOENIX');
  assert.throws(() => proxyFor('broken'), (err: Error) => {
    assert.match(err.message, /DOCUMENT_FETCH_PROXY_BROKEN is not a proxy URL/);
    assert.ok(!err.message.includes('not a url at all'));
    return true;
  });
  assert.throws(() => parseProxySetting('phoenix', 'ftp://user:pw@host:1'), /DOCUMENT_FETCH_PROXY_PHOENIX is not a proxy URL/);
  assert.throws(() => parseProxySetting('phoenix', 'http://user:pw@'), (err: Error) => !err.message.includes('pw'));
});

test('encoded characters in the credentials are decoded', () => {
  const p = parseProxySetting('x', 'http://us%40er:p%23w@proxy.example:8080');
  assert.ok(p);
  assert.equal(p.username, 'us@er');
  assert.equal(p.password, 'p#w');
});

test('the shared proxy serves a provider without its own; a provider\'s own variable wins', () => {
  const harel = proxyFor('harel', WITH_SHARED);
  assert.ok(harel);
  assert.equal(harel.host, 'brd.superproxy.io:33335');
  assert.equal(harel.username, 'brd-customer-x-zone-shared');
  assert.equal(proxyFor('phoenix', WITH_SHARED)?.host, 'brd.superproxy.io:44445');
  assert.equal(proxyFor('harel', { proxies: {}, sharedProxy: '' }), null);
  // Only a variable of its own counts as "own": the shared one never does.
  assert.equal(hasOwnProxy('phoenix', WITH_SHARED), true);
  assert.equal(hasOwnProxy('PHOENIX', WITH_SHARED), true);
  assert.equal(hasOwnProxy('harel', WITH_SHARED), false);
});

test('a malformed value names the variable that held it: the provider\'s own, or the shared one', () => {
  assert.throws(() => proxyFor('broken', WITH_SHARED), /DOCUMENT_FETCH_PROXY_BROKEN is not a proxy URL/);
  assert.throws(() => proxyFor('harel', { proxies: {}, sharedProxy: 'nope nope' }), (err: Error) => {
    assert.equal(err.message, 'DOCUMENT_FETCH_PROXY is not a proxy URL');
    return true;
  });
});

test('launchOptionsFor follows the route: direct reads no proxy, proxy uses the available one or fails', async () => {
  const { launchOptionsFor } = await import('../src/browserRunner/launch.js');
  const plain = launchOptionsFor('harel', 'direct', OWN_ONLY);
  // Direct: no proxy option, even with a proxy available, and a malformed variable is never read.
  assert.deepEqual(launchOptionsFor('phoenix', 'direct', WITH_SHARED), plain);
  assert.deepEqual(launchOptionsFor('broken', 'direct', WITH_SHARED), plain);
  assert.deepEqual(plain.egress, { mode: 'direct' });
  assert.equal(plain.options.proxy, undefined);
  // Proxy: the provider's own, else the shared one.
  assert.deepEqual(launchOptionsFor('phoenix', 'proxy', WITH_SHARED).egress, { mode: 'proxy', host: 'brd.superproxy.io:44445' });
  const shared = launchOptionsFor('harel', 'proxy', WITH_SHARED);
  assert.deepEqual(shared.egress, { mode: 'proxy', host: 'brd.superproxy.io:33335' });
  assert.deepEqual(shared.options.proxy, { server: 'http://brd.superproxy.io:33335', username: 'brd-customer-x-zone-shared', password: 'sh4red-pw' });
  assert.equal(JSON.stringify(shared.egress).includes('sh4red'), false);
  // Proxy with none available: fails naming both variables, never a silent direct launch.
  assert.throws(() => launchOptionsFor('harel', 'proxy', OWN_ONLY), (err: Error) => {
    assert.equal(err.message, 'no proxy is configured for harel: set DOCUMENT_FETCH_PROXY_HAREL or DOCUMENT_FETCH_PROXY');
    return true;
  });
  // Proxy with a malformed variable: fails naming it.
  assert.throws(() => launchOptionsFor('broken', 'proxy', WITH_SHARED), /DOCUMENT_FETCH_PROXY_BROKEN is not a proxy URL/);
  // No route given (scripts): the default — the provider's own variable only, the shared one never.
  assert.deepEqual(launchOptionsFor('harel', undefined, WITH_SHARED), plain);
  assert.deepEqual(launchOptionsFor('phoenix', undefined, WITH_SHARED).egress, { mode: 'proxy', host: 'brd.superproxy.io:44445' });
  assert.deepEqual(launchOptionsFor(undefined, 'proxy', WITH_SHARED), plain);
});

test('launchOptionsFor adds the proxy launch option for a routed provider and nothing for the others', async () => {
  const { launchOptionsFor } = await import('../src/browserRunner/launch.js');
  const direct = launchOptionsFor('harel', undefined, OWN_ONLY);
  assert.deepEqual(direct.egress, { mode: 'direct' });
  assert.deepEqual(direct.options, {
    channel: 'chrome',
    headless: false,
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--disable-blink-features=AutomationControlled', '--disable-quic'],
  });
  assert.deepEqual(launchOptionsFor(undefined).options, direct.options);
  const routed = launchOptionsFor('phoenix');
  assert.deepEqual(routed.egress, { mode: 'proxy', host: 'brd.superproxy.io:44445' });
  assert.deepEqual(routed.options.args, direct.options.args);
  assert.deepEqual(routed.options.proxy, {
    server: 'http://brd.superproxy.io:44445',
    username: 'brd-customer-x-zone-phoenix_il',
    password: 's3cret-pw',
  });
  assert.equal(JSON.stringify(routed.egress).includes('s3cret'), false);
});
