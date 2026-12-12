import * as clients from '../db/queries/clients.js';
import * as messages from '../db/queries/messages.js';
import * as documentFiles from '../db/queries/documentFiles.js';
import * as waSenders from '../db/queries/waSenders.js';
import * as keyRows from '../db/queries/accountantAnthropicKeys.js';
import * as users from '../db/queries/users.js';
import { resolveAnthropicKeys } from '../llm/anthropicKeys.js';
import { checkAnthropicKey } from '../llm/anthropicKeyCheck.js';
import { raiseAlert } from '../alerts/raiseAlert.js';
import { recordAudit } from '../audit/audit.js';
import { loadAgentContext } from '../agents/resolve.js';
import { agentTypeOfInstance, getGeminiModel, resolveBackupModel } from '../llm/modelSettings.js';
import { providerForModel } from '../llm/modelCatalog.js';
import { getHolds, getHoldsFresh, noteProbeFailure, releaseHold, reportRecovered } from '../llm/providerOutage.js';
import {
  heldProviders,
  holdOldEnoughToAcknowledge,
  holdsForCaller,
  isKeyHeld,
  routeUnderHold,
  type AccountantKeyState,
  type DedicatedKeySlot,
  type OutageProvider,
  type ProviderHold,
} from '../llm/outageRules.js';
import { probeProvider, type ProbeResult } from '../llm/outageProbe.js';
import { withInboundInFlight } from './inboundTurn.js';
import { requestReplan } from './requestReplan.js';
import { isWhatsAppWindowOpen } from './whatsappWindow.js';
import { sendWhatsAppTextAndRecord } from '../twilio/sendAndRecord.js';
import { downloadBlob } from '../storage/blob.js';
import { env } from '../config/env.js';
import { logger } from '../util/logger.js';
import { createOutageRecovery, type RecoveryCounts, type RecoveryDeps } from './outageRecoveryCore.js';
import type { ClientRow, DocumentFileRow, MessageRow } from '../db/types.js';
import type { Readable } from 'node:stream';

/**
 * The real wiring of the recovery after a provider outage hold (openspec
 * `llm-provider-outage`); the order of the work is outageRecoveryCore.ts.
 */

/** Sent verbatim, no model consulted, once per client per hold (D10). */
export const OUTAGE_ACK_HE = 'קיבלתי, תודה. יש עיכוב קצר מצידנו, אחזור אליך בהקדם.';

export { createOutageRecovery } from './outageRecoveryCore.js';
export type { RecoveryCounts, RecoveryDeps } from './outageRecoveryCore.js';

