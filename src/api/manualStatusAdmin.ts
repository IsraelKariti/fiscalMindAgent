import { z } from 'zod';
import type { RequestHandler } from 'express';
import type { ManualStatusOutcome } from '../agents/declarationOfCapital/manualStatus.js';
import { MANUAL_STATUS_TARGETS, type ManualStatusTarget } from '../agents/declarationOfCapital/manualStatusRules.js';

/**
 * POST /api/admin/clients/:clientId/status — a full admin sets the status of
 * one client by hand, silently (openspec `manual-conversation-status`). Body:
 * `{ "status": "complete" | "window_ended" | "refused" }`. The route is behind
 * requireFullAdmin (router.ts); the rules are in manualStatusRules.ts.
 *
 * Answers: 200 `{ changed, from, to }` (dot states; `changed: false` when the
 * client already has that state); 400 `invalid_status`; 404
 * `client_not_found` (also a deleted client); 409 `already_complete`; 409
 * `list_not_settled` with `unsettledRows`. No answer carries a name, a phone
 * number or a message.
 *
 * The function that applies the change is passed in (router.ts passes
 * `applyManualStatus`), so this file loads no database and no queue.
 */

const StatusBodySchema = z.object({ status: z.enum(MANUAL_STATUS_TARGETS) }).strict();

const REFUSAL_HTTP_STATUS = { client_not_found: 404, already_complete: 409, list_not_settled: 409 } as const;

export type ApplyManualStatus = (clientId: string, target: ManualStatusTarget, adminUserId: string | null) => Promise<ManualStatusOutcome>;

export function setClientStatusByHandWith(apply: ApplyManualStatus): RequestHandler {
  return async (req, res) => {
    const body = StatusBodySchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: 'Expected { status: "complete" | "window_ended" | "refused" }.', code: 'invalid_status' });
      return;
    }
    const clientId = z.string().uuid().safeParse(req.params.clientId);
    if (!clientId.success) {
      res.status(404).json({ error: 'Client not found.', code: 'client_not_found' });
      return;
    }
    const outcome = await apply(clientId.data, body.data.status, req.realUserId ?? null);
    if (outcome.ok) {
      res.json({ changed: outcome.changed, from: outcome.from, to: outcome.to });
      return;
    }
    const { ok: _ok, ...refusal } = outcome;
    res.status(REFUSAL_HTTP_STATUS[refusal.code]).json(refusal);
  };
}
