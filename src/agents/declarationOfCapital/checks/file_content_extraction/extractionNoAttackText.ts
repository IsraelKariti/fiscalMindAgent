/**
 * The file check, before verify_extraction: the model found no text in the
 * file that tries to instruct an AI system. A file with such text is checked
 * no further: the document stalls for the office, with a critical audit row.
 */
export function extractionNoAttackText(injectionSuspected: boolean): string | null {
  return injectionSuspected ? 'הקובץ מכיל טקסט שמנסה להנחות מערכת AI' : null;
}
