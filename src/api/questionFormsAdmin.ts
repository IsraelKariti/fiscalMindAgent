import type { RequestHandler } from 'express';
import { z } from 'zod';
import { formKeysOf, questionFormHash, questionFormsView, type FormsAccount } from '../agents/annualReport/questionForms.js';
import { profileFor } from '../agents/shared/collectorProfile.js';
import type { IntakeQuestion } from '../agents/shared/collectorProfileTypes.js';
import { recordAudit } from '../audit/audit.js';
import { env } from '../config/env.js';
import * as waBusinessAccounts from '../db/queries/waBusinessAccounts.js';
import * as waQuestionForms from '../db/queries/waQuestionForms.js';

/**
 * The WhatsApp forms of an agent type's questions (openspec
 * `whatsapp-question-forms`): an admin builds each form in WhatsApp Manager
 * from the definition shown here and enters its id. Admin only (router.ts).
 */

/** The WhatsApp Business Accounts in use: the platform's first, then each accountant's own. An account two accountants share is listed once. */
async function accountsInUse(): Promise<FormsAccount[]> {
  const own = await waBusinessAccounts.listWithOwner();
  const accounts: FormsAccount[] = [...(env.TWILIO_WABA_ID ? [{ wabaId: env.TWILIO_WABA_ID, owner: null }] : []), ...own.map((a) => ({ wabaId: a.waba_id, owner: a.owner_name }))];
  return accounts.filter((a, i) => accounts.findIndex((b) => b.wabaId === a.wabaId) === i);
}

/** The questions of the agent type, or null after answering 404 (an unknown type, or one whose questions use no form). */
function questionsWithFormsOr404(req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]): readonly IntakeQuestion[] | null {
  const questions = profileFor(String(req.params.agentType))?.questions ?? [];
  if (formKeysOf(questions).length > 0) return questions;
  res.status(404).json({ error: 'This agent type has no WhatsApp forms.' });
  return null;
}

const formsResponse = async (questions: readonly IntakeQuestion[]) => questionFormsView(questions, await accountsInUse(), await waQuestionForms.listAll());

/** GET /api/admin/agent-types/:agentType/question-forms — every form with its definition and its id per business account. */
export const adminGetQuestionForms: RequestHandler = async (req, res) => {
  const questions = questionsWithFormsOr404(req, res);
  if (questions) res.json(await formsResponse(questions));
};

/** A form id in WhatsApp Manager is a number; null removes the registration. */
const FormIdSchema = z.object({ wabaId: z.string().min(1), flowId: z.string().trim().regex(/^\d{5,30}$/).nullable() }).strict();

/** PUT /api/admin/agent-types/:agentType/question-forms/:formKey — enter, change or remove the id of one form under one business account. */
export const adminSetQuestionForm: RequestHandler = async (req, res) => {
  const questions = questionsWithFormsOr404(req, res);
  if (!questions) return;
  const formKey = String(req.params.formKey);
  const definitionHash = questionFormHash(questions, formKey);
  if (!definitionHash) {
    res.status(404).json({ error: 'Form not found.' });
    return;
  }
  const parsed = FormIdSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'A form id holds digits only.' });
    return;
  }
  const { wabaId, flowId } = parsed.data;
  if (!(await accountsInUse()).some((a) => a.wabaId === wabaId)) {
    res.status(404).json({ error: 'WhatsApp Business Account not found.' });
    return;
  }
  const previous = (await waQuestionForms.listForWaba(wabaId)).find((f) => f.form_key === formKey)?.flow_id ?? null;
  if (flowId) await waQuestionForms.upsert({ wabaId, formKey, flowId, definitionHash });
  else await waQuestionForms.remove(wabaId, formKey);
  recordAudit({
    actorType: 'admin',
    actorUserId: req.realUserId ?? null,
    action: 'admin.question_form_changed',
    detail: { agentType: String(req.params.agentType), formKey, wabaId, flowId, previousFlowId: previous },
  });
  res.json(await formsResponse(questions));
};
