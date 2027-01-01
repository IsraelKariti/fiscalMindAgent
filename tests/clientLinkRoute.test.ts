import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import { adminGetClientLinkWith, type ClientLinkReads } from '../src/api/clientLinkAdmin.js';

// openspec `client-links`: GET /api/admin/clients/:clientId/link, with its three
// reads replaced by stubs. Nothing is read from a database.

const CLIENT = '3fc3a3c6-0c0b-4721-ba3b-45126f978a9d';
const ACCOUNTANT = '0d0f3a52-8a0e-4c57-9f0c-0c5b7a2f1e11';
const INSTANCE = '7b1e9a3c-5d2f-4e8a-b6c1-2f3a4b5c6d7e';

interface Answer {
  status: number;
  body: unknown;
}

/** Runs the handler for one client id and returns what it answered, and which reads it made. */
async function ask(clientId: string, over: Partial<ClientLinkReads> = {}): Promise<Answer & { reads: string[] }> {
  const reads: string[] = [];
  const handler = adminGetClientLinkWith({
    getClient: async (id) => {
      reads.push(`client:${id}`);
      return id === CLIENT ? { id, user_id: ACCOUNTANT, agent_instance_id: INSTANCE, deleted_at: null } : null;
    },
    getUser: async (id) => {
      reads.push(`user:${id}`);
      return { id, email: 'office@example.test', name: 'Example Office', hebrew_name: null };
    },
    getInstance: async (id) => {
      reads.push(`instance:${id}`);
      return { id, agent_type: 'declaration_of_capital' };
    },
    ...over,
  });
  const answer: Answer = { status: 200, body: undefined };
  const res = {
    status(code: number) {
      answer.status = code;
      return this;
    },
    json(body: unknown) {
      answer.body = body;
      return this;
    },
  };
  await handler({ params: { clientId } } as unknown as Request, res as unknown as Response, () => undefined);
  return { ...answer, reads };
}

describe('GET /api/admin/clients/:clientId/link', () => {
  it('answers the accountant and the agent of an existing client, and nothing of the client itself', async () => {
    const answer = await ask(CLIENT);
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, {
      clientId: CLIENT,
      deleted: false,
      accountant: { id: ACCOUNTANT, email: 'office@example.test', name: 'Example Office' },
      agent: { instanceId: INSTANCE, agentType: 'declaration_of_capital' },
    });
  });

  it('prefers the Hebrew name of the accountant', async () => {
    const answer = await ask(CLIENT, { getUser: async (id) => ({ id, email: 'office@example.test', name: 'Example Office', hebrew_name: ' משרד לדוגמה ' }) });
    assert.equal((answer.body as { accountant: { name: string } }).accountant.name, 'משרד לדוגמה');
  });

  it('answers a deleted client, marked as deleted', async () => {
    const answer = await ask(CLIENT, { getClient: async (id) => ({ id, user_id: ACCOUNTANT, agent_instance_id: INSTANCE, deleted_at: new Date('2026-12-01T10:00:00Z') }) });
    assert.equal(answer.status, 200);
    assert.equal((answer.body as { deleted: boolean }).deleted, true);
  });

  it('answers 404 for an id that matches no client', async () => {
    const answer = await ask('11111111-2222-4333-8444-555555555555');
    assert.equal(answer.status, 404);
    assert.deepEqual(answer.body, { error: 'Client not found.', code: 'client_not_found' });
  });

  it('answers 404 for a malformed id, and reads nothing', async () => {
    for (const id of ['not-a-uuid', `${CLIENT}?x=1`, 'https://example.test/', '']) {
      const answer = await ask(id);
      assert.equal(answer.status, 404, id);
      assert.deepEqual(answer.reads, [], id);
    }
  });

  it('answers 404 for a client with no accountant or no agent', async () => {
    const noAccountant = await ask(CLIENT, { getClient: async (id) => ({ id, user_id: null, agent_instance_id: INSTANCE, deleted_at: null }) });
    assert.equal(noAccountant.status, 404);
    const noAgent = await ask(CLIENT, { getClient: async (id) => ({ id, user_id: ACCOUNTANT, agent_instance_id: null, deleted_at: null }) });
    assert.equal(noAgent.status, 404);
    const goneAccountant = await ask(CLIENT, { getUser: async () => null });
    assert.equal(goneAccountant.status, 404);
    const goneAgent = await ask(CLIENT, { getInstance: async () => null });
    assert.equal(goneAgent.status, 404);
  });
});
