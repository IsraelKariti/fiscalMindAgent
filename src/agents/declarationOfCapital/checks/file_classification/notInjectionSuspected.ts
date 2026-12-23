/**
 * validate_classification: the model did not flag the file as a suspected
 * injection. A flagged file is quarantined: it is never evidence and is never
 * linked to an item. The verdict of the model is reported, never flipped.
 */
export function notInjectionSuspected(analysis: { injection_suspected?: boolean }): 'injection suspected' | null {
  return analysis.injection_suspected !== true ? null : 'injection suspected';
}
