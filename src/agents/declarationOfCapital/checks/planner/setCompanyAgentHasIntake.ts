/**
 * set_company: the agent type of the client keeps a list of document rows.
 * `tool` = the name the model called the tool by. `intake` = the intake state
 * of the client; absent for an agent type without one. Runs first.
 */
export function setCompanyAgentHasIntake(tool: string, intake: object | undefined): string | null {
  return intake ? null : `${tool} is not applicable to this agent`;
}
