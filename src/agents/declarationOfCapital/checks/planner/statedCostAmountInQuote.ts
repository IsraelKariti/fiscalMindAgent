import { amountAppearsIn } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * state_cost (openspec `chat-stated-cost`): the amount is above zero and is
 * written in the client's quote as a number: digits, with or without
 * thousand separators, or digits followed by "אלף" / "מיליון". An amount the
 * client wrote in words does not pass. Runs last, after the evidence and the
 * currency rules.
 */
export function statedCostAmountInQuote(what: string, cost: { amount: number; evidence: { quote: string } }): string | null {
  const ok = amountAppearsIn(cost.amount, cost.evidence.quote);
  const note = ok
    ? null
    : cost.amount > 0
      ? `${what}: the amount ${cost.amount} is not written in the quote as a number — if the client wrote it in words, ask for the price in digits`
      : `${what}: the amount must be greater than 0`;
  return failed('stated_cost_amount_in_quote', note);
}