async function readBlob(blobKey: string): Promise<Buffer> {
  const stream: Readable = (await downloadBlob(blobKey)).stream;
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export const realRecoveryDeps: RecoveryDeps = {
  // After an Anthropic hold, a client whose accountant has dedicated keys and
  // none usable stays held: recoverAccountant takes it when a key works again.
  async heldClients(provider) {
    const held = await clients.listOutageHeld(provider);
    if (provider !== 'anthropic' || held.length === 0) return held;
    const keyHeld = new Set((await keyRows.listKeyHeldAccountants()).map((a) => a.userId));
    return held.filter((c) => c.user_id === null || !keyHeld.has(c.user_id));
  },
  getClient: (id) => clients.getById(id),
  async loadAgent(client) {
    const agent = await loadAgentContext(client);
    const { definition } = agent;
    return {
      ...agent,
      rescreen: async (row) => {
        if (definition.rescreenInboundMessage) await definition.rescreenInboundMessage(agent, row);
      },
      reanalyze: async (file) => {
        if (!definition.analyzeInboundFile) return;
        await definition.analyzeInboundFile(agent, file, await readBlob(file.blob_key));
      },
      reverify: async () => {
        if (definition.reverifyCollected) await definition.reverifyCollected(agent);
      },
    };
  },
  pendingMessages: async (clientId) => (await messages.listScreenPending()).filter((r) => r.client_id === clientId),
  heldFiles: async (clientId) => (await documentFiles.listOutageHeld()).filter((f) => f.client_id === clientId && f.parent_file_id === null),
  inFlight: (clientId, fn) => withInboundInFlight(clientId, fn),
  stillHeld: async (provider) => (await getHoldsFresh())[provider] !== undefined,
  clearClientHeld: (clientId) => clients.clearOutageHeld(clientId),
  requestReplan: (clientId) => requestReplan(clientId),
};

export const recoverFromOutage = createOutageRecovery(realRecoveryDeps);

/**
 * The pure rule of plannerHeld: the planner's route under the open provider
 * holds and, for an accountant with dedicated Anthropic keys, under the state
 * of those keys.
 */
export function plannerRouteHeld(
  holds: Awaited<ReturnType<typeof getHolds>>,
  keys: AccountantKeyState,
  primaryProvider: ReturnType<typeof providerForModel>,
  backupProvider: ReturnType<typeof providerForModel> | null,
): boolean {
  return routeUnderHold(holdsForCaller(holds, keys), primaryProvider, backupProvider).route === 'held';
}

/**
 * Whether the planner stage can run right now for this client: its primary's
 * provider is held and no backup on a free provider exists, or the budget
 * hold is open, or the client's accountant has dedicated Anthropic keys and
 * none is usable (openspec `accountant-anthropic-key`). The deferred turn
 * waits instead of running into the refusal.
 */
export async function plannerHeld(clientId?: string): Promise<boolean> {
  const holds = await getHolds();
  // The planner models are those of the client's agent type (openspec `agent-type-model-settings`).
  const client = clientId ? await clients.getById(clientId) : null;
  const agentType = await agentTypeOfInstance(client?.agent_instance_id);
  const primary = await getGeminiModel('planner', agentType);
  const backup = await resolveBackupModel('planner', primary, agentType);
  const primaryProvider = providerForModel(primary);
  const backupProvider = backup ? providerForModel(backup) : null;
  const usesAnthropic = primaryProvider === 'anthropic' || backupProvider === 'anthropic';
  let keys: AccountantKeyState = { dedicated: false };
  if (usesAnthropic && client?.user_id) keys = await resolveAnthropicKeys(client.user_id);
  if (Object.keys(holds).length === 0 && !isKeyHeld(keys)) return false;
  return plannerRouteHeld(holds, keys, primaryProvider, backupProvider);
}

/**
 * The recovery of one accountant's waiting clients after a dedicated
 * Anthropic key of theirs works again (openspec `accountant-anthropic-key`):
 * the shared order of work (outageRecoveryCore.ts) over that accountant's
 * clients held for Anthropic. It stops when the accountant has no usable key
 * again, or when Anthropic itself is held (that hold's own recovery follows).
 */
export async function recoverAccountant(userId: string): Promise<RecoveryCounts> {
  const anthropicHeld = async () => (await getHoldsFresh()).anthropic !== undefined;
  if (await anthropicHeld()) return { clients: 0, messages: 0, files: 0 };
  const recover = createOutageRecovery({
    ...realRecoveryDeps,
    heldClients: async () => (await clients.listOutageHeldForUser(userId)).filter((c) => c.outage_held_provider === 'anthropic'),
    stillHeld: async () => isKeyHeld(await resolveAnthropicKeys(userId)) || (await anthropicHeld()),
  });
  return recover('anthropic');
}

/**
 * Recovers the accountant's waiting clients when the accountant can call
 * Anthropic again — a key was restored or saved, or the last dedicated key
 * was removed (back on the generic key) — and tells the admin how many.
 * A no-op while no key is usable or nobody waits.
 */
export async function recoverAccountantIfFree(userId: string): Promise<RecoveryCounts | null> {
  if (isKeyHeld(await resolveAnthropicKeys(userId))) return null;
  const waiting = (await clients.listOutageHeldForUser(userId)).filter((c) => c.outage_held_provider === 'anthropic');
  if (waiting.length === 0) return null;
  const recovered = await recoverAccountant(userId);
  const user = await users.getById(userId);
  const accountant = user?.hebrew_name ?? user?.name ?? user?.email ?? userId;
  logger.warn('accountant recovered after a dedicated key works again', { userId, ...recovered });
  recordAudit({ actorType: 'system', action: 'llm.accountant_keys_recovered', severity: 'info', targetType: 'user', targetId: userId, detail: { accountant, ...recovered } });
  await raiseAlert({
    rule: 'llm.accountant_keys_recovered',
    scopeKey: userId,
    severity: 'warning',
    title: `${accountant}: מפתח Anthropic חזר לפעול — ${recovered.clients} לקוחות שוחררו`,
    detail: { userId, accountant, ...recovered },
    throttleMinutes: 0,
  }).catch((err) => logger.error('accountant recovered alert failed', err, { userId }));
  return recovered;
}

export interface KeyProbeOutcome {
  userId: string;
  slot: DedicatedKeySlot;
  hint: string;
  result: 'restored' | 'still_failing';
  error?: string;
}

/**
 * One check round over the set-aside dedicated keys (the worker's tick; one
 * accountant's key from the admin's "check again"): a key Anthropic answers
 * is used again; a key that still fails keeps its state with the new error
 * and time, and no new alert. An accountant that has a usable key again gets
 * the recovery of their waiting clients.
 */
export async function probeSetAsideKeys(only?: { userId: string; slot?: DedicatedKeySlot }): Promise<KeyProbeOutcome[]> {
  const rows = (await keyRows.listSetAside(only?.userId)).filter((r) => !only?.slot || r.slot === only.slot);
  const outcomes: KeyProbeOutcome[] = [];
  const restoredUsers = new Set<string>();
  for (const row of rows) {
    if (row.apiKey === null) continue;
    const result = await checkAnthropicKey(row.apiKey, { userId: row.userId, hint: row.hint });
    if (result.ok) {
      await keyRows.clearSetAside(row.userId, row.slot);
      restoredUsers.add(row.userId);
      logger.warn('dedicated anthropic key restored', { userId: row.userId, slot: row.slot, hint: row.hint });
      recordAudit({ actorType: 'system', action: 'llm.dedicated_key_restored', severity: 'info', targetType: 'user', targetId: row.userId, detail: { slot: row.slot, keyHint: row.hint } });
      outcomes.push({ userId: row.userId, slot: row.slot, hint: row.hint, result: 'restored' });
    } else {
      await keyRows.noteCheckFailure(row.userId, row.slot, result.kind, result.error);
      outcomes.push({ userId: row.userId, slot: row.slot, hint: row.hint, result: 'still_failing', error: result.error });
    }
  }
  for (const userId of restoredUsers) {
    try {
      await recoverAccountantIfFree(userId);
    } catch (err) {
      logger.error('accountant recovery failed', err, { userId });
    }
  }
  return outcomes;
}

export type ProbeOutcome = { provider: OutageProvider; result: 'recovered'; recovered: RecoveryCounts } | { provider: OutageProvider; result: 'still_failing'; error: string };

/**
 * One probe round over every open hold (the worker's tick and the admin's
 * "retry now"): a provider that answers has its hold released first (the
 * recovery's own calls must pass the hold check), then its held work is
 * recovered and the recovered alert names the counts; a provider that still
 * fails keeps its hold with the new error and time, and no new alert.
 */
export async function probeAllHolds(): Promise<ProbeOutcome[]> {
  const holds = await getHoldsFresh();
  const outcomes: ProbeOutcome[] = [];
  for (const provider of heldProviders(holds)) {
    const hold = holds[provider] as ProviderHold;
    const result: ProbeResult = await probeProvider(provider, hold);
    if (!result.ok) {
      await noteProbeFailure(provider, result.error);
      outcomes.push({ provider, result: 'still_failing', error: result.error });
      continue;
    }
    await releaseHold(provider);
    const recovered = await recoverFromOutage(provider);
    await reportRecovered(provider, recovered);
    outcomes.push({ provider, result: 'recovered', recovered });
  }
  return outcomes;
}

/**
 * The one calm acknowledgement (D10): once a hold has lasted the configured
 * delay, every client who wrote during it (a message or file still waiting)
 * and has not been acknowledged gets the fixed line, over WhatsApp, inside
 * the open window, once per hold. 0 disables it.
 */
export async function acknowledgeHeldClients(now = new Date()): Promise<number> {
  const delay = env.LLM_OUTAGE_ACK_AFTER_SECONDS;
  if (delay <= 0) return 0;
  const holds = await getHoldsFresh();
  const old = heldProviders(holds).filter((p) => holdOldEnoughToAcknowledge(holds[p] as ProviderHold, now, delay));
  // An accountant with no usable dedicated key for longer than the delay: the same one acknowledgement.
  const oldKeyHeld = new Set(
    (await keyRows.listKeyHeldAccountants()).filter((a) => now.getTime() - new Date(a.since).getTime() >= delay * 1000).map((a) => a.userId),
  );
  if (old.length === 0 && oldKeyHeld.size === 0) return 0;
  let sent = 0;
  for (const client of await clients.listOutageHeld()) {
    if (client.outage_ack_sent_at || !client.wa_phone || !client.agent_instance_id) continue;
    if (!old.includes(client.outage_held_provider as OutageProvider) && !(client.user_id !== null && oldKeyHeld.has(client.user_id))) continue;
    const wrote = (await messages.countScreenPendingForClient(client.id)) > 0 || (await documentFiles.countOutageHeldForClient(client.id)) > 0;
    if (!wrote) continue;
    if (!(await isWhatsAppWindowOpen(client.id, now))) continue;
    const sender = await waSenders.getByInstanceId(client.agent_instance_id);
    if (!sender) continue;
    if (!(await clients.markOutageAckSent(client.id))) continue;
    try {
      await sendWhatsAppTextAndRecord(client.id, {
        from: sender.phone_number,
        to: client.wa_phone,
        body: OUTAGE_ACK_HE,
        reasoning: 'provider outage: fixed acknowledgement, no model consulted',
        agentInstanceId: client.agent_instance_id,
      });
      sent += 1;
    } catch (err) {
      logger.error('outage acknowledgement failed', err, { clientId: client.id });
    }
  }
  if (sent > 0) logger.info('outage acknowledgements sent', { sent });
  return sent;
}
