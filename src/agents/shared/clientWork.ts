import * as agentInstances from '../../db/queries/agentInstances.js';
import type { ClientRow } from '../../db/types.js';
import { profileOrCapital, type CollectorProfile } from './collectorProfile.js';
import { capitalClientTaxYear } from './taxYear.js';

/** "for the capital declaration" — what the fixed texts say when no agent type is known (the wording before profiles existed). */
export const CAPITAL_FOR_WORK_HE = 'להצהרת ההון';

/** The collector profile of the client's agent type, read from its instance row; the declaration of capital's when the client has no instance. */
export async function profileOfClient(client: Pick<ClientRow, 'agent_instance_id'>): Promise<CollectorProfile> {
  const instance = client.agent_instance_id ? await agentInstances.getById(client.agent_instance_id) : null;
  return profileOrCapital(instance?.agent_type);
}

/**
 * "for the <work>" as the fixed Hebrew texts of this client say it (openspec
 * `annual-report-agent`): "להצהרת ההון" for a capital declaration client,
 * "לדוח השנתי לשנת 2025" for an annual report client.
 */
export async function forWorkHeOfClient(client: Pick<ClientRow, 'agent_instance_id' | 'agent_fields'>, now: Date = new Date()): Promise<string> {
  return (await profileOfClient(client)).forWorkHe(capitalClientTaxYear(client, now));
}
