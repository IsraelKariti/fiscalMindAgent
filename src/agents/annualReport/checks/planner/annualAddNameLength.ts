import { failed } from '../../../shared/checkFailure.js';

const MAX_NAME = 200;

/**
 * add_required_document_to_client_list: the name of the new document has 1 to
 * 200 characters. `name` is trimmed: the spaces around it do not count.
 */
export function annualAddNameLength(tool: string, name: string): string | null {
  if (name === '') return failed('annual_add_name_length', `${tool}: the name is empty — name the concrete document, with the employer or the company`);
  if (name.length > MAX_NAME) return failed('annual_add_name_length', `${tool}: the name has ${name.length} characters — give at most ${MAX_NAME}`);
  return null;
}
