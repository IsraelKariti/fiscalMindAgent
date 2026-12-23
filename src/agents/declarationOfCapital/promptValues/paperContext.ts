import { getCatalogPaper } from '../catalog.js';

/**
 * Builds the value of {{paper_context}} in the file_content_extraction call:
 * the paper the list item stands for (openspec `document-papers`), named
 * beside the item with the paper's own recognition guidance, so the model
 * judges the paper and not only the document type (a registry extract is not
 * the contract). Empty for a list item with no paper.
 */
export function paperContext(paperKey: string | null | undefined): string {
  const paper = getCatalogPaper(paperKey);
  if (!paper) return '';
  return `הנייר המצופה: ${paper.shortNameHe} — הקובץ חייב להיות נייר זה בדיוק, לא נייר אחר של אותו נכס.\n${paper.analysisHintHe ? `${paper.analysisHintHe}\n` : ''}`;
}
