import { failed } from '../../../shared/checkFailure.js';

/**
 * goal_complete (openspec `declaration-completion`): accepted when every row
 * is settled (approved / stated / not_required / retired), with no
 * confirmation from the client; refused otherwise, naming up to five of the
 * rows that are still open. A client with no documents trusts the call. The
 * last rule of the tool.
 */
export function endingGoalDocumentsSettled(tool: string, live: { hasDocuments: boolean; allSettled: boolean; unsettled?: readonly string[] }): string | null {
  if (live.hasDocuments && !live.allSettled) {
    const names = (live.unsettled ?? []).slice(0, 5);
    const which = names.length > 0 ? `: ${names.join(', ')}${(live.unsettled?.length ?? 0) > names.length ? ', …' : ''}` : '';
    return failed('ending_goal_documents_settled', `${tool} refused: documents are still unsettled (pending, collected or claimed rows remain)${which}`);
  }
  return null;
}
