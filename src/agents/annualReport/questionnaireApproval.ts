import * as clientAnswers from '../../db/queries/clientAnswers.js';
import * as clientDocuments from '../../db/queries/clientDocuments.js';
import * as clients from '../../db/queries/clients.js';
import * as waSenders from '../../db/queries/waSenders.js';
import type { ClientDocumentRow, ClientRow, ResolutionEvidence } from '../../db/types.js';
import { recordAudit } from '../../audit/audit.js';
import { publishClientUpdated } from '../../events/clientEvents.js';
import { isWhatsAppWindowOpen } from '../../orchestration/whatsappWindow.js';
import { sendWhatsAppTextAndRecord } from '../../twilio/sendAndRecord.js';
import { logger } from '../../util/logger.js';
import type { CollectorProfile } from '../shared/collectorProfileTypes.js';
import { capitalClientTaxYear } from '../shared/taxYear.js';
import { thankYouText } from './questionMessage.js';
import { givenAnswersOf, questionOf, questionText, ruledOutTypes } from './questionnaire.js';

/**
 * The client approved the summary (openspec `questionnaire-conversation`, "The
 * approval opens the document stage"): the approval is stored once, the
 * document types the answers rule out are settled, and the client gets one
 * fixed thank-you message. Called by a tap and by the planner alike, under the
 * client lock; what comes next (the document stage) is the caller's.
 */
export async function approveQuestionnaire(client: ClientRow, profile: CollectorProfile, opts: { mayWrite: boolean } = { mayWrite: true }): Promise<{ settled: ClientDocumentRow[] } | null> {
  const approved = await clients.approveQuestionnaire(client.id);
  if (!approved) {
    logger.info('questionnaire already approved, nothing to do', { clientId: client.id });
    return null;
  }
  const settled = await settleRuledOutTypes(approved, profile);
  const thanks = opts.mayWrite ? await sendThankYou(approved) : ({ sent: false, reason: 'the client is paused' } as const);
  recordAudit({
    actorType: 'system',
    action: 'approve_questionnaire',
    agentInstanceId: client.agent_instance_id,
    clientId: client.id,
    detail: { clientName: client.name, notRequired: settled.map((d) => d.name), ...(thanks.sent ? { draftId: thanks.messageId } : { thankYouSkipped: thanks.reason }) },
  });
  publishClientUpdated(client.id);
  return { settled };
}

/** settle_ruled_out_types — every open line of a type no answer calls for becomes not required, with the answer as its reason. */
async function settleRuledOutTypes(client: ClientRow, profile: CollectorProfile): Promise<ClientDocumentRow[]> {
  const [rows, documents] = await Promise.all([clientAnswers.listForClient(client.id), clientDocuments.listForClient(client.id)]);
  const answers = givenAnswersOf(rows);
  const taxYear = capitalClientTaxYear(client, new Date());
  const settled: ClientDocumentRow[] = [];
  for (const { typeKey, questionKey } of ruledOutTypes(profile.questions, answers)) {
    const question = questionKey ? questionOf(profile.questions, questionKey) : null;
    const answer = rows.find((r) => r.question_key === questionKey);
    const evidence: ResolutionEvidence = question && answer ? { source: 'form', question: questionText(question, answers, taxYear), quote: answer.answer } : { source: 'not_asked' };
    for (const document of documents.filter((d) => d.type_key === typeKey && d.status === 'unresolved')) {
      const row = await clientDocuments.resolveNotRequired(document.id, client.id, evidence);
      if (!row) continue;
      settled.push(row);
      recordAudit({
        actorType: 'system',
        action: 'document.resolved',
        agentInstanceId: client.agent_instance_id,
        clientId: client.id,
        targetType: 'client_document',
        targetId: row.id,
        detail: { clientName: client.name, name: row.name, typeKey, resolution: 'not_required', evidence },
      });
    }
  }
  return settled;
}

/** send_thank_you — like the closing message: fixed, sent at once, skipped with its reason when it cannot go out. */
async function sendThankYou(client: ClientRow): Promise<{ sent: true; messageId: string } | { sent: false; reason: string }> {
  try {
    const sender = client.agent_instance_id ? await waSenders.getByInstanceId(client.agent_instance_id) : null;
    if (!client.wa_enabled || !client.wa_phone || !sender) return { sent: false, reason: 'whatsapp not available for this client' };
    if (!(await isWhatsAppWindowOpen(client.id))) return { sent: false, reason: '24h window closed' };
    const row = await sendWhatsAppTextAndRecord(client.id, {
      from: sender.phone_number,
      to: client.wa_phone,
      body: thankYouText(client),
      reasoning: 'thank-you message after the client approved the summary of the questionnaire',
      agentInstanceId: client.agent_instance_id,
    });
    return { sent: true, messageId: row.id };
  } catch (err) {
    logger.error('questionnaire thank-you message failed', err, { clientId: client.id });
    return { sent: false, reason: 'send failed' };
  }
}
