import { failed } from '../../../shared/checkFailure.js';

/**
 * ask_team: the question to the office comes before the ending of the run.
 * `endedBy` is the tool that already ended the run, or null while the run goes
 * on. The first rule of the tool.
 */
export function runAskTeamBeforeEnding(endedBy: string | null, tool: string): string | null {
  return endedBy ? failed('run_ask_team_before_ending', `the run already ended with ${endedBy} — ${tool} comes before the message`) : null;
}
