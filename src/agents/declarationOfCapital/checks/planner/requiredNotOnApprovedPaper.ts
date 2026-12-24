import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required with resolution required: an approved property paper settles
 * no row. `evidence` = the evidence the earlier rules accepted for the
 * resolution. Runs last, after the evidence rules.
 *
 * No input reaches the failure today: for a resolution the rule of the cited
 * file (decisionSchema.ts `validateProvenByFile`) accepts a self-evident file
 * only, and refuses every other file with its own text.
 */
export function requiredNotOnApprovedPaper(what: string, evidence: object): string | null {
  if ('source' in evidence && evidence.source === 'approved_file') return failed('required_not_on_approved_paper', `${what}: an approved property paper settles no row; quote the client instead`);
  return null;
}
