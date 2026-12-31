import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mayChangeDashboard } from '../src/dashboards/mayChangeDashboard.js';

// Who may replace or delete a dashboard (openspec `dashboards-own-only`): its
// creator while he holds `dashboards.create`, and a full admin. Nobody else.

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const CREATE = new Set(['screen.dashboards', 'dashboards.create']);
const SEE_ONLY = new Set(['screen.dashboards']);

describe('mayChangeDashboard', () => {
  it('lets a full admin change every dashboard, also one with no creator', () => {
    const admin = { userId: ME, level: 'full' as const, permissions: new Set<string>() };
    assert.equal(mayChangeDashboard(admin, { created_by: OTHER }), true);
    assert.equal(mayChangeDashboard(admin, { created_by: ME }), true);
    assert.equal(mayChangeDashboard(admin, { created_by: null }), true);
  });

  it('lets a limited admin with the create row change the dashboard he created', () => {
    assert.equal(mayChangeDashboard({ userId: ME, level: 'limited', permissions: CREATE }, { created_by: ME }), true);
  });

  it('refuses the creator who no longer holds the create row', () => {
    assert.equal(mayChangeDashboard({ userId: ME, level: 'limited', permissions: SEE_ONLY }, { created_by: ME }), false);
    assert.equal(mayChangeDashboard({ userId: ME, level: 'limited', permissions: undefined }, { created_by: ME }), false);
  });

  it('refuses a limited admin for the dashboard of another person, whatever rows he holds', () => {
    const everything = new Set(['screen.dashboards', 'dashboards.create', 'dashboards.edit', 'dashboards.delete']);
    assert.equal(mayChangeDashboard({ userId: ME, level: 'limited', permissions: CREATE }, { created_by: OTHER }), false);
    assert.equal(mayChangeDashboard({ userId: ME, level: 'limited', permissions: everything }, { created_by: OTHER }), false);
  });

  it('refuses a limited admin for a dashboard whose creator is gone', () => {
    assert.equal(mayChangeDashboard({ userId: ME, level: 'limited', permissions: CREATE }, { created_by: null }), false);
  });

  it('refuses a person who is no admin, and a request with no person', () => {
    assert.equal(mayChangeDashboard({ userId: ME, level: 'none', permissions: CREATE }, { created_by: ME }), false);
    assert.equal(mayChangeDashboard({ userId: ME, level: undefined, permissions: CREATE }, { created_by: ME }), false);
    assert.equal(mayChangeDashboard({ userId: undefined, level: 'limited', permissions: CREATE }, { created_by: null }), false);
  });
});
