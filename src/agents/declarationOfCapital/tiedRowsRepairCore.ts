import { logger } from '../../util/logger.js';
import {
  countOutcome,
  effectiveRepairState,
  emptyRepairCounts,
  refuseRepairStart,
  repairBaseline,
  repairTargets,
  type IsAnalyzable,
  type RepairOutcome,
  type RepairStartRefusal,
  type RepairState,
  type RepairStopReason,
  type RepairTarget,
} from './tiedRowsRepairRules.js';
import type { VerificationOutcome } from './verifyBatchRules.js';
import type { ClientDocumentRow, ClientRow, DocumentFileRow } from '../../db/types.js';

/**
 * The walk of the admin's repair of rows that have a file attached and were
 * never checked (openspec `tied-rows-repair`), driven through injected deps so
 * it is testable without a database or a model. The real wiring is
 * tiedRowsRepair.ts; the row rules are tiedRowsRepairRules.ts.
 *
 * One named function per step:
 *  - previewRepair   — which rows of which clients the walk would take;
 *  - startRepair     — the guards, then the walk in the background;
 *  - repairOneRow    — one row under its client's lock: decide again, mark
 *                      collected, run the normal document check, and put the
 *                      row back to pending when the check gave no result;
 *  - finishClient    — the client's one trace step and its monday sync;
 *  - runRepair       — the walk: client after client, row after row, the
 *                      state saved after every row.
 *
 * The walk never starts a planner run and never sends anything: the verdicts
 * are only recorded, and each client's next ordinary planner run sees them.
 */

/** The admin who pressed the button. */
export interface RepairAdmin {
  id: string;
  name: string;
}

/** What the repair did to one row, for the client's trace step. */
export interface RepairRowResult {
  documentId: string;
  /** The file that decided the outcome. */
  fileId: string;
  outcome: RepairOutcome;
}

/** The rows the walk would take, per client. */
export interface RepairPlan {
  byClient: { client: ClientRow; targets: RepairTarget[] }[];
  rows: number;
  clients: number;
}

export type RepairStartResult = { ok: true; state: RepairState } | { ok: false; reason: RepairStartRefusal };

/** What the repair needs from the world; tiedRowsRepair.ts `realRepairDeps` is the real wiring, tests pass stubs. */
export interface RepairDeps {
  now(): Date;
  killSwitchOn(): Promise<boolean>;
  /** The clients that may have a candidate row (a coarse filter). */
  candidateClients(): Promise<ClientRow[]>;
  /** The live client, read again right before its row is checked; null = deleted meanwhile. */
  getClient(clientId: string): Promise<ClientRow | null>;
  loadRows(clientId: string): Promise<{ documents: ClientDocumentRow[]; files: DocumentFileRow[] }>;
  isAnalyzable: IsAnalyzable;
  /** The client's lock: a planner run of the client never interleaves with a row's mark-and-check. */
  withClientLock<T>(clientId: string, fn: () => Promise<T>): Promise<T>;
  markCollected(clientId: string, documentId: string): Promise<void>;
  /** The normal document check of a collected row (verifyDocument.ts); throws when it cannot run. */
  check(client: ClientRow, target: RepairTarget): Promise<{ outcome: VerificationOutcome; fileId: string }>;
  isProviderHeld(err: unknown): boolean;
  /**
   * A collected row whose check gave no result goes back to pending as the
   * repair found it. `baselineVerifiedAt` = the result it carried before the
   * repair marked it (null = none, otherwise its earlier rejection's time);
   * the row moves only while it still carries that result.
   */
  revertUnchecked(clientId: string, documentId: string, baselineVerifiedAt: string | null): Promise<boolean>;
  /** The client's one `repair.tied_rows_checked` trace step. */
  recordStep(client: ClientRow, results: readonly RepairRowResult[], admin: RepairAdmin): Promise<void>;
  /** After a client's rows: the monday status column and the open workspace follow the new row states. */
  afterClient(clientId: string): void;
  readState(): Promise<RepairState | null>;
  saveState(state: RepairState): Promise<void>;
  /** One start at a time: the guards and the "running" write happen under this lock. */
  withStartLock<T>(fn: () => Promise<T>): Promise<T>;
  /** Starts the walk without waiting for it (the HTTP request answers at once). */
  runInBackground(walk: () => Promise<unknown>): void;
}

