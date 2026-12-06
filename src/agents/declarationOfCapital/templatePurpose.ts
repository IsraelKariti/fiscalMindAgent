import type { WaTemplateRow } from '../../db/types.js';

/** A template of the agent type the planner may not send to this client, with the reason. */
export interface HiddenTemplate {
  template: WaTemplateRow;
  /** Why the planner may not send it to this client, in the prompt's language. */
  reason: string;
}

/**
 * Which templates the planner may send to this client (openspec
 * `whatsapp-templates`): `intro` ones only until a message was delivered,
 * `reopen` ones only after. The others are listed as hidden, with the reason,
 * so the prompt and the gate agree. `handoff` templates are code-sent
 * (openspec `handoff-notice`): dropped first, neither offered nor listed. Pure.
 */
export function splitTemplatesByPurpose(
  all: WaTemplateRow[],
  firstContactDone: boolean,
): { templates: WaTemplateRow[]; hiddenTemplates: HiddenTemplate[] } {
  const templates: WaTemplateRow[] = [];
  const hiddenTemplates: HiddenTemplate[] = [];
  for (const t of all) {
    if (t.purpose === 'handoff') continue;
    const usable = t.purpose === 'intro' ? !firstContactDone : firstContactDone;
    if (usable) templates.push(t);
    else hiddenTemplates.push({ template: t, reason: hiddenTemplateReason(t) });
  }
  return { templates, hiddenTemplates };
}

/**
 * Why nothing can be sent while the 24h window is closed and the agent type
 * has no template of the purpose this client needs (openspec
 * `whatsapp-templates`, "Templates not yet seeded"); null when something is
 * sendable. Pure.
 */
export function missingTemplateReason(windowOpen: boolean, usableTemplates: number, firstContactDone: boolean): string | null {
  if (windowOpen || usableTemplates > 0) return null;
  const missing = firstContactDone ? 'reopen' : 'intro';
  return `the 24h window is closed and no '${missing}' template is registered for this agent type`;
}

/** One sentence the prompt and the gate both use for a template of the wrong purpose. */
export function hiddenTemplateReason(t: WaTemplateRow): string {
  return t.purpose === 'intro'
    ? 'intro template, already delivered to this client — never send it twice'
    : 'reopen template: the client has not had the first contact yet';
}
