import * as clients from '../../db/queries/clients.js';
import * as clientDocuments from '../../db/queries/clientDocuments.js';
import { withClientLock } from '../../db/withClientLock.js';
import { removeFutureMessage } from '../../orchestration/removeFutureMessage.js';
import { publishClientUpdated } from '../../events/clientEvents.js';
import { recordAudit } from '../../audit/audit.js';
import { logger } from '../../util/logger.js';
import type { DotState } from '../shared/mondayDocumentsStatus.js';
import { manualStatusChange, type ManualStatusRefusal, type ManualStatusTarget } from './manualStatusRules.js';

/**
 * A status set by hand (openspec `manual-conversation-status`): a full admin
 * moves one client to complete, window ended or refused, and nothing is told
 * to anyone.
 *
 * THIS FILE SENDS NOTHING, ON PURPOSE. It has no WhatsApp send, no email to
 * the accountant and no write of the monday board, and it starts no planner
 * run. Do not add one here: the agent's own stops (plan.ts, router.ts
 * `onDocumentsChanged`, overdueScan.ts, clientDecline.ts) are the ones that
 * notify. tests/manualStatusRules.test.ts fails for an import of a sender.
 */

export type ManualStatusOutcome =
  | { ok: true; changed: boolean; from: DotState; to: DotState }
  | ({ ok: false } & ManualStatusRefusal);

/**
 * Applies the change under the client lock, so a planner run or a send in
 * flight finishes first: read the client and its rows, ask the rule, make the
 * one write, remove the message that waits (and a draft that waits for
 * review, and an unsent fixed reminder), clear the "drafting" stamps, record
 * one audit row, refresh the open workspaces.
 */
export function applyManualStatus(clientId: string, target: ManualStatusTarget, adminUserId: string | null): Promise<ManualStatusOutcome> {
  return withClientLock(clientId, async (): Promise<ManualStatusOutcome> => {
    const client = await clients.getAnyById(clientId);
    if (!client) return { ok: false, code: 'client_not_found' };
    const decision = manualStatusChange(client, await clientDocuments.listForClient(clientId), target);
    if (decision.kind === 'refused') {
      const { kind: _kind, ...refusal } = decision;
      return { ok: false, ...refusal };
    }
    if (decision.kind === 'unchanged') return { ok: true, changed: false, from: decision.from, to: decision.to };

    const updated = await clients.setStatusByHand(clientId, decision.write, new Date().toISOString());
    // The conditional write found the client deleted or complete: it changed since the read above.
    if (!updated) return { ok: false, code: (await clients.getById(clientId)) ? 'already_complete' : 'client_not_found' };

    await removeFutureMessage(clientId, 'goal_changed');
    await clients.clearDraftingState(clientId);
    recordAudit({
      actorType: 'admin',
      action: 'client.status_set_by_hand',
      actorUserId: adminUserId,
      agentInstanceId: client.agent_instance_id,
      clientId,
      targetType: 'client',
      targetId: clientId,
      detail: { clientName: client.name, from: decision.from, to: decision.to },
    });
    publishClientUpdated(clientId);
    logger.info('client status set by hand', { clientId, adminUserId, from: decision.from, to: decision.to });
    return { ok: true, changed: true, from: decision.from, to: decision.to };
  });
}
