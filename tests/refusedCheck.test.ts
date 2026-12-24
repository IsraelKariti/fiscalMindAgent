import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';

// openspec `conversation-trace`, "The modal of a tool-call step shows the call,
// the answer and the refusal": a served step carries the Hebrew texts of the
// check that refused its call.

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

const { refusedCheckOf } = await import('../src/agents/shared/refusedCheck.js');
const { CODE_CHECKS } = await import('../src/agents/shared/codeChecks.js');
const { toAdminStep } = await import('../src/api/llmAdmin.js');
import type { AuditEventListRow } from '../src/db/queries/auditEvents.js';

// Loading the admin routes opens the queue's Redis client; nothing here uses it.
after(() => setImmediate(() => process.exit()));

const entry = CODE_CHECKS.find((c) => c.id === 'instances_at_least_one')!;

describe('refusedCheckOf', () => {
  it('a step that names a check of the list gets its Hebrew name and line', () => {
    assert.deepEqual(refusedCheckOf({ refused: true, refusedBy: 'instances_at_least_one' }, 'declaration_of_capital'), {
      id: 'instances_at_least_one',
      nameHe: entry.nameHe,
      checksHe: entry.checksHe,
      agentType: 'declaration_of_capital',
    });
    assert.match(entry.checksHe, /פריט/);
  });

  it('an id that is no longer in the list is served without the Hebrew', () => {
    assert.deepEqual(refusedCheckOf({ refusedBy: 'a_check_that_was_removed' }, 'annual_report_assistant'), { id: 'a_check_that_was_removed', nameHe: null, checksHe: null, agentType: 'annual_report_assistant' });
  });

  it('a step that names no check gets none', () => {
    assert.equal(refusedCheckOf({ refused: true, refusal: 'some text' }, 'declaration_of_capital'), null);
    assert.equal(refusedCheckOf({ refusedBy: '' }, null), null);
    assert.equal(refusedCheckOf({ refusedBy: 7 }, null), null);
  });
});

describe('a step as the admin routes serve it', () => {
  const row = (detail: Record<string, unknown>): AuditEventListRow =>
    ({
      id: 'ba493555-3d73-47fd-b6ed-f68412661f70',
      occurred_at: new Date('2026-12-24T10:14:00Z'),
      actor_type: 'system',
      action: 'decide_if_document_type_is_required',
      agent_type: 'declaration_of_capital',
      target_type: null,
      target_id: null,
      severity: 'info',
      suspected_injection: false,
      detail,
      plan_run_id: null,
      llm_call_id: null,
    }) as unknown as AuditEventListRow;

  it('a refused step carries the check; its stored detail is served as it is', () => {
    const detail = { tool: 'decide_if_document_type_is_required', refused: true, refusal: 'x needs at least one item', refusedBy: 'instances_at_least_one', args: { document_id: 'a1' } };
    const step = toAdminStep(row(detail));
    assert.deepEqual(step.refusedCheck, { id: 'instances_at_least_one', nameHe: entry.nameHe, checksHe: entry.checksHe, agentType: 'declaration_of_capital' });
    assert.deepEqual(step.detail, detail);
  });

  it('a step of a call that ran, and a step stored before, carry no check', () => {
    assert.equal(toAdminStep(row({ tool: 'tie_file', applied: true })).refusedCheck, null);
    assert.equal(toAdminStep(row({ tool: 'set_required', refused: true, refusal: 'set_required (required) of a1 needs at least one instance ({name, description})' })).refusedCheck, null);
  });
});
