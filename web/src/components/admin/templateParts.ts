/** One part of an agent type's prompt template, as the agent type screen shows it. */
export interface TemplatePart {
  /** The bold title that opens the part, without the bold marks and the closing colon. Empty for the text before the first title. */
  title: string;
  /** The text of the part exactly as the template writes it, title line and line breaks included. */
  text: string;
}

/** A line that opens with a bold title: `**title**` or `**title:** text`. A list item (`- **…**`) does not match. */
const TITLE_LINE = /^\*\*(.+?)\*\*/;

/**
 * Cuts a prompt template into its parts (openspec `admin-agent-type-page`,
 * "The template block is shown as parts"): a new part starts at every line
 * that opens with a bold title, and the text before the first such line is its
 * own part with an empty title. The text is only cut, never changed: the part
 * texts joined in order equal the input. A way to show the template only — the
 * planner still sends it as one text.
 */
export function splitTemplateParts(text: string): TemplatePart[] {
  const parts: TemplatePart[] = [];
  // Each line keeps its own line break, so joining the parts gives the input back.
  for (const line of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    const title = TITLE_LINE.exec(line)?.[1];
    const last = parts[parts.length - 1];
    if (title !== undefined || !last) parts.push({ title: (title ?? '').replace(/:$/, '').trim(), text: line });
    else last.text += line;
  }
  return parts;
}
