import { failed } from '../../../shared/checkFailure.js';

/** Two names that differ only in letter case or spaces are the same name. */
const sameName = (a: string, b: string): boolean => {
  const plain = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  return plain(a) === plain(b);
};

/**
 * add_required_document_to_client_list: no document of the type already has
 * the name of the new document. `name` = the name the document gets: the name
 * of the call, with the company of a self-evident file added to it.
 * `documents` = the lines of the type that are documents: not an open line,
 * not marked not required, not removed. The last check of the tool: it runs
 * after the evidence of the call was accepted.
 */
export function annualAddNameNotOnList(tool: string, name: string, documents: readonly { id: string; name: string }[]): string | null {
  const twin = documents.find((d) => sameName(d.name, name));
  if (twin) {
    return failed('annual_add_name_not_on_list', `${tool}: the list already has "${twin.name}", id ${twin.id} — use that id; add another document only under a name that tells the two apart`);
  }
  return null;
}
