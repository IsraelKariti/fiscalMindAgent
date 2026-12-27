import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { adminLevelOf, isRaise } from '../src/api/adminLevel.js';
import { adminViewerMayRequest, keyHintFor, MASKED_KEY_HINT } from '../src/api/adminViewerAccess.js';

// The access rule of the read-only admin (openspec `admin-viewer-permissions`):
// every plain read passes, on the admin panel and under a view-as session;
// every change is refused, whatever its route is.
describe('adminViewerMayRequest', () => {
  it('allows the reads of the admin panel', () => {
    for (const path of [
      '/admin/accountants',
      '/admin/people',
      '/admin/llm-usage/daily',
      '/admin/llm-calls',
      '/admin/llm-calls/c1',
      '/admin/llm-calls/c1/payload',
      '/admin/llm-calls/c1/file/download',
      '/admin/audit-events',
      '/admin/audit-events/e1/file/view',
      '/admin/clients/c1/conversation',
      '/admin/document-fetch/s1/evidence/3/shot',
      '/admin/agent-types/declaration_of_capital/models',
      '/admin/accountants/u1/anthropic-keys',
      '/admin/wa-numbers',
      '/admin/llm-call-checks/waiting',
    ]) {
      assert.equal(adminViewerMayRequest('GET', path), true, path);
    }
    assert.equal(adminViewerMayRequest('get', '/admin/accountants'), true);
    assert.equal(adminViewerMayRequest('HEAD', '/admin/accountants'), true);
  });

  it('allows the reads of a workspace under view-as, with live updates and downloads', () => {
    for (const path of [
      '/agents',
      '/agents/a1/clients',
      '/agents/a1/clients/c1',
      '/agents/a1/clients/c1/files/f1/download',
      '/agents/a1/clients/c1/files.zip',
      '/agents/a1/events',
      '/agents/a1/clients/c1/events',
      '/agents/a1/dashboard',
      '/agents/a1/client-sources/settings',
      '/agents/a1/client-sources/monday/boards',
      '/mailbox',
      '/staff',
      '/wa-business',
      '/monday-connection',
      '/google-connection',
    ]) {
      assert.equal(adminViewerMayRequest('GET', path), true, path);
    }
  });

  it('allows starting and stopping a view-as session, and no other write of the admin panel', () => {
    assert.equal(adminViewerMayRequest('POST', '/admin/impersonate'), true);
    assert.equal(adminViewerMayRequest('POST', '/admin/impersonate/stop'), true);
    assert.equal(adminViewerMayRequest('PUT', '/admin/impersonate'), false);
    assert.equal(adminViewerMayRequest('POST', '/admin/impersonate/other'), false);
  });

  it('refuses every change of the admin panel', () => {
    const writes: [string, string][] = [
      ['PUT', '/admin/llm-budget'],
      ['PUT', '/admin/kill-switch'],
      ['PUT', '/admin/message-timing'],
      ['POST', '/admin/whitelist'],
      ['PATCH', '/admin/whitelist/a@b.co'],
      ['DELETE', '/admin/whitelist/a@b.co'],
      ['PUT', '/admin/users/u1/admin-access'],
      ['POST', '/admin/people'],
      ['POST', '/admin/accountants/u1/agents'],
      ['DELETE', '/admin/accountants/u1'],
      ['PUT', '/admin/accountants/u1/anthropic-keys/main'],
      ['POST', '/admin/accountants/u1/anthropic-keys/main/check'],
      ['POST', '/admin/llm-calls/c1/rerun'],
      ['DELETE', '/admin/llm-calls/c1/reruns'],
      ['PUT', '/admin/llm-call-checks/answer/c1/1'],
      ['POST', '/admin/review/messages/m1/approve'],
      ['POST', '/admin/review/messages/m1/regenerate'],
      ['POST', '/admin/clients/c1/admin-pause'],
      ['POST', '/admin/wa-senders/provision'],
      ['POST', '/admin/wa-numbers/release'],
      ['POST', '/admin/llm-outage/probe'],
      ['POST', '/admin/tied-rows-repair'],
      ['PUT', '/admin/app-logo'],
      ['PUT', '/admin/agent-types/declaration_of_capital/judge'],
      ['POST', '/admin/a-route-added-later'],
    ];
    for (const [method, path] of writes) assert.equal(adminViewerMayRequest(method, path), false, `${method} ${path}`);
  });

  it('refuses every change of a workspace under view-as, the conversation-flow actions included', () => {
    const writes: [string, string][] = [
      ['POST', '/agents/a1/clients'],
      ['PATCH', '/agents/a1/clients/c1'],
      ['DELETE', '/agents/a1/clients/c1'],
      ['PUT', '/agents/a1/clients/c1/pause'],
      ['POST', '/agents/a1/clients/c1/send-now'],
      ['POST', '/agents/a1/clients/c1/retry-send'],
      ['POST', '/agents/a1/clients/c1/redraft'],
      ['POST', '/agents/a1/clients/c1/team-questions/q1/close'],
      ['PUT', '/agents/a1/client-sources/settings'],
      ['POST', '/agents/a1/client-sources/scan'],
      ['POST', '/staff'],
      ['DELETE', '/staff/s1'],
      ['POST', '/wa-business'],
      ['DELETE', '/monday-connection'],
      ['DELETE', '/google-connection'],
    ];
    for (const [method, path] of writes) assert.equal(adminViewerMayRequest(method, path), false, `${method} ${path}`);
  });

  it('refuses the reads that hand out a credential or renew a token', () => {
    assert.equal(adminViewerMayRequest('GET', '/google-connection/picker'), false);
    assert.equal(adminViewerMayRequest('GET', '/google-connection/url'), false);
    assert.equal(adminViewerMayRequest('GET', '/monday-connection/url'), false);
    assert.equal(adminViewerMayRequest('GET', '/agents/a1/client-sources/google/spreadsheets/s1/meta'), false);
  });
});

describe('keyHintFor', () => {
  it('shows the last characters of a key to a full admin and a mask to a read-only admin', () => {
    assert.equal(keyHintFor(false, 'ab12'), 'ab12');
    assert.equal(keyHintFor(undefined, 'ab12'), 'ab12');
    assert.equal(keyHintFor(true, 'ab12'), MASKED_KEY_HINT);
    assert.equal(keyHintFor(true, 'ab12')?.includes('ab12'), false);
  });

  it('keeps "no dedicated key" as it is for both', () => {
    assert.equal(keyHintFor(true, null), null);
    assert.equal(keyHintFor(false, null), null);
  });
});

describe('adminLevelOf', () => {
  it('derives the level from the two flags', () => {
    assert.equal(adminLevelOf({ is_admin: true, is_admin_viewer: false }), 'full');
    assert.equal(adminLevelOf({ is_admin: false, is_admin_viewer: true }), 'viewer');
    assert.equal(adminLevelOf({ is_admin: false, is_admin_viewer: false }), 'none');
    assert.equal(adminLevelOf({ is_admin: false }), 'none');
    assert.equal(adminLevelOf(null), 'none');
  });

  it('knows a raise from a lowering', () => {
    assert.equal(isRaise('none', 'viewer'), true);
    assert.equal(isRaise('viewer', 'full'), true);
    assert.equal(isRaise('none', 'full'), true);
    assert.equal(isRaise('full', 'viewer'), false);
    assert.equal(isRaise('viewer', 'none'), false);
    assert.equal(isRaise('viewer', 'viewer'), false);
  });
});
