/**
 * verify_extraction, `expected_type`: the model saw the file as a document of
 * the type the list item asks for. Runs for every document. The text names
 * what the model saw the file as.
 */
export function expectedType(answer: { is_expected_type: boolean; actual_kind: string }): string | null {
  return answer.is_expected_type ? null : `הקובץ אינו המסמך הנדרש (זוהה: ${answer.actual_kind || 'לא ידוע'})`;
}
