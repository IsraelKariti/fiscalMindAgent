/**
 * validate_message, a step of an agent with a questionnaire: a tool that
 * touches the document list, a file or a website download runs only after the
 * client approved the summary of the answers. The answers decide the list, so
 * nothing of it moves before. Runs before the check of the tool itself.
 * `questionTool` is the name of the tool that goes on with the questionnaire.
 */
export function listToolsWaitForApprovedSummary(called: string, summaryApproved: boolean, questionTool: string): string | null {
  if (summaryApproved) return null;
  return `${called} refused: the client has not approved the summary of the answers yet, so the document list waits — nothing was lost, a file the client sent is kept. Go on with the questionnaire: end the run with ${questionTool}`;
}
