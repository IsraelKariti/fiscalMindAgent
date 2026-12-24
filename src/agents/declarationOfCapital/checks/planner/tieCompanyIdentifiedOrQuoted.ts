import { failed } from '../../../shared/checkFailure.js';

/**
 * A file tie to an item of a type that belongs to an institution: when the
 * company of the file was not recognised, the tie needs the client's own
 * words (a quote) that tie this file to this item. Runs after the companies
 * were compared and were not found different.
 */
export function tieCompanyIdentifiedOrQuoted(allowed: boolean): 'company_unidentified_no_client_quote' | null {
  return allowed ? null : failed('tie_company_identified_or_quoted', 'company_unidentified_no_client_quote');
}
