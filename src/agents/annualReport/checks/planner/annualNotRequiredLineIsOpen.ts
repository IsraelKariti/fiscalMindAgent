import { failed } from '../../../shared/checkFailure.js';

/**
 * mark_document_type_as_not_required: the line is an open line (status
 * `unresolved`). A line that is already a document of the list is removed
 * with the remove tool instead. Runs after the checks that the line is not
 * already marked not required and was not already removed.
 */
export function annualNotRequiredLineIsOpen(tool: string, line: { name: string; status: string }): string | null {
  if (line.status !== 'unresolved') {
    return failed('annual_not_required_line_is_open', `${tool}: "${line.name}" is not an open line, it is a document of the list (${line.status}) — a document is removed with remove_document_from_client_list`);
  }
  return null;
}
