import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `tied-rows-repair`: the admin's repair walks the clients that have
// a row with a file attached and no check result, marks each such row
// collected, runs the normal document check on it, and records the verdicts.
// It never requests a planner run and never sends anything. The walk is
// driven through stubbed deps — nothing touches a database or a model.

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

const { createTiedRowsRepair } = await import('../src/agents/declarationOfCapital/tiedRowsRepairCore.js');
type RepairDeps = import('../src/agents/declarationOfCapital/tiedRowsRepairCore.js').RepairDeps;
type RepairRowResult = import('../src/agents/declarationOfCapital/tiedRowsRepairCore.js').RepairRowResult;
type RepairState = import('../src/agents/declarationOfCapital/tiedRowsRepairRules.js').RepairState;
type VerificationOutcome = import('../src/agents/declarationOfCapital/verifyBatchRules.js').VerificationOutcome;
type ClientRow = import('../src/db/types.js').ClientRow;
type ClientDocumentRow = import('../src/db/types.js').ClientDocumentRow;
type DocumentFileRow = import('../src/db/types.js').DocumentFileRow;

class HeldError extends Error {}

const ADMIN = { id: 'admin-1', name: 'Admin' };

/** What the stubbed check does for one document: an outcome, or a thrown error. */
type CheckPlan = VerificationOutcome | 'throw' | 'held';

interface World {
  clients: ClientRow[];
  documents: ClientDocumentRow[];
  files: DocumentFileRow[];
  checks: Record<string, CheckPlan>;
  killSwitch: boolean;
  stored: RepairState | null;
  now: Date;
}

function client(id: string, overrides: Partial<ClientRow> = {}): ClientRow {
  return { id, name: id, agent_instance_id: 'inst-1', goal_status: 'pending', paused: false, ...overrides } as ClientRow;
}

function doc(id: string, clientId: string, overrides: Partial<ClientDocumentRow> = {}): ClientDocumentRow {
  return { id, client_id: clientId, name: id, status: 'pending', verification: null, type_key: 'bank_balance', ...overrides } as ClientDocumentRow;
}

function file(id: string, clientId: string, documentId: string): DocumentFileRow {
  return {
    id,
    client_id: clientId,
    client_document_id: documentId,
    content_type: 'application/pdf',
    size_bytes: '1000',
    analysis_status: 'done',
    analysis: { document_kind: 'k', summary: 's', tax_year: '2025', subject_name: null, matched_document_id: null, legible: true, confidence: 'high' },
    parent_file_id: null,
    created_at: new Date('2026-12-01T10:00:00Z'),
  } as DocumentFileRow;
}

