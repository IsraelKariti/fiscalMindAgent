import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { clientLinkOf, clientWorkspaceHash, isClientHash, isClientId, parseClientHash } from '../web/src/components/clientLink.js';

// openspec `client-links`: the address of one client that holds only its id.

const ID = '3fc3a3c6-0c0b-4721-ba3b-45126f978a9d';
const INSTANCE = '7b1e9a3c-5d2f-4e8a-b6c1-2f3a4b5c6d7e';
const ORIGIN = 'https://agent.fiscalmind.app';

test('clientLinkOf: origin + #/clients/<id>, and nothing else', () => {
  assert.equal(clientLinkOf(ID, ORIGIN), `${ORIGIN}/#/clients/${ID}`);
});

test('parseClientHash: valid link, with and without a trailing slash', () => {
  assert.equal(parseClientHash(`#/clients/${ID}`), ID);
  assert.equal(parseClientHash(`#/clients/${ID}/`), ID);
});

test('parseClientHash: round trip through clientLinkOf', () => {
  const link = clientLinkOf(ID, ORIGIN);
  assert.equal(parseClientHash(link.slice(link.indexOf('#'))), ID);
});

test('parseClientHash: malformed id, stray %, other hashes', () => {
  assert.equal(parseClientHash('#/clients/not-a-uuid'), null);
  assert.equal(parseClientHash(`#/clients/${ID}?x=1`), null);
  assert.equal(parseClientHash('#/clients/%'), null);
  assert.equal(parseClientHash('#/clients'), null);
  assert.equal(parseClientHash(`#/clients/${ID}/extra`), null);
  assert.equal(parseClientHash(`#/steps/${ID}`), null);
  // The address of a client inside an account is not a client link.
  assert.equal(parseClientHash(`#/agents/${INSTANCE}/clients/${ID}`), null);
  assert.equal(parseClientHash(`#/as/office%40example.test/agents/${INSTANCE}/clients/${ID}`), null);
});

test('isClientHash: the namespace, even when the id is malformed', () => {
  assert.equal(isClientHash('#/clients/not-a-uuid'), true);
  assert.equal(isClientHash('#/clients'), true);
  assert.equal(isClientHash('#/clientsX'), false);
  assert.equal(isClientHash(`#/agents/${INSTANCE}/clients/${ID}`), false);
  assert.equal(isClientHash('#/'), false);
});

test('isClientId: a UUID and nothing around it', () => {
  assert.equal(isClientId(ID), true);
  assert.equal(isClientId(ID.toUpperCase()), true);
  assert.equal(isClientId(` ${ID}`), false);
  assert.equal(isClientId(`${ID}/`), false);
  assert.equal(isClientId(`https://example.test/#/clients/${ID}`), false);
  assert.equal(isClientId('not-a-uuid'), false);
  assert.equal(isClientId(42), false);
  assert.equal(isClientId(null), false);
});

test('clientWorkspaceHash: the address the workspace reads under "view as"', () => {
  assert.equal(clientWorkspaceHash('office@example.test', INSTANCE, ID), `#/as/office%40example.test/agents/${INSTANCE}/clients/${ID}`);
});
