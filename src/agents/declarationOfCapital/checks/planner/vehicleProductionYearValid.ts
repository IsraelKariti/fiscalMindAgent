import { failed } from '../../../shared/checkFailure.js';

/**
 * state_vehicle: a stated production year is a whole four-digit year, from
 * 1900 to 2100. `out` = the stated facts; a year that was not stated passes.
 */
export function vehicleProductionYearValid(what: string, out: { production_year?: number }): string | null {
  if (out.production_year !== undefined && !(Number.isInteger(out.production_year) && out.production_year >= 1900 && out.production_year <= 2100)) {
    return failed('vehicle_production_year_valid', `${what}: production_year must be a four-digit year, got ${out.production_year}`);
  }
  return null;
}
