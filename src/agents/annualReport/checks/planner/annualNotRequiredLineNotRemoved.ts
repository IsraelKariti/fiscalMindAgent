import { failed } from '../../../shared/checkFailure.js';

/**
 * mark_document_type_as_not_required: the line was not already removed from
 * the list. A removed line is settled, so there is nothing to do.
 */
export function annualNotRequiredLineNotRemoved(tool: string, line: { name: string; status: string }): string | null {
  return line.status === 'retired' ? failed('annual_not_required_line_not_removed', `${tool}: "${line.name}" was already removed from the list — nothing to do`) : null;
}
