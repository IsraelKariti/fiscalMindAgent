/** How a refusal names the website download step this run set: by the shared tool, or in words for a type with its own tool names. */
const fetchStepWords = (calledAs: string | undefined): string => (calledAs ? 'a website download step' : 'a document_fetch step');

/**
 * client_declined is the whole run (openspec `client-decline`): refused when
 * the run already did anything else — tied a file, changed the checklist,
 * asked the team or set a website download step. `state` is what the run did
 * before the call; `calledAs` is the name the model called the tool by, when
 * the agent type gives its tools names of their own. Runs after the ending
 * rule.
 */
export function endingDeclineIsWholeRun(tool: string, state: { tied: boolean; changesBefore: boolean; asked: boolean; fetchSet: boolean }, calledAs: string | undefined): string | null {
  const done = [
    ...(state.tied ? ['a file tie'] : []),
    ...(state.changesBefore ? ['a checklist change'] : []),
    ...(state.asked ? ['a team question'] : []),
    ...(state.fetchSet ? [fetchStepWords(calledAs)] : []),
  ];
  return done.length > 0 ? `${tool} is the whole run — this run already made ${done.join(', ')}; end it with a message instead` : null;
}
