import { companyAppearsInQuote } from '../../companyClarification.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * set_company (openspec `item-company-clarification`): the company the call
 * gives is not empty and is written in the client's quote. Both are compared
 * the way the institutions table compares names. `company` is trimmed before
 * the check. Runs after the evidence rules.
 */
export function setCompanyInQuote(what: string, company: string, quote: string): string | null {
  const inQuote = companyAppearsInQuote(company, quote);
  const note = inQuote
    ? null
    : company === ''
      ? `${what}: the company is empty — give the company as the client named it`
      : `${what}: the company "${company}" is not written in the quote — quote the client's words that name it`;
  return failed('set_company_in_quote', note);
}
