/**
 * validate_classification: the document id the model matched the file to is
 * one of the ids it was shown. `known` = the id is in the list of the client's
 * required documents. An unknown id is dropped: the file stays unmatched.
 */
export function matchedIdKnown(rejectedId: string, known: boolean): string | null {
  return known ? null : `matched id "${rejectedId}" is not in the required-documents list`;
}
