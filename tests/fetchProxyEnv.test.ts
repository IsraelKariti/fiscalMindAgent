import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  documentFetchHasOwnProxy,
  documentFetchProxiedProviders,
  documentFetchProxyEnv,
  documentFetchProxyHosts,
  documentFetchSharedProxySet,
} from '../src/config/env.js';
import { containerEnvFor } from '../src/agents/declarationOfCapital/documentFetch/aciSessionPool.js';

const source = {
  DOCUMENT_FETCH_PROXY_PHOENIX: 'http://u:p@brd.superproxy.io:44445',
  DOCUMENT_FETCH_PROXY_MIGDAL: '',
  DOCUMENT_FETCH_MOCK: 'false',
  DATABASE_URL: 'postgres://x',
  BROWSER_RUNNER_TOKEN: 'tok-tok-tok-tok-tok',
};

test('only the DOCUMENT_FETCH_PROXY_* pairs pass through, empty ones dropped, values untouched', () => {
  assert.deepEqual(documentFetchProxyEnv(source), { DOCUMENT_FETCH_PROXY_PHOENIX: 'http://u:p@brd.superproxy.io:44445' });
  assert.deepEqual(documentFetchProxyEnv({}), {});
});

test('the proxied provider ids are listed lower-cased, for logs, never the values', () => {
  assert.deepEqual(documentFetchProxiedProviders(source), ['phoenix']);
  assert.deepEqual(documentFetchProxiedProviders({ DOCUMENT_FETCH_PROXY_HAREL: 'http://h', DOCUMENT_FETCH_PROXY_PHOENIX: 'http://p' }), ['harel', 'phoenix']);
});

const withShared = {
  ...source,
  DOCUMENT_FETCH_PROXY_PHOENIX: 'http://ownUser:ownPass@brd.superproxy.io:44445',
  DOCUMENT_FETCH_PROXY: 'http://sharedUser:sharedPass@brd.superproxy.io:33335',
  DOCUMENT_FETCH_PROXY_BROKEN: 'not a url',
};

test('the shared proxy is forwarded with the others and is never listed as a provider', () => {
  assert.deepEqual(Object.keys(documentFetchProxyEnv(withShared)).sort(), [
    'DOCUMENT_FETCH_PROXY',
    'DOCUMENT_FETCH_PROXY_BROKEN',
    'DOCUMENT_FETCH_PROXY_PHOENIX',
  ]);
  assert.deepEqual(documentFetchProxiedProviders(withShared), ['broken', 'phoenix']);
  assert.equal(documentFetchSharedProxySet(withShared), true);
  assert.equal(documentFetchSharedProxySet(source), false);
  assert.equal(documentFetchSharedProxySet({ DOCUMENT_FETCH_PROXY: '' }), false);
  const vars = containerEnvFor('tok-tok-tok-tok-tok', 600000, documentFetchProxyEnv(withShared));
  assert.deepEqual(
    vars.find((v) => v.name === 'DOCUMENT_FETCH_PROXY'),
    { name: 'DOCUMENT_FETCH_PROXY', secureValue: 'http://sharedUser:sharedPass@brd.superproxy.io:33335' },
  );
});

test('only a variable of its own makes a provider "own-proxied"; the shared one never does', () => {
  assert.equal(documentFetchHasOwnProxy('phoenix', withShared), true);
  assert.equal(documentFetchHasOwnProxy('PHOENIX', withShared), true);
  assert.equal(documentFetchHasOwnProxy('harel', withShared), false);
  assert.equal(documentFetchHasOwnProxy('migdal', withShared), false); // set but empty
});

test('the published proxy hosts hold host and port only, never a user name or a password', () => {
  const hosts = documentFetchProxyHosts(withShared);
  assert.deepEqual(hosts, {
    shared: 'brd.superproxy.io:33335',
    sharedSet: true,
    providers: { phoenix: 'brd.superproxy.io:44445', broken: null },
  });
  const text = JSON.stringify(hosts);
  for (const secret of ['sharedUser', 'sharedPass', 'ownUser', 'ownPass', '@']) assert.equal(text.includes(secret), false, secret);
  assert.deepEqual(documentFetchProxyHosts({}), { shared: null, sharedSet: false, providers: {} });
  // A shared value that is not a URL is still "set", with no host to show.
  assert.deepEqual(documentFetchProxyHosts({ DOCUMENT_FETCH_PROXY: 'brd.superproxy.io:33335' }), { shared: null, sharedSet: true, providers: {} });
});

test('the container gets the token and every proxy as secure values, the TTL as a plain value', () => {
  const vars = containerEnvFor('tok-tok-tok-tok-tok', 600000, documentFetchProxyEnv(source));
  assert.deepEqual(vars, [
    { name: 'BROWSER_RUNNER_TOKEN', secureValue: 'tok-tok-tok-tok-tok' },
    { name: 'DOCUMENT_FETCH_SESSION_TTL_MS', value: '600000' },
    { name: 'DOCUMENT_FETCH_PROXY_PHOENIX', secureValue: 'http://u:p@brd.superproxy.io:44445' },
  ]);
  assert.ok(vars.filter((v) => v.name.startsWith('DOCUMENT_FETCH_PROXY_')).every((v) => v.value === undefined && v.secureValue));
  assert.deepEqual(containerEnvFor('tok-tok-tok-tok-tok', 1, {}).map((v) => v.name), ['BROWSER_RUNNER_TOKEN', 'DOCUMENT_FETCH_SESSION_TTL_MS']);
});
