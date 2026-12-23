/**
 * validate_form_resolutions: a "not required" verdict with no quote is valid
 * only when the client really left the named question empty on the form (an
 * empty cell = the client does not have this). `leftEmpty` = the question is
 * one of the questions with an empty answer.
 */
export function formEmptyQuestionWasEmpty(typeKey: string, leftEmpty: boolean): string | null {
  return leftEmpty ? null : `${typeKey}: quote-less not_required but the question was not left empty`;
}
