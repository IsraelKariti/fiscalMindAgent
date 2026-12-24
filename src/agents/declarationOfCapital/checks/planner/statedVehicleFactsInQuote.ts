import type { VehicleFacts } from '../../../../db/types.js';
import { amountAppearsIn } from '../../decisionSchema.js';
import { VEHICLE_FACT_LABELS_HE, hasAnyVehicleFact, vehicleFactMissingFromQuote } from '../../vehicleDeclaration.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * state_vehicle (openspec `vehicle-declaration`): every stated fact is written
 * in the client's quote: a year and a plate as digits, a cost as a number
 * (also "N אלף" / "N מיליון"), the make and the model as text. The text names
 * the first fact that is missing.
 *
 * No fact at all is allowed: the client said they know nothing more, and the
 * quote is those words. The declaration closes with every fact unknown.
 */
export function statedVehicleFactsInQuote(what: string, statement: { facts: VehicleFacts; evidence: { quote: string } }): string | null {
  const missing = hasAnyVehicleFact(statement.facts) ? vehicleFactMissingFromQuote(statement.facts, statement.evidence.quote, amountAppearsIn) : null;
  const note = missing
    ? `${what}: the ${VEHICLE_FACT_LABELS_HE[missing]} (${missing}) is not written in the quote — copy the fact as the client wrote it, or ask the client to write it plainly`
    : null;
  return failed('stated_vehicle_facts_in_quote', note);
}
