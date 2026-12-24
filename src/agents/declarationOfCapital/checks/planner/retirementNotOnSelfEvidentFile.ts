import { failed } from '../../../shared/checkFailure.js';

/**
 * retire_document with `proven_by_file_id`: a self-evident file (a report of
 * a known institution in the client's or spouse's name, openspec
 * `unlisted-files`) creates its own item and never retires anything. `kind` =
 * the change the file is cited for. Runs when the cited file is self-evident.
 */
export function retirementNotOnSelfEvidentFile(what: string, fileId: string, kind: 'retire' | 'add' | 'resolve'): string | null {
  return kind === 'retire' ? failed('retirement_not_on_self_evident_file', `${what}: the self-evident file ${fileId} adds its own item; it proves nothing that retires a document — quote the client instead`) : null;
}
