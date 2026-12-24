import { isInstitutionBound } from '../../catalog.js';
import { rowCompanyUnknown } from '../../companyClarification.js';
import type { TypedRow } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/** A row that may take a company, or the reason it may not (openspec `item-company-clarification`). */
function setCompanyTargetFault(row: TypedRow | undefined, documentId: string, tool: string): string | null {
  if (!row) return `document ${documentId} is not an already-resolved catalog row of this client`;
  if (row.status !== 'pending') return `document ${documentId} is ${row.status} — only a pending row can take a company`;
  if (!isInstitutionBound(row.typeKey)) {
    return `document ${documentId} is a ${row.typeKey ?? 'ad-hoc'} row — only a bank, fund or policy row (an institution-bound type) names a company`;
  }
  if (!rowCompanyUnknown({ name: row.name ?? '', type_key: row.typeKey, status: row.status })) {
    return `document ${documentId} already names a company ("${row.name ?? ''}") — ${tool} only fills a row whose line says the company is unknown`;
  }
  return null;
}

/**
 * set_company (openspec `item-company-clarification`): the target is a
 * pending row of an institution-bound type (a bank, a fund, a policy) whose
 * name names no company yet. `row` = the row with that id, absent when the
 * client has none. `tool` = the name the model called the tool by.
 */
export function setCompanyRowAllows(what: string, row: TypedRow | undefined, documentId: string, tool: string): string | null {
  const fault = setCompanyTargetFault(row, documentId, tool);
  return failed('set_company_row_allows', fault && `${what}: ${fault}`);
}