function stub(world: World) {
  const log: string[] = [];
  const saved: RepairState[] = [];
  const steps: { clientId: string; results: RepairRowResult[] }[] = [];
  const background: (() => Promise<unknown>)[] = [];
  let lockedClient: string | null = null;
  const docOf = (id: string) => world.documents.find((d) => d.id === id)!;
  const deps: RepairDeps = {
    now: () => world.now,
    killSwitchOn: async () => world.killSwitch,
    candidateClients: async () => world.clients,
    getClient: async (id) => world.clients.find((c) => c.id === id) ?? null,
    loadRows: async (clientId) => ({
      documents: world.documents.filter((d) => d.client_id === clientId).map((d) => ({ ...d })),
      files: world.files.filter((f) => f.client_id === clientId),
    }),
    isAnalyzable: () => true,
    async withClientLock(clientId, fn) {
      assert.equal(lockedClient, null, 'one client lock at a time');
      lockedClient = clientId;
      try {
        return await fn();
      } finally {
        lockedClient = null;
      }
    },
    async markCollected(clientId, documentId) {
      assert.equal(lockedClient, clientId, 'a row is marked under its client lock');
      docOf(documentId).status = 'collected';
      log.push(`collect:${documentId}`);
    },
    async check(c, target) {
      assert.equal(lockedClient, c.id, 'a row is checked under its client lock');
      assert.equal(docOf(target.documentId).status, 'collected', 'the check only sees a collected row');
      log.push(`check:${target.documentId}:${target.fileId}`);
      const plan = world.checks[target.documentId] ?? 'approved';
      if (plan === 'throw') throw new Error('model hiccup');
      if (plan === 'held') throw new HeldError('provider held');
      const row = docOf(target.documentId);
      if (plan === 'approved') Object.assign(row, { status: 'approved', verification: { passed: true } });
      if (plan === 'reopened') Object.assign(row, { status: 'pending', verification: { passed: false, file_id: target.fileId } });
      if (plan === 'stalled') Object.assign(row, { verification: { passed: false, stalled: true } });
      return { outcome: plan, fileId: target.fileId };
    },
    isProviderHeld: (err) => err instanceof HeldError,
    async revertUnchecked(_clientId, documentId) {
      const row = docOf(documentId);
      if (row.status !== 'collected' || row.verification !== null) return false;
      row.status = 'pending';
      log.push(`revert:${documentId}`);
      return true;
    },
    async recordStep(c, results) {
      steps.push({ clientId: c.id, results: [...results] });
    },
    afterClient: (clientId) => void log.push(`after:${clientId}`),
    readState: async () => world.stored,
    async saveState(state) {
      world.stored = state;
      saved.push(state);
    },
    withStartLock: (fn) => fn(),
    runInBackground: (walk) => void background.push(walk),
  };
  return { deps, log, saved, steps, background, repair: createTiedRowsRepair(deps) };
}

function world(overrides: Partial<World> = {}): World {
  return {
    clients: [client('c1'), client('c2')],
    documents: [doc('d1', 'c1'), doc('d2', 'c1'), doc('d3', 'c2')],
    files: [file('f1', 'c1', 'd1'), file('f2', 'c1', 'd2'), file('f3', 'c2', 'd3')],
    checks: {},
    killSwitch: false,
    stored: null,
    now: new Date('2026-12-03T14:00:00.000Z'),
    ...overrides,
  };
}

async function startAndRun(s: ReturnType<typeof stub>): Promise<RepairState> {
  const started = await s.repair.startRepair(ADMIN);
  assert.equal(started.ok, true);
  assert.equal(s.background.length, 1, 'the walk starts in the background');
  return (await s.background[0]!()) as RepairState;
}

