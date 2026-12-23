import type { ClientDocumentRow } from '../../../db/types.js';
import { getCatalogPaper, getCatalogType } from '../catalog.js';

/** What the classifier is shown of one item of the client's document list. */
export type ClassificationListItem = Pick<ClientDocumentRow, 'id' | 'name' | 'description' | 'type_key'> & {
  /** The paper the item stands for (openspec `document-papers`); absent on callers that predate it. */
  paper_key?: string | null;
};

/**
 * Builds the value of {{documents}} in the file_classification call: one line
 * per item of the client's document list that the file may fit, with the id,
 * the name and the description of the item, and after them the rules of its
 * document type from the catalog: the paper it stands for, the accepted
 * documents of the type (when the item's own description says something
 * else), the recognition guidance of the type, and the date rule of the agent
 * type. A fixed text when the list is empty.
 */
export function classificationDocumentLines(documents: readonly ClassificationListItem[], taxYear: number, dateRuleHe: string): string {
  if (documents.length === 0) return '(אין מסמכים מוגדרים)';
  return documents
    .map((doc) => {
      // Catalog rows carry an explicit valuation-date rule so date-dependent
      // matching is judged per row, not only by the global year_context
      // framing.
      const catalogType = doc.type_key ? getCatalogType(doc.type_key) : undefined;
      const dateRule = catalogType
        ? catalogType.dateDependent
          ? ` (${dateRuleHe.replace('{{tax_year}}', String(taxYear))})`
          : ' (אינו תלוי-תאריך)'
        : '';
      // Resolved catalog rows carry instance names/descriptions; restate
      // the type's accepted document forms so matching recognizes every
      // form the office accepts, not just the instance's wording.
      const typeDescription = catalogType ? catalogType.descriptionHe.replaceAll('{{tax_year}}', String(taxYear)) : null;
      const typeRule = typeDescription && typeDescription !== doc.description ? ` (מסמכים קבילים לסוג זה: ${typeDescription})` : '';
      // Anatomy/lookalike hint (e.g. the vehicle-license field map) so
      // classification recognizes the real document and rejects lookalikes.
      const typeHint = catalogType?.analysisHintHe ? ` (${catalogType.analysisHintHe})` : '';
      // The paper the item stands for (openspec `document-papers`), with
      // the paper's own anatomy so a lookalike paper is not matched to it.
      const paper = getCatalogPaper(doc.paper_key);
      const paperRule = paper ? ` (נייר: ${paper.shortNameHe} — document_paper "${paper.key}"${paper.analysisHintHe ? `; ${paper.analysisHintHe}` : ''})` : '';
      return `[id: ${doc.id}] ${doc.name}${doc.description ? ` — ${doc.description}` : ''}${paperRule}${typeRule}${typeHint}${dateRule}`;
    })
    .join('\n');
}
