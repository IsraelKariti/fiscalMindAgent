import { isSplitParent, isVerifiedLegibleFile } from '../shared/fileEvidence.js';
import type { VerificationOutcome } from './verifyBatchRules.js';
import type { ClientDocumentRow, DocumentFileRow } from '../../db/types.js';

/**
 * The pure rules of the admin's repair of rows that have a file attached and
 * were never checked (openspec `tied-rows-repair`). Before commit 2b6eed4 a
 * planner `tie_file` without `mark_collected` attached the file and left the
 * row pending with no check; the repair finds those rows and runs the normal
 * document check on them. No I/O here — tiedRowsRepairCore.ts is the walk,
 * tiedRowsRepair.ts the real wiring.
 */

/** One row the repair checks: the newest attached file first, then the others. */
export interface RepairTarget {
  documentId: string;
  fileId: string;
  otherFileIds: string[];
}

/** Can the check read a file of this type and size (analyzeFile.ts `isAnalyzable`, passed in to keep this file pure). */
export type IsAnalyzable = (contentType: string, sizeBytes: number) => boolean;

/**
 * Which rows of one client the repair takes. A row is a candidate when it is
 * `pending` (or `collected`: an interrupted repair) with no check result at
 * all, and at least one attached file is analysed, readable, not suspected,
 * not the uncut original of a split PDF, and of a type and size the check can
 * read. A row whose check rejected its file, or that the accountant reopened,
 * still carries its check result and is never a candidate.
 */
export function repairTargets(
  documents: readonly ClientDocumentRow[],
  files: readonly DocumentFileRow[],
  isAnalyzable: IsAnalyzable,
): RepairTarget[] {
  const targets: RepairTarget[] = [];
  for (const doc of documents) {
    if (doc.status !== 'pending' && doc.status !== 'collected') continue;
    if (doc.verification !== null) continue;
    const evidence = files
      .filter(
        (f) =>
          f.client_document_id === doc.id &&
          isVerifiedLegibleFile(f) &&
          !isSplitParent(f) &&
          isAnalyzable(f.content_type, Number(f.size_bytes)),
      )
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const [newest, ...others] = evidence;
    if (!newest) continue;
    targets.push({ documentId: doc.id, fileId: newest.id, otherFileIds: others.map((f) => f.id) });
  }
  return targets;
}

/** What the repair did to one row. `failed` = the check threw; `skipped` = no verdict, or the row was no candidate any more. */
export type RepairOutcome = VerificationOutcome | 'failed';

export interface RepairCounts {
  /** Clients with at least one handled row. */
  clients: number;
  approved: number;
  /** Rejected: the row is pending again with its reasons. */
  reopened: number;
  /** Handed to the accountant by the check itself. */
  stalled: number;
  failed: number;
  skipped: number;
}

export function emptyRepairCounts(): RepairCounts {
  return { clients: 0, approved: 0, reopened: 0, stalled: 0, failed: 0, skipped: 0 };
}

/** The counts after one more row with this outcome. */
export function countOutcome(counts: RepairCounts, outcome: RepairOutcome): RepairCounts {
  return { ...counts, [outcome]: counts[outcome] + 1 };
}

export type RepairStopReason = 'provider_held' | 'kill_switch' | 'interrupted' | 'error';

/** The repair's state, kept in `app_settings` so every process and every page load sees the same run. */
export interface RepairState extends RepairCounts {
  status: 'running' | 'done' | 'stopped';
  startedAt: string;
  startedBy: { id: string; name: string };
  /** Refreshed after every row; a running state whose heartbeat is old was interrupted. */
  heartbeatAt: string;
  finishedAt: string | null;
  /** Rows the run set out to check. */
  total: number;
  /** Rows handled so far, whatever their outcome. */
  handled: number;
  stopReason: RepairStopReason | null;
}

/** A running repair with no progress for this long was interrupted (an app restart). */
export const REPAIR_STALE_MS = 10 * 60 * 1000;

/** The state stored in `app_settings`, or null when none was stored or it cannot be read. */
export function parseRepairState(value: string | null | undefined): RepairState | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<RepairState> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.status !== 'running' && parsed.status !== 'done' && parsed.status !== 'stopped') return null;
    if (typeof parsed.startedAt !== 'string' || typeof parsed.heartbeatAt !== 'string') return null;
    return parsed as RepairState;
  } catch {
    return null;
  }
}

/** The state as the page and the start guard read it: a stale running state is a stopped one. */
export function effectiveRepairState(stored: RepairState | null, now: Date): RepairState | null {
  if (!stored || stored.status !== 'running') return stored;
  const heartbeat = new Date(stored.heartbeatAt).getTime();
  if (Number.isFinite(heartbeat) && now.getTime() - heartbeat <= REPAIR_STALE_MS) return stored;
  return { ...stored, status: 'stopped', stopReason: 'interrupted', finishedAt: stored.heartbeatAt };
}

/** Why a start is refused, or null when the repair may start. */
export type RepairStartRefusal = 'kill_switch' | 'already_running' | 'nothing_to_check';

export function refuseRepairStart(input: { killSwitchOn: boolean; state: RepairState | null; candidateRows: number }): RepairStartRefusal | null {
  if (input.killSwitchOn) return 'kill_switch';
  if (input.state?.status === 'running') return 'already_running';
  if (input.candidateRows === 0) return 'nothing_to_check';
  return null;
}
