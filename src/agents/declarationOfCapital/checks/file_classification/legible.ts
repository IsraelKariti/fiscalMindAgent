/**
 * validate_classification: the model could read the file. A file it judged
 * illegible is quarantined: it is never evidence and is never linked to an
 * item. The verdict of the model is reported, never flipped.
 */
export function legible(analysis: { legible?: boolean }): 'illegible' | null {
  return analysis.legible !== false ? null : 'illegible';
}
