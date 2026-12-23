import { institutionLabel, tieAllowedByCompany, type CompanyComparison, type Institution } from '../../institutions.js';

/**
 * validate_classification: for an item of an institution-bound type (openspec
 * `unlisted-files`), the company printed on the file is identified and is the
 * company the item names. An item that names no company keeps the match on the
 * type agreement checked before. The gate never has the client's words, so a
 * file of an unidentified company is dropped too.
 */
export function issuerMatchesItem(comparison: CompanyComparison, institutions?: readonly Institution[]): string | null {
  if (tieAllowedByCompany(comparison, false)) return null;
  return comparison.verdict === 'different'
    ? `companies differ: the file is from ${institutionLabel(comparison.fileKey, institutions)}, the item names ${institutionLabel(comparison.itemKey, institutions)}`
    : 'file company not identified';
}
