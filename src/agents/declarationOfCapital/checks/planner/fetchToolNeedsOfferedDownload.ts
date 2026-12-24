import { failed } from '../../../shared/checkFailure.js';

/**
 * validate_message, `tool_calls`: the website download tool is called only
 * when a website download is offered to this client (the input has a WEBSITE
 * DOWNLOADS section). Runs for a call of the tool, before its arguments are
 * read. `called` is the name the model called the tool by.
 */
export function fetchToolNeedsOfferedDownload(called: string, offeredDownloads: number): string | null {
  if (offeredDownloads > 0) return null;
  return failed('fetch_tool_needs_offered_download', `tool "${called}" does not apply now: no website download is offered to this client (the input has no WEBSITE DOWNLOADS section)`);
}
