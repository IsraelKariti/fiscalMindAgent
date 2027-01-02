import * as waTemplates from '../../db/queries/waTemplates.js';
import type { WaTemplateRow } from '../../db/types.js';
import { profileFor } from '../shared/collectorProfile.js';
import { templatesOfProfile } from './templatePurpose.js';

/**
 * load_templates_of_type: the WhatsApp templates an agent type may send
 * (openspec `whatsapp-templates`, "A template belongs to one agent type"): its
 * own rows and the unscoped ones, plus, for a type that uses templates of
 * another type as its own (`CollectorProfile.templatesFrom`), the rows of that
 * type with a listed purpose. The rule itself is templatesOfProfile
 * (templatePurpose.ts); this is the database wiring.
 */
export async function loadTemplatesOfType(agentType: string): Promise<WaTemplateRow[]> {
  const from = profileFor(agentType)?.templatesFrom;
  if (!from) return waTemplates.listForAgentType(agentType);
  return templatesOfProfile(await waTemplates.listForAgentTypes([agentType, from.agentType]), { agentType, templatesFrom: from });
}
