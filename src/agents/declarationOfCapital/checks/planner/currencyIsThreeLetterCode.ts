import { failed } from '../../../shared/checkFailure.js';

/**
 * state_cost and state_vehicle: the currency of a stated amount is a
 * three-letter code. `currency` = the value as it reached the rule; `code` =
 * the same value trimmed and in upper case.
 */
export function currencyIsThreeLetterCode(what: string, currency: string, code: string): string | null {
  return !/^[A-Z]{3}$/.test(code) ? failed('currency_is_three_letter_code', `${what}: currency must be a three-letter code (ILS, USD, EUR), got "${currency}"`) : null;
}
