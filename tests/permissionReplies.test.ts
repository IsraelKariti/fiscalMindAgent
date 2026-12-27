import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import { can, keyHintFor, MASKED_KEY_HINT } from '../src/api/permissions/access.js';
import { clientFor, partFor } from '../src/api/permissions/workspaceReplies.js';

// openspec `granular-permissions`: what a request may use, and the replies
// that carry more than one item. Pure: the request is a plain object.

const limited = (...keys: string[]): Request => ({ adminLevel: 'limited', adminPermissions: new Set(keys) }) as unknown as Request;
const fullAdmin = { adminLevel: 'full', adminPermissions: new Set<string>() } as unknown as Request;
/** An accountant, a staff viewer, or a limited admin in his own workspace: no admin level on the request. */
const notAdmin = {} as unknown as Request;

describe('can', () => {
  it('asks a limited admin for the row, and nobody else', () => {
    assert.equal(can(limited('see.files'), 'see.files'), true);
    assert.equal(can(limited('see.files'), 'see.documents'), false);
    assert.equal(can(limited(), 'see.files'), false);
    assert.equal(can(fullAdmin, 'see.files'), true);
    assert.equal(can(notAdmin, 'ws.client.delete'), true);
  });
});

describe('the hint of a saved key', () => {
  it('is shown only with the row that changes the keys', () => {
    assert.equal(keyHintFor(limited('screen.accountants'), 'Ab12'), MASKED_KEY_HINT);
    assert.equal(keyHintFor(limited('anthropic_keys.edit'), 'Ab12'), 'Ab12');
    assert.equal(keyHintFor(fullAdmin, 'Ab12'), 'Ab12');
    assert.equal(keyHintFor(limited(), null), null);
  });
});

describe('a client as a limited admin may read it', () => {
  const client = {
    id: 'c1',
    name: 'Dana',
    goal_status: 'collecting',
    paused: false,
    email_address: 'dana@x.co',
    phone: '050-1234567',
    wa_phone: '+972501234567',
    occupation: 'teacher',
    company: 'School',
    notes: 'a note',
    wa_opted_in_at: '2026-01-01',
    wa_opted_in_by: 'u1',
    wa_opted_out_at: null,
    wa_enabled: true,
    agent_fields: { due_date: '2026-12-31', id_number: '123', file_number: '77', tax_advisor: 'Avi', declined_at: null, form_answers: [{ question: 'q', answer: 'a' }] },
  };

  it('with the client list alone: the name and the state of the conversation', () => {
    const seen = clientFor(limited('see.clients'), client);
    assert.equal(seen.name, 'Dana');
    assert.equal(seen.goal_status, 'collecting');
    assert.equal(seen.paused, false);
    assert.equal(seen.email_address, '');
    for (const key of ['phone', 'wa_phone', 'occupation', 'company', 'notes', 'wa_opted_in_at', 'wa_opted_in_by'] as const) assert.equal(seen[key], null, key);
    assert.deepEqual(seen.agent_fields, { tax_advisor: 'Avi', declined_at: null });
  });

  it('with the details row: the contact details and the deadline, not the form', () => {
    const seen = clientFor(limited('see.clients', 'see.client_details'), client);
    assert.equal(seen.email_address, 'dana@x.co');
    assert.equal(seen.phone, '050-1234567');
    assert.deepEqual(Object.keys(seen.agent_fields).sort(), ['declined_at', 'due_date', 'file_number', 'id_number', 'tax_advisor']);
  });

  it('with the form row: the form, not the contact details', () => {
    const seen = clientFor(limited('see.clients', 'see.questionnaire_form'), client);
    assert.equal(seen.email_address, '');
    assert.deepEqual(seen.agent_fields, { tax_advisor: 'Avi', declined_at: null, form_answers: [{ question: 'q', answer: 'a' }] });
  });

  it('gives everyone else the client as it is, and never changes the object it was given', () => {
    assert.equal(clientFor(fullAdmin, client), client);
    assert.equal(clientFor(notAdmin, client), client);
    clientFor(limited(), client);
    assert.equal(client.email_address, 'dana@x.co');
    assert.equal(client.agent_fields.due_date, '2026-12-31');
  });
});

describe('a part of a reply', () => {
  it('is sent with its row and empty without it', () => {
    assert.deepEqual(partFor(limited('see.conversation'), 'see.conversation', { body: 'draft' }, null), { body: 'draft' });
    assert.equal(partFor(limited('see.clients'), 'see.conversation', { body: 'draft' }, null), null);
    assert.deepEqual(partFor(notAdmin, 'see.conversation', [1], []), [1]);
  });
});
