import type { DecisionContext } from '../../decisionSchema.js';

/**
 * ask_team (openspec `team-questions`): a message the question cites is a
 * real inbound message of this thread. `cited` = the cited message id,
 * trimmed; '' (no message cited) passes. Runs last.
 */
export function askTeamCitedMessageIsInbound(tool: string, cited: string, ctx: Pick<DecisionContext, 'intake'>): string | null {
  if (cited !== '' && ctx.intake && !ctx.intake.inboundTexts.has(cited)) {
    return `${tool}: evidence_message_id "${cited}" is not an inbound message of this thread — cite a real message id or ''`;
  }
  return null;
}
