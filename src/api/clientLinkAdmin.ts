import { z } from 'zod';
import type { RequestHandler } from 'express';

/**
 * GET /api/admin/clients/:clientId/link — what the client link
 * (`<site>/#/clients/<clientId>`, openspec `client-links`) needs to reach the
 * conversation of a client: the accountant whose account is entered, and the
 * agent the client belongs to. The route is behind `view_as.start`
 * (router.ts): it answers "which account do I enter for this client", and only
 * a person who may enter accounts can use the answer.
 *
 * Answers: 200 `{ clientId, deleted, accountant: { id, email, name }, agent:
 * { instanceId, agentType } }`; 404 for an id that is malformed, that matches
 * no client, or whose client has no accountant or no agent. A deleted client
 * is answered, with `deleted: true`: the page says so and enters nothing.
 *
 * The answer holds nothing of the client itself: no name, no phone number, no
 * status. It changes nothing.
 *
 * The three reads are passed in (router.ts passes the real queries), so this
 * file loads no database.
 */

export interface ClientLinkReads {
  /** The client by id, a deleted one too. */
  getClient: (id: string) => Promise<{ id: string; user_id: string | null; agent_instance_id: string | null; deleted_at: Date | null } | null>;
  getUser: (id: string) => Promise<{ id: string; email: string; name: string | null; hebrew_name?: string | null } | null>;
  getInstance: (id: string) => Promise<{ id: string; agent_type: string } | null>;
}

export interface ClientLinkReply {
  clientId: string;
  deleted: boolean;
  accountant: { id: string; email: string; name: string | null };
  agent: { instanceId: string; agentType: string };
}

const NOT_FOUND = { error: 'Client not found.', code: 'client_not_found' } as const;

export function adminGetClientLinkWith(reads: ClientLinkReads): RequestHandler {
  return async (req, res) => {
    const clientId = z.string().uuid().safeParse(req.params.clientId);
    const client = clientId.success ? await reads.getClient(clientId.data) : null;
    if (!client || !client.user_id || !client.agent_instance_id) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    const [accountant, instance] = await Promise.all([reads.getUser(client.user_id), reads.getInstance(client.agent_instance_id)]);
    if (!accountant || !instance) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    const reply: ClientLinkReply = {
      clientId: client.id,
      deleted: client.deleted_at !== null,
      accountant: { id: accountant.id, email: accountant.email, name: accountant.hebrew_name?.trim() || accountant.name },
      agent: { instanceId: instance.id, agentType: instance.agent_type },
    };
    res.json(reply);
  };
}
