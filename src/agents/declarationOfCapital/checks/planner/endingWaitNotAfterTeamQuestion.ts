/**
 * wait: a run that asked the team owes the client a message — the client is
 * told first that the office is being consulted. `asked` says that a question
 * to the team was accepted in this run. `calledAs` is the name the model
 * called the tool by, when the agent type gives its tools names of their own.
 * Runs after the reason check.
 */
export function endingWaitNotAfterTeamQuestion(tool: string, asked: boolean, calledAs: string | undefined): string | null {
  return asked ? `${tool} refused: this run asked the team — first tell the client that the office is being consulted; you may ${calledAs ? 'end without a message' : 'wait'} in a later run` : null;
}
