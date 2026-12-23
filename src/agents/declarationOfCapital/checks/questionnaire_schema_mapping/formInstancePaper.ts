import { instancePaperFault } from '../../catalog.js';

/**
 * validate_form_resolutions: in a document type with papers (openspec
 * `document-papers`) every item stands for one of the papers of that type, and
 * in a type without papers no item names a paper. The note is the fault of the
 * first item that breaks the rule.
 */
export function formInstancePaper(typeKey: string, instances: readonly { paperKey: string | null }[]): string | null {
  const paperFault = instances.map((i) => instancePaperFault(i.paperKey, typeKey)).find((f) => f !== null);
  return paperFault ? `${typeKey}: ${paperFault}` : null;
}
