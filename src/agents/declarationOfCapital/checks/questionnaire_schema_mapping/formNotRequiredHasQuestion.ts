/**
 * validate_form_resolutions: the evidence of a "not required" verdict names
 * the question of the questionnaire it rests on. `question` is trimmed.
 */
export function formNotRequiredHasQuestion(typeKey: string, question: string): string | null {
  return question === '' ? `${typeKey}: not_required without a question` : null;
}