describe('tied rows repair', () => {
  it('previews the rows and clients a press would take', async () => {
    const w = world({ documents: [doc('d1', 'c1'), doc('d2', 'c1', { verification: { passed: false } }), doc('d3', 'c2')] });
    const plan = await stub(w).repair.previewRepair();
    assert.equal(plan.rows, 2);
    assert.equal(plan.clients, 2);
  });

  it('approves and reopens rows, counts them, and records one step per client', async () => {
    const w = world({ checks: { d2: 'reopened' } });
    const s = stub(w);
    const state = await startAndRun(s);
    assert.equal(state.status, 'done');
    assert.equal(state.stopReason, null);
    assert.deepEqual(
      { total: state.total, handled: state.handled, clients: state.clients, approved: state.approved, reopened: state.reopened, failed: state.failed, skipped: state.skipped },
      { total: 3, handled: 3, clients: 2, approved: 2, reopened: 1, failed: 0, skipped: 0 },
    );
    assert.equal(state.startedBy.id, 'admin-1');
    assert.notEqual(state.finishedAt, null);
    assert.deepEqual(w.documents.map((d) => d.status), ['approved', 'pending', 'approved']);
    assert.deepEqual(s.steps, [
      { clientId: 'c1', results: [{ documentId: 'd1', fileId: 'f1', outcome: 'approved' }, { documentId: 'd2', fileId: 'f2', outcome: 'reopened' }] },
      { clientId: 'c2', results: [{ documentId: 'd3', fileId: 'f3', outcome: 'approved' }] },
    ]);
    assert.deepEqual(s.log, ['collect:d1', 'check:d1:f1', 'collect:d2', 'check:d2:f2', 'after:c1', 'collect:d3', 'check:d3:f3', 'after:c2']);
  });

  it('saves the state after every row, so the page shows the progress', async () => {
    const s = stub(world());
    await startAndRun(s);
    const handled = s.saved.map((st) => st.handled);
    assert.deepEqual([...new Set(handled)], [0, 1, 2, 3]);
    assert.ok(s.saved.slice(0, -1).every((st) => st.status === 'running'));
  });

  it('a check that throws returns the row to pending, counts it as failed, and the walk goes on', async () => {
    const w = world({ checks: { d1: 'throw' } });
    const s = stub(w);
    const state = await startAndRun(s);
    assert.equal(state.status, 'done');
    assert.deepEqual({ approved: state.approved, failed: state.failed, handled: state.handled }, { approved: 2, failed: 1, handled: 3 });
    assert.deepEqual(w.documents[0], { ...w.documents[0], status: 'pending', verification: null });
    assert.ok(s.log.includes('revert:d1'));
    assert.equal(s.steps[0]!.results[0]!.outcome, 'failed');
  });

  it('a check with no verdict returns the row to pending and counts it as skipped', async () => {
    const w = world({ checks: { d1: 'skipped' } });
    const s = stub(w);
    const state = await startAndRun(s);
    assert.equal(state.skipped, 1);
    assert.equal(w.documents[0]!.status, 'pending');
    assert.equal(w.documents[0]!.verification, null);
  });

  it('a row the check hands to the accountant stays collected with its result', async () => {
    const w = world({ checks: { d1: 'stalled' } });
    const s = stub(w);
    const state = await startAndRun(s);
    assert.equal(state.stalled, 1);
    assert.equal(w.documents[0]!.status, 'collected');
    assert.ok(!s.log.includes('revert:d1'));
  });

  it('a provider hold stops the walk at once, reverts the row, and keeps the results so far', async () => {
    const w = world({ checks: { d2: 'held' } });
    const s = stub(w);
    const state = await startAndRun(s);
    assert.equal(state.status, 'stopped');
    assert.equal(state.stopReason, 'provider_held');
    assert.deepEqual({ handled: state.handled, approved: state.approved, clients: state.clients }, { handled: 1, approved: 1, clients: 1 });
    assert.deepEqual(w.documents.map((d) => d.status), ['approved', 'pending', 'pending']);
    assert.equal(w.documents[1]!.verification, null);
    assert.ok(!s.log.includes('check:d3:f3'), 'the rows after the hold are not reached');
    assert.deepEqual(s.steps.map((st) => st.clientId), ['c1']);
  });

  it('the kill switch turning on during the walk stops it before the next row', async () => {
    const w = world();
    const s = stub(w);
    const started = await s.repair.startRepair(ADMIN);
    assert.equal(started.ok, true);
    const check = s.deps.check;
    s.deps.check = async (c, target) => {
      const result = await check(c, target);
      w.killSwitch = true;
      return result;
    };
    const state = (await s.background[0]!()) as RepairState;
    assert.equal(state.status, 'stopped');
    assert.equal(state.stopReason, 'kill_switch');
    assert.equal(state.handled, 1);
    assert.deepEqual(w.documents.map((d) => d.status), ['approved', 'pending', 'pending']);
  });

  it('a row that is no candidate any more when its turn comes is left alone', async () => {
    const w = world();
    const s = stub(w);
    const started = await s.repair.startRepair(ADMIN);
    assert.equal(started.ok, true);
    // A planner run rejected d3 between the plan and its turn.
    const check = s.deps.check;
    s.deps.check = async (c, target) => {
      if (target.documentId === 'd1') Object.assign(w.documents[2]!, { verification: { passed: false, file_id: 'f3' } });
      return check(c, target);
    };
    const state = (await s.background[0]!()) as RepairState;
    assert.equal(state.status, 'done');
    assert.deepEqual({ handled: state.handled, approved: state.approved, skipped: state.skipped, clients: state.clients }, { handled: 3, approved: 2, skipped: 1, clients: 1 });
    assert.ok(!s.log.includes('collect:d3'));
    assert.deepEqual(s.steps.map((st) => st.clientId), ['c1']);
  });

  it('a client deleted or closed meanwhile is left alone', async () => {
    const w = world({ clients: [client('c1')], documents: [doc('d1', 'c1')], files: [file('f1', 'c1', 'd1')] });
    const s = stub(w);
    const started = await s.repair.startRepair(ADMIN);
    assert.equal(started.ok, true);
    s.deps.getClient = async () => null;
    const state = (await s.background[0]!()) as RepairState;
    assert.deepEqual({ status: state.status, skipped: state.skipped, clients: state.clients }, { status: 'done', skipped: 1, clients: 0 });
    assert.equal(w.documents[0]!.status, 'pending');
  });

  it('refuses to start while the kill switch is on, and changes nothing', async () => {
    const s = stub(world({ killSwitch: true }));
    assert.deepEqual(await s.repair.startRepair(ADMIN), { ok: false, reason: 'kill_switch' });
    assert.equal(s.background.length, 0);
    assert.equal(s.saved.length, 0);
  });

  it('refuses a second start while a repair is running', async () => {
    const s = stub(world());
    assert.equal((await s.repair.startRepair(ADMIN)).ok, true);
    assert.deepEqual(await s.repair.startRepair(ADMIN), { ok: false, reason: 'already_running' });
    assert.equal(s.background.length, 1);
  });

  it('allows a new start after an interrupted repair, and shows that one as stopped', async () => {
    const w = world();
    const s = stub(w);
    assert.equal((await s.repair.startRepair(ADMIN)).ok, true); // never run: the app restarted
    w.now = new Date('2026-12-03T14:11:00.000Z');
    const status = await s.repair.repairStatus();
    assert.equal(status.state?.status, 'stopped');
    assert.equal(status.state?.stopReason, 'interrupted');
    assert.deepEqual(status.candidates, { rows: 3, clients: 2 });
    assert.equal((await s.repair.startRepair(ADMIN)).ok, true);
    assert.equal(s.background.length, 2);
  });

  it('refuses to start when no row is a candidate, and a second press after a full run finds nothing', async () => {
    const w = world();
    const s = stub(w);
    await startAndRun(s);
    assert.deepEqual((await s.repair.repairStatus()).candidates, { rows: 0, clients: 0 });
    assert.deepEqual(await s.repair.startRepair(ADMIN), { ok: false, reason: 'nothing_to_check' });
  });

  it('an interrupted row left collected with no result is picked up by the next press', async () => {
    const w = world({ clients: [client('c1')], documents: [doc('d1', 'c1', { status: 'collected' })], files: [file('f1', 'c1', 'd1')] });
    const s = stub(w);
    const state = await startAndRun(s);
    assert.equal(state.approved, 1);
    assert.equal(w.documents[0]!.status, 'approved');
  });

  it('a failed step record never stops the walk', async () => {
    const w = world();
    const s = stub(w);
    s.deps.recordStep = async () => {
      throw new Error('audit down');
    };
    const state = await startAndRun(s);
    assert.equal(state.status, 'done');
    assert.equal(state.approved, 3);
    assert.deepEqual(s.log.filter((l) => l.startsWith('after:')), ['after:c1', 'after:c2']);
  });

  it('the deps of the walk carry no way to plan or to send', () => {
    // The owner's decision (openspec `tied-rows-repair`): no planner run and no
    // message follow the repair. The walk can only do what its deps allow.
    const names = Object.keys(stub(world()).deps);
    for (const forbidden of ['requestReplan', 'setFutureEmail', 'holdClientForOutage', 'markProcessingStarted', 'send']) {
      assert.ok(!names.some((n) => n.toLowerCase().includes(forbidden.toLowerCase())), `no "${forbidden}" dependency`);
    }
  });
});
