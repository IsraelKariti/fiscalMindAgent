/** How a refusal names the website download step this run set: by the shared tool, or in words for a type with its own tool names. */
const fetchStepWords = (calledAs: string | undefined): string => (calledAs ? 'a website download step' : 'a document_fetch step');

/**
 * wait: a run that tied a file, changed the checklist or set a website
 * download step owes the client a message with the result. `state` is what the
 * run did before the call; `calledAs` is the name the model called the tool
 * by, when the agent type gives its tools names of their own. A reminder tool
 * called in the run does not stand in the way. Runs after the team question
 * check.
 */
export function endingWaitNotAfterChanges(tool: string, state: { tied: boolean; changesBefore: boolean; fetchSet: boolean }, calledAs: string | undefined): string | null {
  const done = [
    ...(state.tied ? ['a file tie'] : []),
    ...(state.changesBefore ? ['a checklist change'] : []),
    ...(state.fetchSet ? [fetchStepWords(calledAs)] : []),
  ];
  return done.length > 0 ? `${tool} refused: this run already made ${done.join(', ')} — the client must be told the result; end the run with a message` : null;
}
