import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makePushTicket, PUSH_TICKET_TTL_MS, readPushTicket, ticketOfHeader } from '../src/dashboards/pushTicket.js';
import { readSessionCookieValue, sessionCookieValue, sign } from '../src/api/sessionSignature.js';

// The push ticket of the dashboards (openspec `admin-dashboards`, design
// decision 4): it names one person for 10 minutes, and it is good for the push
// routes only.
const USER = '7c1e0f52-9a44-4a55-8d0e-3b1f6f0c2a11';
const OTHER = '11111111-2222-4333-8444-555555555555';
const NOW = 1_800_000_000_000;

describe('the push ticket of the dashboards', () => {
  it('is read back as the person it was made for', () => {
    const { ticket, expiresAt } = makePushTicket(USER, NOW);
    assert.equal(expiresAt, NOW + PUSH_TICKET_TTL_MS);
    assert.equal(PUSH_TICKET_TTL_MS, 10 * 60 * 1000);
    assert.equal(readPushTicket(ticket, NOW), USER);
    assert.equal(readPushTicket(ticket, NOW + PUSH_TICKET_TTL_MS), USER);
  });

  it('is refused 11 minutes after it was given', () => {
    const { ticket } = makePushTicket(USER, NOW);
    assert.equal(readPushTicket(ticket, NOW + 11 * 60 * 1000), null);
  });

  it('is refused when the person or the time in it was changed', () => {
    const { ticket } = makePushTicket(USER, NOW);
    const [prefix, , expiresAt, signature] = ticket.split('.') as [string, string, string, string];
    assert.equal(readPushTicket(`${prefix}.${OTHER}.${expiresAt}.${signature}`, NOW), null);
    assert.equal(readPushTicket(`${prefix}.${USER}.${Number(expiresAt) + 60_000}.${signature}`, NOW), null);
    assert.equal(readPushTicket(`${prefix}.${USER}.${expiresAt}.${'0'.repeat(signature.length)}`, NOW), null);
  });

  it('is refused when it is missing or broken', () => {
    for (const bad of [null, undefined, '', 'dp1', 'dp1...', `dp1.${USER}`, `dp2.${USER}.1.x`, 'not a ticket at all']) assert.equal(readPushTicket(bad, NOW), null);
  });

  it('is refused when it claims more than 10 minutes, even with a good signature', () => {
    const expiresAt = String(NOW + 24 * 60 * 60 * 1000);
    const forgedLifetime = `dp1.${USER}.${expiresAt}.${sign(`dashboard-push|${USER}|${expiresAt}`)}`;
    assert.equal(readPushTicket(forgedLifetime, NOW), null);
  });

  it('is never a session cookie, and a session cookie is never a ticket', () => {
    const { ticket } = makePushTicket(USER);
    assert.equal(readSessionCookieValue(ticket), null);
    // The three last parts of a ticket have the shape of a cookie value: still refused, the signed text differs.
    assert.equal(readSessionCookieValue(ticket.slice('dp1.'.length)), null);

    const cookie = sessionCookieValue(USER);
    assert.equal(readSessionCookieValue(cookie), USER);
    assert.equal(readPushTicket(cookie), null);
    assert.equal(readPushTicket(`dp1.${cookie}`), null);
  });

  it('is taken from the Authorization header', () => {
    assert.equal(ticketOfHeader('Bearer dp1.a.b.c'), 'dp1.a.b.c');
    assert.equal(ticketOfHeader('bearer   dp1.a.b.c '), 'dp1.a.b.c');
    assert.equal(ticketOfHeader(undefined), null);
    assert.equal(ticketOfHeader('Basic abc'), null);
    assert.equal(ticketOfHeader('Bearer'), null);
  });
});
