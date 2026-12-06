import { COLLECTOR_AGENT_TYPES } from '../collectorTypes.js';
import * as appSettings from '../../db/queries/appSettings.js';
import * as clientDocuments from '../../db/queries/clientDocuments.js';
import * as clients from '../../db/queries/clients.js';
import * as documentFiles from '../../db/queries/documentFiles.js';
import { withClientLock } from '../../db/withClientLock.js';
import { recordAudit } from '../../audit/audit.js';
import { publishClientUpdated } from '../../events/clientEvents.js';
import { isProviderHeld } from '../../llm/providerOutage.js';
import { isKillSwitchOn } from '../killSwitch.js';
import { syncMondayDocumentsStatus } from '../shared/mondayStatusSync.js';
import { logger } from '../../util/logger.js';
import { isAnalyzable } from './analyzeFile.js';
import { isListSettled } from './goalCompletion.js';
import { createTiedRowsRepair, type RepairAdmin, type RepairDeps, type RepairRowResult } from './tiedRowsRepairCore.js';
import { parseRepairState } from './tiedRowsRepairRules.js';
import { verifyCollectedDocumentFiles } from './verifyDocument.js';
import type { ClientRow } from '../../db/types.js';

/**
 * The real wiring of the admin's repair of rows that have a file attached and
 * were never checked (openspec `tied-rows-repair`). The walk and its steps are
 * tiedRowsRepairCore.ts, the row rules tiedRowsRepairRules.ts.
 *
 * The check is called directly (`verifyCollectedDocumentFiles`), not through
 * `verifyBatch`: that one stamps the conversation as "processing" and clears
 * a failed-draft marker, which is right inside a turn and wrong for a repair.
 * Nothing here requests a planner run, schedules a message, or marks a client
 * as held for an outage.
 */

/** The `app_settings` row that holds the repair's state. */
export const TIED_ROWS_REPAIR_SETTING_KEY = 'tied_rows_repair';
/** The advisory-lock key of the start: two presses cannot both start. */
const START_LOCK_KEY = 'tied-rows-repair:start';

/** The client's one `repair.tied_rows_checked` trace step: every row the repair handled, with its outcome. */
async function recordRepairStep(client: ClientRow, results: readonly RepairRowResult[], admin: RepairAdmin): Promise<void> {
  const documents = await clientDocuments.listForClient(client.id);
  recordAudit({
    actorType: 'admin',
    actorUserId: admin.id,
    action: 'repair.tied_rows_checked',
    agentInstanceId: client.agent_instance_id,
    clientId: client.id,
    targetType: 'client',
    targetId: client.id,
    detail: {
      clientName: client.name,
      documents: results.map((r) => ({
        documentId: r.documentId,
        name: documents.find((d) => d.id === r.documentId)?.name ?? r.documentId,
        fileId: r.fileId,
        outcome: r.outcome,
      })),
      // Nothing is open any more: the declaration closes on the client's next planner run, not here.
      listSettled: isListSettled(documents),
    },
  });
}

export const realRepairDeps: RepairDeps = {
  now: () => new Date(),
  killSwitchOn: () => isKillSwitchOn(),
  candidateClients: () => clients.listOpenWithUncheckedTiedRows([...COLLECTOR_AGENT_TYPES]),
  getClient: (clientId) => clients.getById(clientId),
  async loadRows(clientId) {
    const [documents, files] = await Promise.all([clientDocuments.listForClient(clientId), documentFiles.listForClient(clientId)]);
    return { documents, files };
  },
  isAnalyzable,
  withClientLock,
  markCollected: (clientId, documentId) => clientDocuments.markCollected(clientId, [documentId]),
  check: (client, target) => verifyCollectedDocumentFiles(client, target.documentId, [target.fileId, ...target.otherFileIds]),
  isProviderHeld,
  revertUnchecked: (clientId, documentId, baselineVerifiedAt) => clientDocuments.revertUncheckedToPending(documentId, clientId, baselineVerifiedAt),
  recordStep: recordRepairStep,
  afterClient(clientId) {
    void syncMondayDocumentsStatus(clientId);
    publishClientUpdated(clientId);
  },
  readState: async () => parseRepairState((await appSettings.get(TIED_ROWS_REPAIR_SETTING_KEY))?.value),
  saveState: (state) => appSettings.upsert(TIED_ROWS_REPAIR_SETTING_KEY, JSON.stringify(state)),
  withStartLock: (fn) => withClientLock(START_LOCK_KEY, fn),
  runInBackground(walk) {
    void walk().catch((err) => logger.error('tied rows repair: the background walk threw', err));
  },
};

const repair = createTiedRowsRepair(realRepairDeps);

/** The rows of which clients a press would check right now. */
export const previewTiedRowsRepair = repair.previewRepair;
/** The stored state of the last or running repair, with the rows a press would check. */
export const tiedRowsRepairStatus = repair.repairStatus;
/** The admin's press: the guards, then the walk in the background. */
export const startTiedRowsRepair = repair.startRepair;
