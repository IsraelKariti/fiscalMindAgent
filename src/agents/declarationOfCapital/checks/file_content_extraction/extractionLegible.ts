/**
 * verify_extraction, `legible`: the model could read the file well enough to
 * read its data. Runs for every document.
 */
export function extractionLegible(legible: boolean): string | null {
  return legible ? null : 'הקובץ אינו קריא דיו כדי לאמת את תוכנו';
}
