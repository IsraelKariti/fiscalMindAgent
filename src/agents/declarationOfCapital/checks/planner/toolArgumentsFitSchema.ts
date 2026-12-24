import { failed } from '../../../shared/checkFailure.js';

/**
 * validate_message, `tool_calls`: the arguments of the call fit the schema of
 * its tool (every field present, of the right kind, and no extra field). Runs
 * for every call of an offered tool that applies. The text gives the place and
 * the message of the first fault the schema check found.
 */
export function toolArgumentsFitSchema(
  call: { name: string },
  valid: boolean,
  issue: { path: readonly (string | number)[]; message: string } | undefined,
): string | null {
  if (valid) return null;
  const where = issue && issue.path.length > 0 ? ` at ${issue.path.join('.')}` : '';
  return failed('tool_arguments_fit_schema', `tool "${call.name}"${where}: ${issue?.message ?? 'invalid arguments'}`);
}
