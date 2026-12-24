import { failed } from '../../../shared/checkFailure.js';

/**
 * A file tie to an item of a type that belongs to an institution (a bank, a
 * fund, an insurer): when the company printed on the file and the company in
 * the name of the item were both recognised, they are the same company. The
 * client's words do not change this.
 */
export function tieCompaniesAgree(verdict: string): 'companies_differ' | null {
  return verdict === 'different' ? failed('tie_companies_agree', 'companies_differ') : null;
}