export function createTiedRowsRepair(deps: RepairDeps) {
  /** Which rows of which clients the walk would take right now. */
  async function previewRepair(): Promise<RepairPlan> {
    const byClient: RepairPlan['byClient'] = [];
    for (const client of await deps.candidateClients()) {
      const { documents, files } = await deps.loadRows(client.id);
      const targets = repairTargets(documents, files, deps.isAnalyzable);
      if (targets.length > 0) byClient.push({ client, targets });
    }
    return { byClient, rows: byClient.reduce((sum, c) => sum + c.targets.length, 0), clients: byClient.length };
  }

  /** The stored state as the page reads it (a stale running state is a stopped one), with the rows a press would take. */
  async function repairStatus(): Promise<{ state: RepairState | null; candidates: { rows: number; clients: number } }> {
    const [stored, plan] = await Promise.all([deps.readState(), previewRepair()]);
    return { state: effectiveRepairState(stored, deps.now()), candidates: { rows: plan.rows, clients: plan.clients } };
  }

  /**
   * One row: under the client's lock the row is read and decided again (a
   * planner run may have checked it meanwhile), marked collected, and checked
   * by the normal document check. A check that gave no result — it threw, or
   * it was skipped — leaves the row pending as it was before: unchecked, or
   * still carrying its earlier rejection. Null = the
   * row is no candidate any more and nothing was touched. A provider hold is
   * thrown on, after the row went back to pending: the walk stops on it.
   */
  async function repairOneRow(client: ClientRow, target: RepairTarget): Promise<RepairRowResult | null> {
    return deps.withClientLock(client.id, async () => {
      const live = await deps.getClient(client.id);
      if (!live || live.goal_status !== 'pending') return null;
      const { documents, files } = await deps.loadRows(live.id);
      const fresh = repairTargets(documents, files, deps.isAnalyzable).find((t) => t.documentId === target.documentId);
      const row = documents.find((d) => d.id === target.documentId);
      if (!fresh || !row) return null;
      // What the row carried before the repair touched it: nothing, or its earlier rejection.
      const baseline = repairBaseline(row);
      await deps.markCollected(live.id, fresh.documentId);
      try {
        const checked = await deps.check(live, fresh);
        if (checked.outcome === 'skipped') await deps.revertUnchecked(live.id, fresh.documentId, baseline);
        return { documentId: fresh.documentId, fileId: checked.fileId, outcome: checked.outcome };
      } catch (err) {
        await deps.revertUnchecked(live.id, fresh.documentId, baseline);
        if (deps.isProviderHeld(err)) throw err;
        logger.error('tied rows repair: the check of a row failed', err, { clientId: live.id, documentId: fresh.documentId, fileId: fresh.fileId });
        return { documentId: fresh.documentId, fileId: fresh.fileId, outcome: 'failed' };
      }
    });
  }

  /** A client's rows are done: its one trace step, then the monday column and the open workspace. Never stops the walk. */
  async function finishClient(client: ClientRow, results: readonly RepairRowResult[], admin: RepairAdmin): Promise<void> {
    try {
      await deps.recordStep(client, results, admin);
    } catch (err) {
      logger.error('tied rows repair: recording the client step failed', err, { clientId: client.id });
    }
    deps.afterClient(client.id);
  }

  /**
   * The walk. Client after client, row after row; the state is saved after
   * every row so the page shows the progress and a stale state shows an
   * interrupted run. It stops at once when the kill switch turns on or the
   * check's provider is held; the rows not reached stay as they were.
   */
  async function runRepair(admin: RepairAdmin, started: RepairState): Promise<RepairState> {
    let state = started;
    const save = async (patch: Partial<RepairState>): Promise<void> => {
      state = { ...state, ...patch, heartbeatAt: deps.now().toISOString() };
      await deps.saveState(state);
    };
    const end = async (status: 'done' | 'stopped', stopReason: RepairStopReason | null): Promise<RepairState> => {
      await save({ status, stopReason, finishedAt: deps.now().toISOString() });
      logger.info('tied rows repair: ended', { adminUserId: admin.id, ...state });
      return state;
    };
    try {
      const plan = await previewRepair();
      await save({ total: plan.rows });
      for (const { client, targets } of plan.byClient) {
        const results: RepairRowResult[] = [];
        let stop: RepairStopReason | null = null;
        for (const target of targets) {
          if (await deps.killSwitchOn()) {
            stop = 'kill_switch';
            break;
          }
          let result: RepairRowResult | null;
          try {
            result = await repairOneRow(client, target);
          } catch (err) {
            if (!deps.isProviderHeld(err)) throw err;
            logger.warn('tied rows repair: the provider is held, the repair stops', { clientId: client.id, documentId: target.documentId });
            stop = 'provider_held';
            break;
          }
          if (result) results.push(result);
          await save({ ...countOutcome(state, result?.outcome ?? 'skipped'), handled: state.handled + 1 });
        }
        if (results.length > 0) {
          await finishClient(client, results, admin);
          await save({ clients: state.clients + 1 });
        }
        if (stop) return await end('stopped', stop);
      }
      return await end('done', null);
    } catch (err) {
      logger.error('tied rows repair: the walk failed', err, { adminUserId: admin.id });
      return await end('stopped', 'error').catch(() => state);
    }
  }

  /**
   * The admin's press. Refused while the kill switch is on, while a repair is
   * running, and when no row is a candidate; otherwise the state is written as
   * running and the walk starts in the background.
   */
  async function startRepair(admin: RepairAdmin): Promise<RepairStartResult> {
    return deps.withStartLock(async () => {
      const [killSwitchOn, stored, plan] = await Promise.all([deps.killSwitchOn(), deps.readState(), previewRepair()]);
      const refusal = refuseRepairStart({ killSwitchOn, state: effectiveRepairState(stored, deps.now()), candidateRows: plan.rows });
      if (refusal) return { ok: false, reason: refusal };
      const now = deps.now().toISOString();
      const started: RepairState = {
        ...emptyRepairCounts(),
        status: 'running',
        startedAt: now,
        startedBy: admin,
        heartbeatAt: now,
        finishedAt: null,
        total: plan.rows,
        handled: 0,
        stopReason: null,
      };
      await deps.saveState(started);
      logger.warn('tied rows repair: started by an admin', { adminUserId: admin.id, rows: plan.rows, clients: plan.clients });
      deps.runInBackground(() => runRepair(admin, started));
      return { ok: true, state: started };
    });
  }

  return { previewRepair, repairStatus, repairOneRow, runRepair, startRepair };
}
