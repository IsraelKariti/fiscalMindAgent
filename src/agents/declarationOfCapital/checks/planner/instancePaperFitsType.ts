import { failed } from '../../../shared/checkFailure.js';

/**
 * The paper of one instance fits its document type (openspec
 * `document-papers`): an instance of a type with papers names one of the
 * papers of that type; an instance of a type without papers names none.
 * `papers` = the papers the type declares; `paperOfType` = the type declares
 * the paper the instance names. Called through `instancePaperFault`
 * (catalog.ts), which the planner's rules and the questionnaire mapping share.
 */
export function instancePaperFitsType(
  paperKey: string | null | undefined,
  typeKey: string | null | undefined,
  papers: readonly { key: string }[],
  paperOfType: boolean,
): string | null {
  if (papers.length === 0) {
    return paperKey ? failed('instance_paper_fits_type', `paper "${paperKey}" on a type without papers`) : null;
  }
  if (!paperKey) return failed('instance_paper_fits_type', `instance names no paper (one of: ${papers.map((p) => p.key).join(', ')})`);
  if (!paperOfType) return failed('instance_paper_fits_type', `paper "${paperKey}" is not a paper of type "${typeKey}"`);
  return null;
}
