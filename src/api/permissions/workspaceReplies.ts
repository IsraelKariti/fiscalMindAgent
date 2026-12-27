import type { Request } from 'express';
import { can } from './access.js';

/**
 * The replies of a workspace that carry more than one item (openspec
 * `granular-permissions`): for a limited admin who views as an accountant each
 * part is sent only with the permission that shows it. Everyone else (a full
 * admin, the accountant, a staff viewer) gets the whole reply: `can` is true
 * for them.
 */

/** The fields of a client only the details tab shows (`see.client_details`). */
const DETAIL_FIELDS = ['phone', 'wa_phone', 'occupation', 'company', 'notes', 'wa_opted_in_at', 'wa_opted_in_by', 'wa_opted_out_at'] as const;
const DETAIL_AGENT_FIELDS = ['id_number', 'file_number', 'due_date'] as const;
/** The form the client filled before the conversation (`see.questionnaire_form`). */
const FORM_AGENT_FIELDS = ['form_answers'] as const;

function without(fields: unknown, keys: readonly string[]): unknown {
  if (typeof fields !== 'object' || fields === null) return fields;
  const kept: Record<string, unknown> = { ...(fields as Record<string, unknown>) };
  for (const key of keys) delete kept[key];
  return kept;
}

/**
 * A client as this request may read it. With `see.clients` alone: the name and
 * the state of the conversation. The contact details and the deadline need
 * `see.client_details`; the stored form needs `see.questionnaire_form`.
 */
export function clientFor<T extends object>(req: Request, client: T): T {
  if (req.adminLevel !== 'limited') return client;
  const out: Record<string, unknown> = { ...(client as Record<string, unknown>) };
  if (!can(req, 'see.client_details')) {
    if ('email_address' in out) out['email_address'] = '';
    for (const key of DETAIL_FIELDS) if (key in out) out[key] = null;
    if ('agent_fields' in out) out['agent_fields'] = without(out['agent_fields'], DETAIL_AGENT_FIELDS);
  }
  if (!can(req, 'see.questionnaire_form') && 'agent_fields' in out) {
    out['agent_fields'] = without(out['agent_fields'], FORM_AGENT_FIELDS);
  }
  return out as T;
}

/** A part of a reply, or the empty value when the request lacks the permission that shows it. */
export function partFor<T, E>(req: Request, key: string, value: T, empty: E): T | E {
  return can(req, key) ? value : empty;
}
