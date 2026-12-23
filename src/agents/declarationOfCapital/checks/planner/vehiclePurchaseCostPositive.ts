/**
 * state_vehicle: a stated purchase cost is above zero. `out` = the stated
 * facts; a cost that was not stated passes.
 */
export function vehiclePurchaseCostPositive(what: string, out: { purchase_cost?: number }): string | null {
  return out.purchase_cost !== undefined && !(out.purchase_cost > 0) ? `${what}: purchase_cost must be greater than 0` : null;
}
